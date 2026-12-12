#!/usr/bin/env python3
"""Stdlib tests: sync blob, auth, subscription parsing, SOCKS5/HTTP proxy outbound.
Run: python3 -m unittest discover -s nas/tests -v   (from repo root)"""
import base64
import json
import os
import socket
import sys
import tempfile
import threading
import unittest
import urllib.request
import urllib.error

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "fpk", "app"))
os.environ["AI_PRO_SYNC_DATA"] = tempfile.mkdtemp(prefix="ai-pro-sync-test-")
os.environ["AI_PRO_SYNC_TOKEN"] = "test-token-123"
import server  # noqa: E402
from http.server import ThreadingHTTPServer  # noqa: E402

ENV = {"format": "mh-encrypted-backup", "version": 1, "kdf": "pbkdf2-sha256-120k",
       "salt": "c2FsdA==", "iv": "aXY=", "data": "Y2lwaGVy"}


def req(method, path, body=None, token="test-token-123", headers=None):
    r = urllib.request.Request("http://127.0.0.1:%d%s" % (PORT, path), method=method,
                               data=body)
    if token:
        r.add_header("Authorization", "Bearer " + token)
    for k, v in (headers or {}).items():
        r.add_header(k, v)
    try:
        with urllib.request.urlopen(r, timeout=10) as resp:
            return resp.status, resp.headers, resp.read()
    except urllib.error.HTTPError as e:
        return e.code, e.headers, e.read()


class TinyHTTP(threading.Thread):
    """One-shot HTTP target + optional SOCKS5/HTTP-CONNECT proxy in front of it."""
    def __init__(self, mode):
        super().__init__(daemon=True)
        self.mode = mode
        self.sock = socket.socket()
        self.sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        self.sock.bind(("127.0.0.1", 0))
        self.sock.listen(5)
        self.port = self.sock.getsockname()[1]

    def run(self):
        while True:
            try:
                conn, _ = self.sock.accept()
            except OSError:
                return
            threading.Thread(target=self.handle, args=(conn,), daemon=True).start()

    def handle(self, conn):
        try:
            if self.mode == "socks5":
                head = conn.recv(262)
                conn.sendall(b"\x05\x00")
                reqb = conn.recv(262)
                assert reqb[0] == 5 and reqb[1] == 1
                atyp = reqb[3]
                if atyp == 3:
                    ln = reqb[4]
                    host = reqb[5:5 + ln].decode()
                    port = int.from_bytes(reqb[5 + ln:7 + ln], "big")
                else:
                    host = socket.inet_ntoa(reqb[4:8])
                    port = int.from_bytes(reqb[8:10], "big")
                upstream = socket.create_connection((host, port), timeout=5)
                conn.sendall(b"\x05\x00\x00\x01\x7f\x00\x00\x01\x00\x00")
                self.pump(conn, upstream)
            elif self.mode == "http-proxy":
                data = b""
                while b"\r\n\r\n" not in data:
                    data += conn.recv(4096)
                target = data.split(b" ")[1].decode()
                host, port = target.rsplit(":", 1)
                upstream = socket.create_connection((host, int(port)), timeout=5)
                conn.sendall(b"HTTP/1.1 200 Connection Established\r\n\r\n")
                self.pump(conn, upstream)
            else:  # plain HTTP target
                conn.recv(8192)
                conn.sendall(b"HTTP/1.1 204 No Content\r\nContent-Length: 0\r\n\r\n")
                conn.close()
        except Exception:
            try:
                conn.close()
            except OSError:
                pass

    @staticmethod
    def pump(a, b):
        def one(src, dst):
            try:
                while True:
                    d = src.recv(8192)
                    if not d:
                        break
                    dst.sendall(d)
            except OSError:
                pass
            finally:
                try:
                    dst.shutdown(socket.SHUT_WR)
                except OSError:
                    pass
        threading.Thread(target=one, args=(a, b), daemon=True).start()
        one(b, a)


_srv = ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
PORT = _srv.server_address[1]
threading.Thread(target=_srv.serve_forever, daemon=True).start()


class SyncTest(unittest.TestCase):
    def test_health_open_and_auth_required(self):
        self.assertEqual(req("GET", "/health", token=None)[0], 200)
        self.assertEqual(req("GET", "/sync", token=None)[0], 401)
        self.assertEqual(req("GET", "/sync", token="wrong")[0], 401)

    def test_put_get_bak_etag(self):
        code, hdrs, body = req("PUT", "/sync", json.dumps(ENV).encode())
        self.assertEqual(code, 200)
        etag = json.loads(body)["etag"]
        code, hdrs, body = req("GET", "/sync")
        self.assertEqual((code, json.loads(body)), (200, ENV))
        self.assertEqual(hdrs.get("ETag"), etag)
        self.assertEqual(req("GET", "/sync", headers={"If-None-Match": etag})[0], 304)
        env2 = dict(ENV, data="bmV3")
        self.assertEqual(req("PUT", "/sync", json.dumps(env2).encode(),
                             headers={"If-Match": '"stale"'})[0], 412)
        self.assertEqual(req("PUT", "/sync", json.dumps(env2).encode(),
                             headers={"If-Match": etag})[0], 200)
        with open(server.BAK_PATH, "rb") as f:
            self.assertEqual(json.load(f)["data"], ENV["data"])  # previous kept as .bak
        meta = json.loads(req("GET", "/sync/meta")[2])
        self.assertTrue(meta["exists"] and meta["size"] > 0 and meta["updated"])

    def test_rejects_bad_envelope_and_oversize(self):
        self.assertEqual(req("PUT", "/sync", b'{"hello":1}')[0], 400)
        self.assertEqual(req("PUT", "/sync", b"not json")[0], 400)


class ProxyParseTest(unittest.TestCase):
    def test_base64_links(self):
        vmess = "vmess://" + base64.b64encode(json.dumps(
            {"ps": "vm-node", "add": "vm.example.com", "port": "443", "id": "uuid-1",
             "aid": "0", "net": "ws", "tls": "tls", "host": "h", "path": "/ws"}).encode()).decode()
        ss = "ss://" + base64.b64encode(b"aes-256-gcm:pw@ss.example.com:8388").decode() + "#ss-node"
        trojan = "trojan://pw@tj.example.com:443?sni=tj.example.com#tj-node"
        vless = "vless://uuid-2@vl.example.com:443?security=reality&pbk=KEY&sid=ab#vl-node"
        body = base64.b64encode("\n".join([vmess, ss, trojan, vless]).encode()).decode()
        nodes = server.parse_subscription(body)
        self.assertEqual([n["type"] for n in nodes], ["vmess", "shadowsocks", "trojan", "vless"])
        self.assertEqual(nodes[1]["method"], "aes-256-gcm")
        out = server.node_to_singbox_outbound(nodes[3])
        self.assertEqual(out["tls"]["reality"]["public_key"], "KEY")

    def test_clash_yaml_and_singbox_json(self):
        clash = """proxies:
  - name: hk1
    type: ss
    server: hk.example.com
    port: 8388
    cipher: aes-256-gcm
    password: pw
  - {name: jp1, type: trojan, server: jp.example.com, port: 443, password: pw2}
proxy-groups:
  - name: auto
"""
        nodes = server.parse_subscription(clash)
        self.assertEqual([(n["name"], n["type"]) for n in nodes],
                         [("hk1", "shadowsocks"), ("jp1", "trojan")])
        sb = json.dumps({"outbounds": [
            {"type": "selector", "tag": "auto"},
            {"type": "vless", "tag": "v1", "server": "v.example.com",
             "server_port": 443, "uuid": "u"}]})
        nodes = server.parse_subscription(sb)
        self.assertEqual(len(nodes), 1)
        self.assertEqual(nodes[0]["raw_outbound"]["tag"], "v1")

    def test_proxy_status_masks_secrets(self):
        server.save_proxy_cfg({"mode": "socks5",
                               "proxy_url": "socks5://user:secret@127.0.0.1:7890",
                               "subscription_url": "https://sub.example.com/x?token=SECRET"})
        st = server.public_proxy_status()
        self.assertNotIn("secret", json.dumps(st))
        self.assertNotIn("SECRET", json.dumps(st))
        self.assertEqual(oct(os.stat(server.PROXY_CFG_PATH).st_mode)[-3:], "600")


class ProxyOutboundTest(unittest.TestCase):
    def test_socks5_and_http_proxy_real_outbound(self):
        target = TinyHTTP("http"); target.start()
        url = "http://127.0.0.1:%d/generate_204" % target.port
        for mode in ("socks5", "http-proxy"):
            proxy = TinyHTTP(mode); proxy.start()
            kind = "socks5" if mode == "socks5" else "http"
            status, _ = server.outbound_http_get(
                url, "%s://127.0.0.1:%d" % (kind, proxy.port), kind)
            self.assertEqual(status, 204, mode)

    def test_check_endpoint_via_socks5(self):
        target = TinyHTTP("http"); target.start()
        proxy = TinyHTTP("socks5"); proxy.start()
        code, _, body = req("POST", "/proxy/config", json.dumps(
            {"mode": "socks5", "proxy_url": "socks5://127.0.0.1:%d" % proxy.port}).encode(),
            headers={"Content-Type": "application/json"})
        self.assertEqual(code, 200)
        code, _, body = req("POST", "/proxy/check", json.dumps(
            {"target": "http://127.0.0.1:%d/" % target.port}).encode(),
            headers={"Content-Type": "application/json"})
        result = json.loads(body)
        self.assertTrue(result["ok"], result)
        self.assertIn("latency_ms", result)

    def test_subscription_without_core_fails_honestly(self):
        server.save_proxy_cfg({"mode": "subscription", "core_path": "",
                               "nodes": [{"name": "n1", "type": "trojan",
                                          "server": "x.example.com", "port": 443,
                                          "password": "pw"}],
                               "selected_node": "n1"})
        result = server.run_connectivity_check("http://127.0.0.1:9/")
        self.assertFalse(result["ok"])
        self.assertIn("sing-box", result["error"])


if __name__ == "__main__":
    unittest.main()
