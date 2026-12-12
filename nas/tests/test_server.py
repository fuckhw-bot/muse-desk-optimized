#!/usr/bin/env python3
"""Stdlib tests: sync blob, auth, subscription parsing, SOCKS5/HTTP proxy outbound.
Run: python3 -m unittest discover -s nas/tests -v   (from repo root)"""
import base64
import contextlib
import json
import os
import shutil
import socket
import stat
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

def _b64(n, byte=7):
    return base64.b64encode(bytes([byte]) * n).decode()


# Realistic client envelope sizes: salt 16B, iv 12B, data = ct + 16B GCM tag.
ENV = {"format": "mh-encrypted-backup", "version": 1, "kdf": "pbkdf2-sha256-120k",
       "salt": _b64(16), "iv": _b64(12), "data": _b64(48)}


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
        code, _, body = req("GET", "/health", token=None)
        self.assertEqual(code, 200)
        # token_set lets clients explain wrong-token vs no-token.
        self.assertIs(json.loads(body)["token_set"], True)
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
        env2 = dict(ENV, data=_b64(48, 9))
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


@contextlib.contextmanager
def token_unset():
    """Simulate first run: no env token, token file in a fresh temp dir."""
    old_env = os.environ.pop("AI_PRO_SYNC_TOKEN", None)
    old_file = server.TOKEN_FILE
    tmp = tempfile.mkdtemp(prefix="ai-pro-sync-setup-")
    server.TOKEN_FILE = os.path.join(tmp, "etc", "token")
    try:
        yield server.TOKEN_FILE
    finally:
        server.TOKEN_FILE = old_file
        if old_env is not None:
            os.environ["AI_PRO_SYNC_TOKEN"] = old_env
        shutil.rmtree(tmp, ignore_errors=True)


SETUP_HEADERS = {"Content-Type": "application/json", "X-AI-Pro-Setup": "1"}


class RootAndSetupTest(unittest.TestCase):
    def test_root_no_token_200_html_when_token_set(self):
        code, hdrs, body = req("GET", "/", token=None)
        self.assertEqual(code, 200)
        self.assertIn("text/html", hdrs.get("Content-Type"))
        page = body.decode()
        for needle in ("AI Pro", server.VERSION, "正常运行", "同步文件",
                       "保存并立即同步", "NAS 地址", "验证令牌", "sessionStorage",
                       'id="access_token"', 'id="mode"', 'id="proxy_url"',
                       'id="subscription_url"', "已设置", "消息", "平台",
                       "发现", "四端同步中枢", "健康检查", "额度与登录提醒",
                       "修复登录", 'id="chat-frame"', "添加账号"):
            self.assertIn(needle, page)
        self.assertNotIn("test-token-123", page)  # existing token never exposed
        self.assertEqual(req("HEAD", "/", token=None)[0], 200)

    def test_api_endpoints_still_require_token(self):
        for path in ("/sync", "/sync/meta", "/proxy/status"):
            self.assertEqual(req("GET", path, token=None)[0], 401, path)
        for path in ("/proxy/config", "/proxy/check", "/proxy/subscription/refresh"):
            code = req("POST", path, b"{}", token=None,
                       headers={"Content-Type": "application/json"})[0]
            self.assertEqual(code, 401, path)

    def test_root_first_run_guidance_when_token_unset(self):
        with token_unset():
            code, _, body = req("GET", "/", token=None)
            self.assertEqual(code, 200)
            page = body.decode()
            for needle in ("未设置", "复制令牌", "保存令牌", "保存并立即同步",
                           'id="generated_token"', "/setup/token",
                           'id="access_token"', "备份与同步"):
                self.assertIn(needle, page)

    def test_setup_token_flow(self):
        new_token = "0123456789abcdef" * 4  # like the page-generated hex token
        with token_unset() as token_file:
            body = json.dumps({"token": new_token}).encode()
            # Cross-site style POST (no custom header) is refused, nothing saved.
            code = req("POST", "/setup/token", body, token=None,
                       headers={"Content-Type": "application/json"})[0]
            self.assertEqual(code, 403)
            self.assertFalse(os.path.exists(token_file))
            # Non-LAN client is refused even with the header.
            orig = server.Handler.client_is_lan
            server.Handler.client_is_lan = lambda self: False
            try:
                code = req("POST", "/setup/token", body, token=None,
                           headers=SETUP_HEADERS)[0]
            finally:
                server.Handler.client_is_lan = orig
            self.assertEqual(code, 403)
            self.assertFalse(os.path.exists(token_file))
            # Too-short token rejected.
            code = req("POST", "/setup/token", b'{"token":"short"}', token=None,
                       headers=SETUP_HEADERS)[0]
            self.assertEqual(code, 400)
            # Happy path: persisted 0600, token not echoed back.
            code, _, resp = req("POST", "/setup/token", body, token=None,
                                headers=SETUP_HEADERS)
            self.assertEqual(code, 200)
            self.assertNotIn(new_token, resp.decode())
            with open(token_file) as f:
                self.assertEqual(f.read(), new_token)
            self.assertEqual(stat.S_IMODE(os.stat(token_file).st_mode), 0o600)
            # API is now protected by the new token.
            self.assertEqual(req("GET", "/sync", token=None)[0], 401)
            self.assertIn(req("GET", "/sync", token=new_token)[0], (200, 404))
            self.assertEqual(req("GET", "/proxy/status", token=new_token)[0], 200)
            # Second setup cannot overwrite the now-existing token.
            code = req("POST", "/setup/token",
                       json.dumps({"token": "f" * 64}).encode(), token=None,
                       headers=SETUP_HEADERS)[0]
            self.assertEqual(code, 409)
            with open(token_file) as f:
                self.assertEqual(f.read(), new_token)
            # Root page reports set status without exposing the token.
            code, _, resp = req("GET", "/", token=None)
            self.assertEqual(code, 200)
            self.assertIn("已设置", resp.decode())
            self.assertNotIn(new_token, resp.decode())

    def test_setup_rejected_when_token_already_set(self):
        code, _, resp = req("POST", "/setup/token",
                            json.dumps({"token": "a" * 64}).encode(), token=None,
                            headers=SETUP_HEADERS)
        self.assertEqual(code, 409)
        self.assertNotIn("test-token-123", resp.decode())


class HardeningTest(unittest.TestCase):
    def raw(self, request_bytes):
        with socket.create_connection(("127.0.0.1", PORT), timeout=10) as sock:
            sock.sendall(request_bytes)
            chunks = []
            while True:
                try:
                    chunk = sock.recv(65536)
                except socket.timeout:
                    break
                if not chunk:
                    break
                chunks.append(chunk)
                if b"\r\n\r\n" in b"".join(chunks) and len(b"".join(chunks)) > 200:
                    break
            return b"".join(chunks)

    def test_cross_site_state_change_rejected(self):
        body = json.dumps(ENV).encode()
        evil = {"Origin": "https://evil.example.com"}
        self.assertEqual(req("PUT", "/sync", body, headers=evil)[0], 403)
        self.assertEqual(req("POST", "/proxy/config", b"{}", headers={
            **evil, "Content-Type": "application/json"})[0], 403)
        self.assertEqual(req("PUT", "/sync", body, headers={
            "Sec-Fetch-Site": "cross-site"})[0], 403)
        # Same-origin (status page) and no-Origin (native clients) pass.
        self.assertEqual(req("PUT", "/sync", body, headers={
            "Origin": "http://127.0.0.1:%d" % PORT})[0], 200)
        self.assertEqual(req("PUT", "/sync", body)[0], 200)

    def test_no_cors_grant_and_no_store(self):
        code, hdrs, _ = req("GET", "/health", token=None)
        self.assertEqual(code, 200)
        self.assertIsNone(hdrs.get("Access-Control-Allow-Origin"))
        self.assertEqual(hdrs.get("Cache-Control"), "no-store")
        code, hdrs, _ = req("GET", "/sync")
        self.assertEqual(hdrs.get("Cache-Control"), "no-store")

    def test_etag_conditional_forms(self):
        req("PUT", "/sync", json.dumps(ENV).encode())
        etag = json.loads(req("GET", "/sync/meta")[2])["etag"]
        self.assertEqual(req("GET", "/sync",
                             headers={"If-None-Match": 'W/%s, "other"' % etag})[0], 304)
        self.assertEqual(req("GET", "/sync", headers={"If-None-Match": "*"})[0], 304)
        # Weak etag must not satisfy If-Match; list form must.
        self.assertEqual(req("PUT", "/sync", json.dumps(ENV).encode(),
                             headers={"If-Match": "W/" + etag})[0], 412)
        self.assertEqual(req("PUT", "/sync", json.dumps(ENV).encode(),
                             headers={"If-Match": '"nope", %s' % etag})[0], 200)

    def test_envelope_shape_validation(self):
        for bad in (dict(ENV, salt="!!!not-base64!!!"),
                    dict(ENV, salt=_b64(4)), dict(ENV, iv=_b64(2)),
                    dict(ENV, data=_b64(8)), dict(ENV, version="1"),
                    dict(ENV, kdf=""), {k: v for k, v in ENV.items() if k != "version"}):
            self.assertEqual(req("PUT", "/sync", json.dumps(bad).encode())[0], 400, bad)
        # Forward-compatible: newer version/kdf still stored for newer clients.
        future = dict(ENV, version=2, kdf="argon2id-future")
        self.assertEqual(req("PUT", "/sync", json.dumps(future).encode())[0], 200)
        req("PUT", "/sync", json.dumps(ENV).encode())  # restore

    def test_malformed_content_length_and_chunked(self):
        for cl in (b"abc", b"-5", b"999999999"):
            resp = self.raw(b"PUT /sync HTTP/1.1\r\nHost: x\r\n"
                            b"Authorization: Bearer test-token-123\r\n"
                            b"Content-Length: " + cl + b"\r\n\r\n")
            self.assertIn(b" 413 ", resp.split(b"\r\n")[0], cl)
        body = json.dumps(ENV).encode()
        chunked = (b"PUT /sync HTTP/1.1\r\nHost: x\r\n"
                   b"Authorization: Bearer test-token-123\r\n"
                   b"Transfer-Encoding: chunked\r\nConnection: close\r\n\r\n"
                   + ("%x\r\n" % len(body)).encode() + body + b"\r\n0\r\n\r\n")
        self.assertIn(b" 200 ", self.raw(chunked).split(b"\r\n")[0])

    def test_non_ascii_token_header_is_401_not_crash(self):
        resp = self.raw("GET /sync HTTP/1.1\r\nHost: x\r\n"
                        "Authorization: Bearer \u4e2d\u6587\u4ee4\u724c\r\n"
                        "Connection: close\r\n\r\n".encode("utf-8"))
        self.assertIn(b" 401 ", resp.split(b"\r\n")[0])

    def test_client_is_lan_ranges_and_forwarded(self):
        import email.message
        def lan(peer, xff=None):
            h = object.__new__(server.Handler)
            h.client_address = (peer, 1234)
            h.headers = email.message.Message()
            if xff:
                h.headers["X-Forwarded-For"] = xff
            return h.client_is_lan()
        self.assertTrue(lan("192.168.1.5"))
        self.assertTrue(lan("100.101.2.3"))        # Tailscale CGNAT
        self.assertTrue(lan("::ffff:192.168.1.5"))  # v4-mapped
        self.assertFalse(lan("8.8.8.8"))
        self.assertFalse(lan("192.0.2.1"))          # TEST-NET, not LAN
        self.assertFalse(lan("127.0.0.1", "8.8.8.8"))   # proxied public client
        self.assertTrue(lan("127.0.0.1", "192.168.1.9"))  # proxied LAN client
        self.assertFalse(lan("8.8.8.8", "192.168.1.9"))   # spoofed XFF, direct

    def test_proxy_config_validation_and_clear(self):
        def post(payload):
            return req("POST", "/proxy/config", json.dumps(payload).encode(),
                       headers={"Content-Type": "application/json"})[0]
        self.assertEqual(post({"mode": "socks5",
                               "proxy_url": "http://127.0.0.1:8080"}), 400)
        self.assertEqual(post({"mode": "none",
                               "subscription_url": "file:///etc/passwd"}), 400)
        self.assertEqual(post({"mode": "subscription",
                               "core_path": "relative/sing-box"}), 400)
        self.assertEqual(post({"mode": "socks5",
                               "proxy_url": "socks5://user:pw@127.0.0.1:7890",
                               "subscription_url": "https://sub.example.com/x"}), 200)
        # Empty string keeps saved secrets; explicit null clears them.
        self.assertEqual(post({"mode": "none", "proxy_url": "",
                               "subscription_url": ""}), 200)
        self.assertTrue(server.load_proxy_cfg().get("proxy_url"))
        self.assertEqual(post({"mode": "none", "proxy_url": None,
                               "subscription_url": None}), 200)
        cfg = server.load_proxy_cfg()
        self.assertFalse(cfg.get("proxy_url"))
        self.assertFalse(cfg.get("subscription_url"))

    def test_atomic_write_concurrent_same_path(self):
        path = os.path.join(server.DATA_DIR, "atomic-test.txt")
        errors = []
        def writer(n):
            try:
                for _ in range(30):
                    server.atomic_write(path, ("writer-%d" % n).encode())
            except Exception as e:  # noqa: BLE001
                errors.append(e)
        threads = [threading.Thread(target=writer, args=(i,)) for i in range(6)]
        [t.start() for t in threads]
        [t.join() for t in threads]
        self.assertEqual(errors, [])
        with open(path) as f:
            self.assertRegex(f.read(), r"^writer-\d$")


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

    def test_subscription_scheme_and_bad_ports(self):
        with self.assertRaises(ValueError):
            server.fetch_subscription("file:///etc/passwd")
        clash = "proxies:\n  - {name: bad, type: ss, server: x.example.com, port: nope}\n"
        nodes = server.parse_subscription(clash)  # must not raise
        self.assertEqual(nodes[0]["port"], 0)
        ss6 = "ss://" + base64.b64encode(
            b"aes-256-gcm:pw@[2001:db8::1]:8388").decode() + "#v6"
        node = server.parse_share_link(ss6)
        self.assertEqual((node["server"], node["port"]), ("2001:db8::1", 8388))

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

    def test_http_proxy_does_not_swallow_tunneled_bytes(self):
        # Proxy that answers CONNECT and the tunneled response in ONE send:
        # a bulk recv of the header would eat the 204 status line.
        listener = socket.socket()
        listener.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        listener.bind(("127.0.0.1", 0))
        listener.listen(1)
        port = listener.getsockname()[1]
        def serve():
            conn, _ = listener.accept()
            data = b""
            while b"\r\n\r\n" not in data:
                data += conn.recv(4096)
            conn.sendall(b"HTTP/1.1 200 Connection Established\r\n\r\n"
                         b"HTTP/1.1 204 No Content\r\nContent-Length: 0\r\n\r\n")
            conn.close()
            listener.close()
        threading.Thread(target=serve, daemon=True).start()
        status, _ = server.outbound_http_get(
            "http://example.com/generate_204",
            "http://127.0.0.1:%d" % port, "http")
        self.assertEqual(status, 204)

    def test_subscription_without_core_fails_honestly(self):
        server.save_proxy_cfg({"mode": "subscription", "core_path": "",
                               "nodes": [{"name": "n1", "type": "trojan",
                                          "server": "x.example.com", "port": 443,
                                          "password": "pw"}],
                               "selected_node": "n1"})
        result = server.run_connectivity_check("http://127.0.0.1:9/")
        self.assertFalse(result["ok"])
        self.assertIn("sing-box", result["error"])



def jreq(method, path, payload=None, token="test-token-123", headers=None):
    body = json.dumps(payload).encode() if payload is not None else None
    hdrs = {"Content-Type": "application/json"}
    hdrs.update(headers or {})
    code, resp_headers, resp = req(method, path, body, token=token, headers=hdrs)
    try:
        data = json.loads(resp) if resp else {}
    except ValueError:
        data = {}
    return code, resp_headers, data, resp


class AccountsTest(unittest.TestCase):
    def setUp(self):
        server.save_accounts([])
        server.save_settings(dict(server._DEFAULT_SETTINGS))
        server.save_proxy_cfg({"mode": "none"})

    def test_account_crud_cookie_import_never_echoes_values(self):
        code, _, data, raw = jreq("POST", "/api/accounts", {
            "platform": "muse", "name": "Muse 主号",
            "cookies": "session=SECRET-VALUE; theme=dark"})
        self.assertEqual(code, 201, data)
        acct = data["account"]
        self.assertEqual(acct["cookie_count"], 2)
        self.assertNotIn("SECRET-VALUE", raw.decode())
        self.assertEqual(oct(os.stat(server.ACCOUNTS_PATH).st_mode)[-3:], "600")
        # List/overview also never expose cookie values.
        for path in ("/api/accounts", "/api/overview", "/api/accounts/export"):
            code, _, body = req("GET", path)
            self.assertEqual(code, 200, path)
            self.assertNotIn("SECRET-VALUE", body.decode(), path)
        overview = json.loads(req("GET", "/api/overview")[2])
        self.assertEqual([e["id"] for e in overview["ends"]],
                         ["android", "windows", "macos", "nas"])
        # Rename, then delete.
        code, _, data, _ = jreq("PATCH", "/api/accounts/" + acct["id"],
                                {"name": "改名号", "note": "工作"})
        self.assertEqual(data["account"]["name"], "改名号")
        self.assertEqual(jreq("DELETE", "/api/accounts/" + acct["id"])[0], 200)
        self.assertEqual(json.loads(req("GET", "/api/accounts")[2])["accounts"], [])

    def test_cookie_import_formats_and_domain_rejection(self):
        acct = {"platform": "chatgpt", "custom_url": ""}
        cookies, rejected = server.parse_cookie_import(
            [{"name": "a", "value": "1", "domain": ".chatgpt.com"},
             {"name": "b", "value": "2", "domain": ".evil.example.com"},
             {"name": "c", "value": "3", "domain": "auth.openai.com"}], acct)
        self.assertEqual([c["name"] for c in cookies], ["a", "c"])
        self.assertEqual(rejected, 1)
        cookies, _ = server.parse_cookie_import(
            ".chatgpt.com\tTRUE\t/\tTRUE\t1893456000\tsess\txyz\n", acct)
        self.assertEqual(cookies[0]["name"], "sess")
        cookies, _ = server.parse_cookie_import('{"x": "1", "y": "2"}', acct)
        self.assertEqual(len(cookies), 2)
        # Custom site must be https and non-private; platform override host-checked.
        self.assertEqual(jreq("POST", "/api/accounts", {
            "platform": "custom", "custom_url": "http://example.com"})[0], 400)
        self.assertEqual(jreq("POST", "/api/accounts", {
            "platform": "custom", "custom_url": "https://192.168.1.1"})[0], 400)
        self.assertEqual(jreq("POST", "/api/accounts", {
            "platform": "muse", "custom_url": "https://evil.example.com"})[0], 400)
        self.assertEqual(jreq("POST", "/api/accounts", {
            "platform": "nope"})[0], 400)

    def test_api_auth_session_and_cross_site(self):
        self.assertEqual(req("GET", "/api/accounts", token=None)[0], 401)
        self.assertEqual(req("GET", "/api/overview", token=None)[0], 401)
        self.assertEqual(jreq("POST", "/api/accounts",
                              {"platform": "hark"}, token=None)[0], 401)
        # Cross-site state change rejected even with a token.
        code, _, _, _ = jreq("POST", "/api/accounts", {"platform": "hark"},
                             headers={"Origin": "https://evil.example.com"})
        self.assertEqual(code, 403)
        # Session cookie flow (what the chat iframe uses).
        code, hdrs, data, _ = jreq("POST", "/api/session",
                                   {"token": "test-token-123"}, token=None)
        self.assertEqual(code, 200)
        cookie = hdrs.get("Set-Cookie")
        self.assertIn("HttpOnly", cookie)
        session = cookie.split(";")[0]
        code, _, _ = req("GET", "/api/accounts", token=None,
                         headers={"Cookie": session})
        self.assertEqual(code, 200)
        self.assertEqual(jreq("POST", "/api/session", {"token": "wrong"},
                              token=None)[0], 401)

    def test_import_export_metadata_only(self):
        code, _, data, _ = jreq("POST", "/api/accounts/import", {"accounts": [
            {"platform": "hark", "name": "H1", "cookies": "s=SHOULD-NOT-IMPORT"},
            {"platform": "bogus"}]})
        self.assertEqual((data["created"], data["skipped"]), (1, 1))
        # Import is metadata-only: cookies in the file are stripped.
        imported = json.loads(req("GET", "/api/accounts")[2])["accounts"]
        self.assertFalse(imported[0]["has_cookies"])
        body = req("GET", "/api/accounts/export")[2].decode()
        self.assertNotIn("SHOULD-NOT-IMPORT", body)
        self.assertIn("H1", body)


class QuotaAlertsHealthTest(unittest.TestCase):
    def setUp(self):
        server.save_accounts([])
        server.save_settings(dict(server._DEFAULT_SETTINGS))
        server.save_proxy_cfg({"mode": "none"})
        self._orig_outbound = server.outbound_request

    def tearDown(self):
        server.outbound_request = self._orig_outbound

    def _make(self, platform, cookies="sess=abc"):
        code, _, data, _ = jreq("POST", "/api/accounts",
                                {"platform": platform, "cookies": cookies})
        self.assertEqual(code, 201, data)
        return data["account"]["id"]

    def test_chatgpt_and_claude_quota_parse(self):
        seen = {}
        def fake(url, method="GET", headers=None, body=None, **kw):
            seen[url] = headers or {}
            if "wham/usage" in url:
                return 200, [("Set-Cookie", "refreshed=1; Path=/; Secure")], \
                    json.dumps({"plan_type": "plus", "rate_limit": {
                        "primary_window": {"used_percent": 82,
                                           "reset_at": 1893456000},
                        "secondary_window": {"used_percent": 40,
                                             "reset_at": 1893456000}}}).encode()
            if url.endswith("/api/organizations"):
                return 200, [], json.dumps(
                    [{"uuid": "org-1", "name": "Claude 号"}]).encode()
            if "/usage" in url:
                return 200, [], json.dumps({
                    "five_hour": {"utilization": 95,
                                  "resets_at": "2030-01-01T00:00:00Z"},
                    "seven_day": {"utilization": 30,
                                  "resets_at": "2030-01-07T00:00:00Z"}}).encode()
            return 404, [], b"{}"
        server.outbound_request = fake
        gid = self._make("chatgpt")
        code, _, data, _ = jreq("POST", "/api/accounts/%s/quota" % gid, {})
        self.assertEqual(data["quota"]["status"], "ok")
        self.assertEqual(data["quota"]["windows"][0]["remaining_percent"], 18.0)
        self.assertEqual(data["quota"]["plan"], "plus")
        # Stored cookie was sent server-side; refreshed cookie merged in.
        self.assertIn("sess=abc", seen[
            "https://chatgpt.com/backend-api/wham/usage"]["Cookie"])
        stored = server.find_account(server.load_accounts(), gid)
        self.assertIn("refreshed", [c["name"] for c in stored["cookies"]])
        cid = self._make("claude")
        code, _, data, _ = jreq("POST", "/api/accounts/%s/quota" % cid, {})
        self.assertEqual(data["quota"]["status"], "ok")
        labels = [w["label"] for w in data["quota"]["windows"]]
        self.assertIn("5 小时窗口", labels)
        # Low quota (5% left) + 18% left both alert at the 20% threshold.
        alerts = json.loads(req("GET", "/api/alerts")[2])["alerts"]
        low = [a for a in alerts if a["type"] == "quota_low"]
        self.assertGreaterEqual(len(low), 2)

    def test_muse_no_signal_and_unauthorized_and_no_cookies(self):
        def fake(url, method="GET", headers=None, body=None, **kw):
            if url.endswith("/api/me"):
                return 200, [], json.dumps(
                    {"name": "Muse 用户", "email": "u@example.com"}).encode()
            return 404, [], b"{}"
        server.outbound_request = fake
        mid = self._make("muse")
        code, _, data, _ = jreq("POST", "/api/accounts/%s/quota" % mid, {})
        self.assertEqual(data["quota"]["status"], "no_signal")
        self.assertIn("无信号", data["quota"]["summary"])
        self.assertEqual(data["account"]["name"], "Muse 用户")  # auto identity
        server.outbound_request = lambda *a, **k: (401, [], b"{}")
        hid = self._make("hark")
        code, _, data, _ = jreq("POST", "/api/accounts/%s/quota" % hid, {})
        self.assertEqual(data["quota"]["status"], "unauthorized")
        alerts = json.loads(req("GET", "/api/alerts")[2])["alerts"]
        self.assertTrue(any(a["type"] == "login" and a["action"] == "repair"
                            for a in alerts))
        code, _, data, _ = jreq("POST", "/api/accounts", {"platform": "grok"})
        nid = data["account"]["id"]
        code, _, data, _ = jreq("POST", "/api/accounts/%s/quota" % nid, {})
        self.assertEqual(data["quota"]["status"], "no_cookies")

    def test_health_settings_diagnose_repair(self):
        aid = self._make("muse", cookies="")
        code, _, data, _ = jreq("GET", "/api/health-check")
        self.assertEqual(code, 200)
        ids = [c["id"] for c in data["checks"]]
        for cid in ("service", "token", "sync", "accounts", "alerts",
                    "proxy", "storage"):
            self.assertIn(cid, ids)
        code, _, data, _ = jreq("PUT", "/api/settings",
                                {"quota_alert_remaining_percent": 30,
                                 "quota_stale_hours": 12})
        self.assertEqual(data["quota_alert_remaining_percent"], 30)
        self.assertEqual(jreq("PUT", "/api/settings",
                              {"quota_alert_remaining_percent": 999})[0], 400)
        code, _, data, _ = jreq("GET", "/api/accounts/%s/diagnose" % aid)
        self.assertFalse(data["healthy"])
        self.assertTrue(any("Cookie" in s for s in data["steps"]))
        code, _, data, _ = jreq("POST", "/api/accounts/%s/repair" % aid,
                                {"action": "clear_both"})
        self.assertEqual(code, 200)
        self.assertEqual(jreq("POST", "/api/accounts/%s/repair" % aid,
                              {"action": "explode"})[0], 400)


class WebUiPerformanceTest(unittest.TestCase):
    def test_no_heavy_animations_or_external_assets(self):
        with open(os.path.join(os.path.dirname(__file__), "..", "fpk",
                               "app", "webui.html"), encoding="utf-8") as f:
            page = f.read()
        for forbidden in ("backdrop-filter", "filter:blur", "filter: blur",
                          "will-change", "transition:all", "transition: all",
                          "http://cdn", "https://cdn", "<link"):
            self.assertNotIn(forbidden, page)
        # Only keyframe animation allowed is the loading spinner.
        import re as _re
        self.assertEqual(_re.findall(r"@keyframes\s+(\w+)", page), ["spin"])
        # Every transition duration stays <= 220ms.
        for dur in _re.findall(r"transition:[^;}]*?(\d*\.?\d+)s", page):
            self.assertLessEqual(float(dur), 0.22, dur)
        self.assertIn("prefers-reduced-motion", page)
        self.assertIn("content-visibility:auto", page)


class ChatProxyTest(unittest.TestCase):
    """Fake upstream on loopback (ALLOW_PRIVATE_UPSTREAM test flag)."""
    @classmethod
    def setUpClass(cls):
        from http.server import BaseHTTPRequestHandler
        seen = cls.seen = []

        class Upstream(BaseHTTPRequestHandler):
            protocol_version = "HTTP/1.1"
            def log_message(self, *a):
                pass
            def _send(self, code, body, ctype="text/html", extra=None):
                data = body.encode() if isinstance(body, str) else body
                self.send_response(code)
                self.send_header("Content-Type", ctype)
                self.send_header("Content-Length", str(len(data)))
                for k, v in (extra or {}).items():
                    self.send_header(k, v)
                self.end_headers()
                if self.command != "HEAD":
                    self.wfile.write(data)
            def do_GET(self):
                seen.append(("GET", self.path, dict(self.headers)))
                if (self.headers.get("Upgrade") or "").lower() == "websocket":
                    self.wfile.write(b"HTTP/1.1 101 Switching Protocols\r\n"
                                     b"Upgrade: websocket\r\n"
                                     b"Connection: Upgrade\r\n"
                                     b"Sec-WebSocket-Accept: dummy\r\n"
                                     b"Set-Cookie: ws=1; Path=/\r\n\r\n")
                    self.wfile.flush()
                    self.connection.settimeout(10)
                    data = self.rfile.read1(4096)
                    if data:
                        self.wfile.write(b"echo:" + data)
                        self.wfile.flush()
                    self.close_connection = True
                    return
                if self.path == "/":
                    port = self.server.server_address[1]
                    self._send(200,
                        "<html><head><title>t</title></head><body>"
                        "<a href=\"/next\">n</a>"
                        "<script src=\"http://127.0.0.1:%d/app.js\"></script>"
                        "cookie=" % port + (self.headers.get("Cookie") or "none") +
                        "</body></html>",
                        extra={"Set-Cookie": "upstream=NEW; Path=/; HttpOnly",
                               "X-Frame-Options": "DENY",
                               "Content-Security-Policy": "default-src 'none'",
                               "Strict-Transport-Security": "max-age=999"})
                elif self.path == "/redir":
                    self._send(302, "", extra={
                        "Location": "http://127.0.0.1:%d/next" %
                                    self.server.server_address[1]})
                elif self.path == "/sse":
                    self.send_response(200)
                    self.send_header("Content-Type", "text/event-stream")
                    self.send_header("Transfer-Encoding", "chunked")
                    self.end_headers()
                    for chunk in (b"data: one\n\n", b"data: two\n\n"):
                        self.wfile.write(b"%x\r\n%s\r\n" % (len(chunk), chunk))
                        self.wfile.flush()
                    self.wfile.write(b"0\r\n\r\n")
                    self.close_connection = True
                else:
                    self._send(200, "path=" + self.path, "text/plain")
            def do_POST(self):
                length = int(self.headers.get("Content-Length") or 0)
                body = self.rfile.read(length) if length else b""
                seen.append(("POST", self.path, dict(self.headers)))
                self._send(200, json.dumps({
                    "body": body.decode(), "origin": self.headers.get("Origin"),
                    "cookie": self.headers.get("Cookie")}), "application/json")

        cls.upstream = ThreadingHTTPServer(("127.0.0.1", 0), Upstream)
        cls.uport = cls.upstream.server_address[1]
        threading.Thread(target=cls.upstream.serve_forever, daemon=True).start()

    def setUp(self):
        server.save_accounts([])
        server.save_proxy_cfg({"mode": "none"})
        self._allow = server.ALLOW_PRIVATE_UPSTREAM
        server.ALLOW_PRIVATE_UPSTREAM = True
        self.__class__.seen.clear()

    def tearDown(self):
        server.ALLOW_PRIVATE_UPSTREAM = self._allow

    def _make_custom(self, name, cookie):
        code, _, data, _ = jreq("POST", "/api/accounts", {
            "platform": "custom", "name": name,
            "custom_url": "http://127.0.0.1:%d/" % self.uport,
            "cookies": cookie})
        self.assertEqual(code, 201, data)
        return data["account"]["id"]

    def test_chat_proxy_isolation_rewrite_and_cookie_capture(self):
        a1 = self._make_custom("号一", "sess=ONE")
        a2 = self._make_custom("号二", "sess=TWO")
        # Unauthenticated chat is refused.
        self.assertEqual(req("GET", "/chat/%s/" % a1, token=None)[0], 401)
        code, hdrs, body = req("GET", "/chat/%s/" % a1)
        page = body.decode()
        self.assertEqual(code, 200)
        self.assertIn("cookie=sess=ONE", page)          # own cookie injected
        self.assertIn('href="/chat/%s/next"' % a1, page)  # root-relative rewrite
        self.assertIn("/chat/%s/__host/127.0.0.1/app.js" % a1, page)
        self.assertIn("'ai-pro:'+P+':'", page)  # storage namespace per account
        self.assertIsNone(hdrs.get("Set-Cookie"))        # never to browser
        self.assertIsNone(hdrs.get("X-Frame-Options"))
        self.assertIsNone(hdrs.get("Content-Security-Policy"))
        self.assertIsNone(hdrs.get("Strict-Transport-Security"))
        # Upstream Set-Cookie captured into account 1's jar only.
        stored1 = server.find_account(server.load_accounts(), a1)
        stored2 = server.find_account(server.load_accounts(), a2)
        self.assertIn("upstream", [c["name"] for c in stored1["cookies"]])
        self.assertNotIn("upstream", [c["name"] for c in stored2["cookies"]])
        code, _, body = req("GET", "/chat/%s/" % a2)
        self.assertIn("cookie=sess=TWO", body.decode())  # isolation
        # Disallowed host and redirect rewrite.
        self.assertEqual(req("GET", "/chat/%s/__host/evil.example.com/" % a1)[0], 403)
        import http.client as _hc
        conn = _hc.HTTPConnection("127.0.0.1", PORT, timeout=10)
        conn.request("GET", "/chat/%s/redir" % a1,
                     headers={"Authorization": "Bearer test-token-123"})
        resp = conn.getresponse(); resp.read(); conn.close()
        self.assertEqual(resp.status, 302)
        self.assertEqual(resp.getheader("Location"), "/chat/%s/next" % a1)

    def test_per_account_chat_origin_listener(self):
        a1 = self._make_custom("号一", "sess=ONE")
        a2 = self._make_custom("号二", "sess=TWO")
        code, _, data, _ = jreq("POST", "/api/accounts/%s/chat-session" % a1, {})
        self.assertEqual(code, 200, data)
        self.assertTrue(data["isolated_origin"])
        port = data["chat_port"]
        self.assertTrue(18800 <= port < 18880)
        def on_chat_origin(path, token="test-token-123"):
            r = urllib.request.Request("http://127.0.0.1:%d%s" % (port, path))
            if token:
                r.add_header("Authorization", "Bearer " + token)
            try:
                with urllib.request.urlopen(r, timeout=10) as resp:
                    return resp.status, resp.read()
            except urllib.error.HTTPError as e:
                return e.code, e.read()
        # Own account chat works; admin API and other accounts do not exist
        # on this origin, so platform JS cannot reach them.
        code, body = on_chat_origin("/chat/%s/" % a1)
        self.assertEqual(code, 200)
        self.assertIn(b"cookie=sess=ONE", body)
        self.assertEqual(on_chat_origin("/api/accounts")[0], 404)
        self.assertEqual(on_chat_origin("/sync")[0], 404)
        self.assertEqual(on_chat_origin("/chat/%s/" % a2)[0], 404)
        self.assertEqual(on_chat_origin("/health", token=None)[0], 200)
        server.stop_chat_listeners()

    def test_chat_proxy_post_sse_and_websocket(self):
        a1 = self._make_custom("号一", "sess=ONE")
        code, _, body = req("POST", "/chat/%s/api/echo" % a1,
                            b'{"hi":1}',
                            headers={"Content-Type": "application/json",
                                     "Origin": "http://127.0.0.1:%d" % PORT})
        data = json.loads(body)
        self.assertEqual(data["body"], '{"hi":1}')
        # Absolute allowed-host URLs in JSON are rewritten through the proxy.
        self.assertEqual(data["origin"], "/chat/%s/__host/127.0.0.1" % a1)
        self.assertEqual(data["cookie"], "sess=ONE")
        # Cross-site POST into the chat proxy is rejected.
        self.assertEqual(req("POST", "/chat/%s/api/echo" % a1, b"{}",
                             headers={"Origin": "https://evil.example.com"})[0], 403)
        code, _, body = req("GET", "/chat/%s/sse" % a1)
        self.assertIn(b"data: one", body)
        self.assertIn(b"data: two", body)
        # WebSocket upgrade relay (raw socket, bearer auth).
        with socket.create_connection(("127.0.0.1", PORT), timeout=10) as sock:
            sock.sendall(("GET /chat/%s/ws HTTP/1.1\r\nHost: x\r\n"
                          "Authorization: Bearer test-token-123\r\n"
                          "Connection: Upgrade\r\nUpgrade: websocket\r\n"
                          "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n"
                          "Sec-WebSocket-Version: 13\r\n\r\n" % a1).encode())
            resp = b""
            while b"\r\n\r\n" not in resp:
                resp += sock.recv(4096)
            self.assertIn(b"101", resp.split(b"\r\n")[0])
            self.assertNotIn(b"Set-Cookie", resp)
            sock.sendall(b"hello-frame")
            echoed = sock.recv(4096)
            self.assertIn(b"echo:hello-frame", echoed)


if __name__ == "__main__":
    unittest.main()
