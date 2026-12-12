#!/usr/bin/env python3
"""AI Pro Sync service for fnOS (飞牛 NAS). Python 3 stdlib only, zero deps.

Stores ONE client-side-encrypted blob (ai-pro-sync.enc.json). The server
never sees plaintext, sync passwords, or account credentials: encryption
(AES-256-GCM + PBKDF2) happens in the AI Pro clients.

Optional app-local outbound proxy (this app only; never touches NAS system
or other apps' network settings):
  - SOCKS5 / HTTP proxy: real outbound implemented here (stdlib sockets).
  - Airport subscription (Clash YAML / sing-box JSON / base64 ss,vmess,
    trojan,vless lines): parsed and listed here. Actually tunneling those
    protocols needs a core binary; if the user supplies a sing-box binary
    path, this service generates its config, spawns it as a local SOCKS5
    (127.0.0.1:18788) and routes this app's outbound checks through it.

Routes: GET / is an open status/setup page (no token needed, never shows an
existing token); /sync, /sync/meta and /proxy/* stay token-authenticated.
First run (no token set yet): the page generates a token in the browser and
POSTs it to /setup/token, accepted only from the LAN and only while unset.

Env:
  AI_PRO_SYNC_PORT   listen port            (default: TRIM_SERVICE_PORT or 18787)
  AI_PRO_SYNC_HOST   bind host              (default: 0.0.0.0)
  AI_PRO_SYNC_DATA   data dir               (default: TRIM_PKGVAR/data or ./data)
  AI_PRO_SYNC_TOKEN  bearer token (overrides token file; may be empty)
  AI_PRO_SYNC_TOKEN_FILE  token file path   (default: TRIM_PKGETC/token)
Never logs blob content, tokens, subscription URLs, or proxy credentials.
"""
import base64
import hashlib
import hmac
import html
import ipaddress
import json
import os
import re
import socket
import ssl
import subprocess
import sys
import threading
import time
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

VERSION = os.environ.get("AI_PRO_SYNC_VERSION") or os.environ.get("TRIM_APPVER") or "1.8.8"
PORT = int(os.environ.get("AI_PRO_SYNC_PORT") or os.environ.get("TRIM_SERVICE_PORT") or "18787")
HOST = os.environ.get("AI_PRO_SYNC_HOST") or "0.0.0.0"
MAX_BLOB = 10 * 1024 * 1024  # 10 MiB cap
CORE_SOCKS_PORT = 18788

_data_env = os.environ.get("AI_PRO_SYNC_DATA")
if _data_env:
    DATA_DIR = _data_env
elif os.environ.get("TRIM_PKGVAR"):
    DATA_DIR = os.path.join(os.environ["TRIM_PKGVAR"], "data")
else:
    DATA_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data")
BLOB_PATH = os.path.join(DATA_DIR, "ai-pro-sync.enc.json")
BAK_PATH = BLOB_PATH + ".bak"
PROXY_CFG_PATH = os.path.join(DATA_DIR, "proxy.json")
TOKEN_FILE = os.environ.get("AI_PRO_SYNC_TOKEN_FILE") or (
    os.path.join(os.environ["TRIM_PKGETC"], "token") if os.environ.get("TRIM_PKGETC")
    else os.path.join(DATA_DIR, "token"))
STARTED = time.time()
LOCK = threading.Lock()


def log(msg):
    print("%s %s" % (datetime.now(timezone.utc).isoformat(timespec="seconds"), msg), flush=True)


def current_token():
    env = os.environ.get("AI_PRO_SYNC_TOKEN")
    if env is not None:
        return env.strip()
    try:
        with open(TOKEN_FILE, "r", encoding="utf-8") as f:
            return f.read().strip()
    except OSError:
        return ""


def blob_meta():
    try:
        st = os.stat(BLOB_PATH)
    except OSError:
        return {"exists": False, "size": 0, "updated": None, "etag": None}
    h = hashlib.sha256()
    with open(BLOB_PATH, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return {"exists": True, "size": st.st_size,
            "updated": datetime.fromtimestamp(st.st_mtime, timezone.utc).isoformat(timespec="seconds"),
            "etag": '"' + h.hexdigest() + '"'}


def atomic_write(path, data: bytes, mode=0o600):
    parent = os.path.dirname(path)
    if parent:
        os.makedirs(parent, exist_ok=True)
    tmp = path + ".tmp.%d" % os.getpid()
    with open(tmp, "wb") as f:
        f.write(data)
        f.flush()
        os.fsync(f.fileno())
    os.chmod(tmp, mode)
    os.replace(tmp, path)


# ---------------------------------------------------------------- proxy ----
# Config lives in DATA_DIR/proxy.json (0600). Fields:
#   mode: "none" | "socks5" | "http" | "subscription"
#   proxy_url: socks5://[user:pass@]host:port or http://...
#   subscription_url, core_path, selected_node (name), nodes: [parsed nodes]
#   last_check: {ok, latency_ms, target, at, via, error}
_proxy_lock = threading.Lock()
_core_proc = None


def load_proxy_cfg():
    try:
        with open(PROXY_CFG_PATH, "r", encoding="utf-8") as f:
            cfg = json.load(f)
        return cfg if isinstance(cfg, dict) else {}
    except (OSError, ValueError):
        return {}


def save_proxy_cfg(cfg):
    atomic_write(PROXY_CFG_PATH, json.dumps(cfg, ensure_ascii=False).encode(), 0o600)


def mask_url(url):
    if not url:
        return ""
    try:
        p = urllib.parse.urlsplit(url)
        host = p.hostname or ""
        if p.port:
            host += ":%d" % p.port
        return "%s://%s/…" % (p.scheme, host)
    except ValueError:
        return "…"


def public_proxy_status(cfg=None):
    cfg = load_proxy_cfg() if cfg is None else cfg
    nodes = [{"name": n.get("name"), "type": n.get("type"),
              "server": n.get("server"), "port": n.get("port")} for n in cfg.get("nodes", [])]
    return {
        "mode": cfg.get("mode", "none"),
        "proxy": mask_url(cfg.get("proxy_url", "")),
        "subscription": mask_url(cfg.get("subscription_url", "")),
        "core_path": cfg.get("core_path", ""),
        "core_running": bool(_core_proc and _core_proc.poll() is None),
        "selected_node": cfg.get("selected_node", ""),
        "nodes": nodes,
        "last_check": cfg.get("last_check"),
        "scope": "app-only: affects only this service's outbound requests; "
                 "NAS system and other apps are untouched",
    }


# ---- subscription parsing (no YAML library: minimal Clash subset) ----
def _b64decode_loose(s):
    s = s.strip().replace("-", "+").replace("_", "/")
    s += "=" * (-len(s) % 4)
    return base64.b64decode(s)


def parse_share_link(line):
    line = line.strip()
    if not line or "://" not in line:
        return None
    scheme, rest = line.split("://", 1)
    scheme = scheme.lower()
    try:
        if scheme == "vmess":
            obj = json.loads(_b64decode_loose(rest.split("#")[0]))
            return {"name": obj.get("ps") or obj.get("add"), "type": "vmess",
                    "server": obj.get("add"), "port": int(obj.get("port") or 0),
                    "uuid": obj.get("id"), "alter_id": int(obj.get("aid") or 0),
                    "security": obj.get("scy") or "auto", "network": obj.get("net") or "tcp",
                    "tls": obj.get("tls") == "tls", "host": obj.get("host") or "",
                    "path": obj.get("path") or "", "sni": obj.get("sni") or ""}
        if scheme == "ss":
            body, _, frag = rest.partition("#")
            name = urllib.parse.unquote(frag) if frag else ""
            if "@" in body:
                userinfo, hostport = body.rsplit("@", 1)
                try:
                    userinfo = _b64decode_loose(urllib.parse.unquote(userinfo)).decode()
                except Exception:
                    userinfo = urllib.parse.unquote(userinfo)
            else:
                decoded = _b64decode_loose(body).decode()
                userinfo, hostport = decoded.rsplit("@", 1)
            method, _, password = userinfo.partition(":")
            host, _, port = hostport.partition(":")
            return {"name": name or host, "type": "shadowsocks", "server": host,
                    "port": int(port.split("/")[0].split("?")[0]),
                    "method": method, "password": urllib.parse.unquote(password)}
        p = urllib.parse.urlsplit(line)
        q = dict(urllib.parse.parse_qsl(p.query))
        name = urllib.parse.unquote(p.fragment) if p.fragment else p.hostname
        if scheme == "trojan":
            return {"name": name, "type": "trojan", "server": p.hostname, "port": p.port,
                    "password": urllib.parse.unquote(p.username or ""),
                    "sni": q.get("sni") or q.get("peer") or "", "network": q.get("type") or "tcp",
                    "path": q.get("path") or "", "host": q.get("host") or ""}
        if scheme == "vless":
            return {"name": name, "type": "vless", "server": p.hostname, "port": p.port,
                    "uuid": urllib.parse.unquote(p.username or ""),
                    "flow": q.get("flow") or "", "network": q.get("type") or "tcp",
                    "tls": q.get("security") in ("tls", "reality"),
                    "sni": q.get("sni") or "", "path": q.get("path") or "",
                    "host": q.get("host") or "", "public_key": q.get("pbk") or "",
                    "short_id": q.get("sid") or ""}
        if scheme in ("socks5", "socks", "http", "https"):
            return {"name": name, "type": "socks" if scheme.startswith("socks") else "http",
                    "server": p.hostname, "port": p.port,
                    "username": urllib.parse.unquote(p.username or ""),
                    "password": urllib.parse.unquote(p.password or "")}
    except Exception:
        return None
    return None


def _yaml_scalar(v):
    v = v.strip().strip(",")
    if len(v) >= 2 and v[0] == v[-1] and v[0] in "\"'":
        return v[1:-1]
    return v


def parse_clash_yaml(text):
    """Minimal parser for the top-level `proxies:` list (block + flow style)."""
    nodes, in_proxies, cur = [], False, None
    for raw in text.splitlines():
        if re.match(r"^proxies\s*:", raw):
            in_proxies = True
            continue
        if in_proxies and re.match(r"^\S", raw) and not raw.startswith("-"):
            break
        if not in_proxies:
            continue
        stripped = raw.strip()
        if stripped.startswith("- ") or stripped == "-":
            if cur:
                nodes.append(cur)
            cur = {}
            stripped = stripped[1:].strip()
            if stripped.startswith("{"):  # flow style: {name: x, type: ss, ...}
                for part in re.split(r",\s*(?=[\w-]+\s*:)", stripped.strip("{}")):
                    if ":" in part:
                        k, v = part.split(":", 1)
                        cur[k.strip()] = _yaml_scalar(v)
                continue
        if cur is not None and ":" in stripped and not stripped.startswith("#"):
            k, v = stripped.split(":", 1)
            if v.strip():  # skip nested maps (ws-opts etc.): keep scalar fields only
                cur[k.strip()] = _yaml_scalar(v)
    if cur:
        nodes.append(cur)
    out = []
    for n in nodes:
        t = (n.get("type") or "").lower()
        if not t or not n.get("server"):
            continue
        node = {"name": n.get("name") or n.get("server"),
                "type": {"ss": "shadowsocks", "socks5": "socks"}.get(t, t),
                "server": n.get("server"), "port": int(n.get("port") or 0),
                "password": n.get("password") or "", "uuid": n.get("uuid") or "",
                "method": n.get("cipher") or "", "username": n.get("username") or "",
                "sni": n.get("sni") or n.get("servername") or "",
                "network": n.get("network") or "tcp",
                "tls": str(n.get("tls", "")).lower() == "true"}
        out.append(node)
    return out


def parse_singbox_json(text):
    obj = json.loads(text)
    out = []
    for o in obj.get("outbounds", []):
        t = (o.get("type") or "").lower()
        if t in ("direct", "block", "dns", "selector", "urltest") or not o.get("server"):
            continue
        out.append({"name": o.get("tag") or o.get("server"), "type": t,
                    "server": o.get("server"), "port": int(o.get("server_port") or 0),
                    "password": o.get("password") or "", "uuid": o.get("uuid") or "",
                    "method": o.get("method") or "", "username": o.get("username") or "",
                    "raw_outbound": o})
    return out


def parse_subscription(text):
    text = text.strip()
    if not text:
        return []
    if text.startswith("{"):
        try:
            nodes = parse_singbox_json(text)
            if nodes:
                return nodes
        except ValueError:
            pass
    if "proxies:" in text:
        nodes = parse_clash_yaml(text)
        if nodes:
            return nodes
    lines = [ln for ln in text.splitlines() if "://" in ln]
    if not lines:  # whole-body base64
        try:
            decoded = _b64decode_loose(re.sub(r"\s+", "", text)).decode("utf-8", "replace")
            lines = [ln for ln in decoded.splitlines() if "://" in ln]
        except Exception:
            lines = []
    return [n for n in (parse_share_link(ln) for ln in lines) if n]


def fetch_subscription(url):
    req = urllib.request.Request(url, headers={"User-Agent": "clash.meta/ai-pro-sync"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return r.read(4 * 1024 * 1024).decode("utf-8", "replace")


# ---- outbound via SOCKS5 / HTTP proxy (real tunneling, stdlib) ----
def _recv_exact(sock, n):
    buf = b""
    while len(buf) < n:
        chunk = sock.recv(n - len(buf))
        if not chunk:
            raise ConnectionError("proxy closed connection")
        buf += chunk
    return buf


def socks5_connect(proxy, host, port, timeout=15):
    p = urllib.parse.urlsplit(proxy if "://" in proxy else "socks5://" + proxy)
    sock = socket.create_connection((p.hostname, p.port or 1080), timeout=timeout)
    user = urllib.parse.unquote(p.username or "")
    pwd = urllib.parse.unquote(p.password or "")
    sock.sendall(b"\x05\x02\x00\x02" if user else b"\x05\x01\x00")
    ver, method = _recv_exact(sock, 2)
    if method == 2:
        sock.sendall(b"\x01" + bytes([len(user)]) + user.encode() +
                     bytes([len(pwd)]) + pwd.encode())
        if _recv_exact(sock, 2)[1] != 0:
            raise ConnectionError("socks5 auth failed")
    elif method != 0:
        raise ConnectionError("socks5 no acceptable auth method")
    hb = host.encode()
    sock.sendall(b"\x05\x01\x00\x03" + bytes([len(hb)]) + hb + port.to_bytes(2, "big"))
    head = _recv_exact(sock, 4)
    if head[1] != 0:
        raise ConnectionError("socks5 connect failed, code %d" % head[1])
    atyp = head[3]
    if atyp == 1:
        _recv_exact(sock, 4)
    elif atyp == 3:
        _recv_exact(sock, _recv_exact(sock, 1)[0])
    elif atyp == 4:
        _recv_exact(sock, 16)
    _recv_exact(sock, 2)
    return sock


def http_proxy_connect(proxy, host, port, timeout=15):
    p = urllib.parse.urlsplit(proxy if "://" in proxy else "http://" + proxy)
    sock = socket.create_connection((p.hostname, p.port or 8080), timeout=timeout)
    lines = ["CONNECT %s:%d HTTP/1.1" % (host, port), "Host: %s:%d" % (host, port)]
    if p.username:
        cred = base64.b64encode(("%s:%s" % (urllib.parse.unquote(p.username),
                                            urllib.parse.unquote(p.password or ""))).encode()).decode()
        lines.append("Proxy-Authorization: Basic " + cred)
    sock.sendall(("\r\n".join(lines) + "\r\n\r\n").encode())
    resp = b""
    while b"\r\n\r\n" not in resp:
        chunk = sock.recv(4096)
        if not chunk:
            raise ConnectionError("http proxy closed connection")
        resp += chunk
        if len(resp) > 65536:
            raise ConnectionError("http proxy response too large")
    status = resp.split(b" ", 2)[1] if b" " in resp else b""
    if status != b"200":
        raise ConnectionError("http proxy CONNECT failed: %s" % status.decode(errors="replace"))
    return sock


def outbound_http_get(url, proxy_url=None, proxy_kind=None, timeout=15):
    """GET url, optionally through socks5/http proxy. Returns (status, bytes_read)."""
    p = urllib.parse.urlsplit(url)
    host, port = p.hostname, p.port or (443 if p.scheme == "https" else 80)
    if proxy_kind == "socks5":
        sock = socks5_connect(proxy_url, host, port, timeout)
    elif proxy_kind == "http":
        sock = http_proxy_connect(proxy_url, host, port, timeout)
    else:
        sock = socket.create_connection((host, port), timeout=timeout)
    try:
        if p.scheme == "https":
            sock = ssl.create_default_context().wrap_socket(sock, server_hostname=host)
        path = p.path or "/"
        if p.query:
            path += "?" + p.query
        sock.sendall(("GET %s HTTP/1.1\r\nHost: %s\r\nUser-Agent: ai-pro-sync/%s\r\n"
                      "Connection: close\r\n\r\n" % (path, host, VERSION)).encode())
        data = sock.recv(8192)
        status = int(data.split(b" ", 2)[1]) if b" " in data else 0
        return status, len(data)
    finally:
        try:
            sock.close()
        except OSError:
            pass


# ---- optional sing-box core for subscription nodes ----
def node_to_singbox_outbound(node):
    if node.get("raw_outbound"):
        return node["raw_outbound"]
    t = node.get("type")
    base = {"type": t, "tag": "proxy", "server": node.get("server"),
            "server_port": int(node.get("port") or 0)}
    if t == "shadowsocks":
        base.update(method=node.get("method") or "aes-256-gcm", password=node.get("password") or "")
    elif t == "vmess":
        base.update(uuid=node.get("uuid") or "", alter_id=int(node.get("alter_id") or 0),
                    security=node.get("security") or "auto")
    elif t == "vless":
        base.update(uuid=node.get("uuid") or "")
        if node.get("flow"):
            base["flow"] = node["flow"]
    elif t == "trojan":
        base.update(password=node.get("password") or "")
    elif t in ("socks", "http"):
        if node.get("username"):
            base.update(username=node["username"], password=node.get("password") or "")
        return base
    else:
        raise ValueError("unsupported node type for core: %s" % t)
    if node.get("tls") or t == "trojan":
        tls = {"enabled": True, "server_name": node.get("sni") or node.get("server")}
        if node.get("public_key"):  # vless reality
            tls["reality"] = {"enabled": True, "public_key": node["public_key"],
                              "short_id": node.get("short_id") or ""}
        base["tls"] = tls
    if node.get("network") == "ws":
        base["transport"] = {"type": "ws", "path": node.get("path") or "/",
                             "headers": {"Host": node.get("host") or node.get("server")}}
    return base


def stop_core():
    global _core_proc
    if _core_proc and _core_proc.poll() is None:
        _core_proc.terminate()
        try:
            _core_proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            _core_proc.kill()
    _core_proc = None


def ensure_core(cfg):
    """Spawn sing-box (user-supplied binary) exposing local SOCKS5. Returns proxy url."""
    global _core_proc
    if _core_proc and _core_proc.poll() is None:
        return "socks5://127.0.0.1:%d" % CORE_SOCKS_PORT
    core = (cfg.get("core_path") or "").strip()
    if not core or not os.path.isfile(core) or not os.access(core, os.X_OK):
        raise ValueError("未配置可执行的 sing-box 核心路径（core_path）；"
                         "订阅节点（ss/vmess/trojan/vless）需要核心才能真正走流量")
    nodes = cfg.get("nodes") or []
    node = next((n for n in nodes if n.get("name") == cfg.get("selected_node")), nodes[0] if nodes else None)
    if not node:
        raise ValueError("订阅中没有可用节点，请先刷新订阅并选择节点")
    config = {"log": {"level": "warn"},
              "inbounds": [{"type": "socks", "tag": "in", "listen": "127.0.0.1",
                            "listen_port": CORE_SOCKS_PORT}],
              "outbounds": [node_to_singbox_outbound(node), {"type": "direct", "tag": "direct"}],
              "route": {"final": "proxy"}}
    cfg_path = os.path.join(DATA_DIR, "sing-box.json")
    atomic_write(cfg_path, json.dumps(config).encode(), 0o600)
    log_path = os.path.join(DATA_DIR, "sing-box.log")
    with open(log_path, "ab") as lf:
        _core_proc = subprocess.Popen([core, "run", "-c", cfg_path],
                                      stdout=lf, stderr=lf, start_new_session=True)
    deadline = time.time() + 8
    while time.time() < deadline:
        if _core_proc.poll() is not None:
            raise ValueError("sing-box 核心启动后退出，请看数据目录 sing-box.log")
        try:
            with socket.create_connection(("127.0.0.1", CORE_SOCKS_PORT), timeout=1):
                return "socks5://127.0.0.1:%d" % CORE_SOCKS_PORT
        except OSError:
            time.sleep(0.2)
    stop_core()
    raise ValueError("sing-box 核心未在 8 秒内监听本地 SOCKS5 端口")


def resolve_outbound(cfg):
    """Return (proxy_url, kind, via_label) for this app's outbound requests."""
    mode = cfg.get("mode", "none")
    if mode in ("socks5", "http"):
        url = (cfg.get("proxy_url") or "").strip()
        if not url:
            raise ValueError("未填写代理地址")
        return url, mode, "%s %s" % (mode, mask_url(url))
    if mode == "subscription":
        return ensure_core(cfg), "socks5", "subscription node %s via sing-box core" % (
            cfg.get("selected_node") or "(first)")
    return None, None, "direct"


def run_connectivity_check(target):
    cfg = load_proxy_cfg()
    started = time.time()
    result = {"target": target, "at": datetime.now(timezone.utc).isoformat(timespec="seconds")}
    try:
        proxy_url, kind, via = resolve_outbound(cfg)
        status, _ = outbound_http_get(target, proxy_url, kind)
        result.update(ok=200 <= status < 400, http_status=status, via=via,
                      latency_ms=int((time.time() - started) * 1000))
        if not result["ok"]:
            result["error"] = "HTTP %d" % status
    except Exception as e:  # never include credentials: messages above are sanitized
        result.update(ok=False, via=cfg.get("mode", "none"),
                      latency_ms=int((time.time() - started) * 1000), error=str(e)[:300])
    with _proxy_lock:
        cfg = load_proxy_cfg()
        cfg["last_check"] = result
        save_proxy_cfg(cfg)
    return result


# ------------------------------------------------------------------ http ----
class Handler(BaseHTTPRequestHandler):
    server_version = "AIProSync/" + VERSION
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *args):  # path only, no query (may hold token)
        log("%s %s" % (self.command, urllib.parse.urlsplit(self.path).path))

    # helpers
    def send_json(self, code, obj, extra=None):
        body = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def read_body(self, limit):
        length = int(self.headers.get("Content-Length") or 0)
        if length > limit:
            return None
        return self.rfile.read(length) if length else b""

    def authed(self, allow_query=False):
        token = current_token()
        if not token:
            return True
        supplied = ""
        auth = self.headers.get("Authorization") or ""
        if auth.lower().startswith("bearer "):
            supplied = auth[7:].strip()
        supplied = supplied or (self.headers.get("X-AI-Pro-Token") or "").strip()
        if not supplied and allow_query:
            supplied = urllib.parse.parse_qs(urllib.parse.urlsplit(self.path).query).get("token", [""])[0]
        return hmac.compare_digest(supplied, token)

    def client_is_lan(self):
        try:
            ip = ipaddress.ip_address(self.client_address[0])
            return ip.is_private or ip.is_loopback or ip.is_link_local
        except ValueError:
            return False

    def require_auth(self, allow_query=False, config_change=False):
        if not current_token():
            if config_change and not self.client_is_lan():
                self.send_json(403, {"error": "未设置访问令牌时，仅局域网可修改代理设置；"
                                              "请先在 fnOS 应用设置中设置令牌"})
                return False
            return True
        if self.authed(allow_query):
            return True
        self.send_json(401, {"error": "unauthorized: 需要 Authorization: Bearer <token>"
                                      "（在 AI Pro「设置 → NAS同步」中填写访问令牌；"
                                      "用浏览器打开本服务根页面可查看填写说明）"})
        return False

    # routes
    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, PUT, POST, HEAD, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type, X-AI-Pro-Token, If-Match, If-None-Match")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):
        path = urllib.parse.urlsplit(self.path).path
        if path == "/health":
            return self.send_json(200, {"ok": True, "service": "ai-pro-sync", "version": VERSION})
        if path == "/":
            return self.status_page()
        if path == "/favicon.ico":
            self.send_response(204)
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        if path == "/sync/meta":
            if self.require_auth():
                meta = blob_meta()
                meta["version"] = VERSION
                return self.send_json(200, meta)
            return
        if path == "/sync":
            return self.get_sync()
        if path == "/proxy/status":
            if self.require_auth():
                return self.send_json(200, public_proxy_status())
            return
        return self.send_json(404, {"error": "not found"})

    do_HEAD = do_GET

    def do_PUT(self):
        if urllib.parse.urlsplit(self.path).path == "/sync":
            return self.put_sync()
        return self.send_json(404, {"error": "not found"})

    def do_POST(self):
        path = urllib.parse.urlsplit(self.path).path
        if path == "/setup/token":
            return self.setup_token()
        if path not in ("/proxy/config", "/proxy/check", "/proxy/subscription/refresh"):
            return self.send_json(404, {"error": "not found"})
        if not self.require_auth(allow_query=True, config_change=True):
            return
        raw = self.read_body(1024 * 1024)
        if raw is None:
            return self.send_json(413, {"error": "body too large"})
        data = {}
        ctype = self.headers.get("Content-Type") or ""
        try:
            if "application/json" in ctype and raw:
                data = json.loads(raw)
            elif raw:
                data = {k: v[0] for k, v in urllib.parse.parse_qs(raw.decode()).items()}
        except (ValueError, UnicodeDecodeError):
            return self.send_json(400, {"error": "invalid body"})
        if path == "/proxy/check":
            target = (data.get("target") or "https://www.google.com/generate_204").strip()
            if not re.match(r"^https?://", target):
                return self.send_json(400, {"error": "target must be http(s) URL"})
            return self.send_json(200, run_connectivity_check(target))
        with _proxy_lock:
            cfg = load_proxy_cfg()
            if path == "/proxy/config":
                for key in ("mode", "proxy_url", "subscription_url", "core_path", "selected_node"):
                    if key in data:
                        val = str(data[key]).strip()
                        # Secrets are never echoed back to the form; empty = keep existing.
                        if key in ("proxy_url", "subscription_url") and not val and cfg.get(key):
                            continue
                        cfg[key] = val
                if cfg.get("mode") not in ("none", "socks5", "http", "subscription"):
                    return self.send_json(400, {"error": "mode must be none|socks5|http|subscription"})
                stop_core()  # config changed: core (if any) restarts on next use
                save_proxy_cfg(cfg)
                log("proxy config updated, mode=%s" % cfg.get("mode"))
                return self.send_json(200, public_proxy_status(cfg))
            # subscription refresh
            url = (data.get("subscription_url") or cfg.get("subscription_url") or "").strip()
            if not url:
                return self.send_json(400, {"error": "未填写订阅链接"})
            cfg["subscription_url"] = url
            try:
                nodes = parse_subscription(fetch_subscription(url))
            except Exception as e:
                return self.send_json(502, {"error": "订阅拉取失败: %s" % str(e)[:200]})
            if not nodes:
                return self.send_json(422, {"error": "订阅内容无法解析（支持 Clash YAML / sing-box JSON / "
                                                      "base64 ss·vmess·trojan·vless）"})
            cfg["nodes"] = nodes
            if cfg.get("selected_node") not in [n.get("name") for n in nodes]:
                cfg["selected_node"] = nodes[0].get("name")
            cfg["mode"] = "subscription"
            stop_core()
            save_proxy_cfg(cfg)
            log("subscription refreshed: %d nodes" % len(nodes))
            return self.send_json(200, public_proxy_status(cfg))

    def setup_token(self):
        """First-run only: persist a browser-generated token (0600).

        Accepted only while no token is set and only from the LAN, so an
        existing token can never be read back or overwritten from the web.
        The custom header + JSON content type + same-origin check keep other
        websites from POSTing here cross-origin (CSRF) while unset.
        """
        if not self.client_is_lan():
            return self.send_json(403, {"error": "首次设置令牌仅限局域网访问；"
                                                 "请在家里网络打开本服务根页面完成设置"})
        if self.headers.get("X-AI-Pro-Setup") != "1" or \
                "application/json" not in (self.headers.get("Content-Type") or ""):
            return self.send_json(403, {"error": "请从本服务根页面的首次设置区域保存令牌"})
        origin = self.headers.get("Origin")
        if origin and urllib.parse.urlsplit(origin).netloc != (self.headers.get("Host") or ""):
            return self.send_json(403, {"error": "跨站请求已拒绝；请从本服务根页面保存令牌"})
        if current_token():
            return self.send_json(409, {"error": "访问令牌已设置，不能通过网页查看或覆盖；"
                                                 "如需更换，请在 fnOS「系统设置 → 应用设置 → "
                                                 "AI Pro 同步」中重置，再同步更新三端"})
        if "AI_PRO_SYNC_TOKEN" in os.environ:
            return self.send_json(409, {"error": "令牌由环境变量 AI_PRO_SYNC_TOKEN 管理"
                                                 "（当前为空），网页设置不会生效；"
                                                 "请改环境变量或取消该变量后重试"})
        raw = self.read_body(4096)
        if raw is None:
            return self.send_json(413, {"error": "body too large"})
        try:
            token = str(json.loads(raw).get("token") or "").strip()
        except (ValueError, AttributeError):
            return self.send_json(400, {"error": "请求格式不对：需要 JSON {\"token\": \"...\"}"})
        if not re.fullmatch(r"[!-~]{16,256}", token):
            return self.send_json(400, {"error": "令牌需为 16–256 位可见 ASCII 字符（不能含空格）；"
                                                 "建议用页面「生成令牌」生成"})
        with LOCK:
            if current_token():  # re-check under lock: first writer wins
                return self.send_json(409, {"error": "访问令牌刚刚已被设置，不能通过网页覆盖"})
            atomic_write(TOKEN_FILE, token.encode(), 0o600)
        log("access token set via first-run setup page")
        # Deliberately do not echo the token back; the page already has it.
        return self.send_json(200, {"ok": True, "token_set": True})

    def get_sync(self):
        if not self.require_auth():
            return
        meta = blob_meta()
        if not meta["exists"]:
            return self.send_json(404, {"error": "no sync blob yet"})
        if self.headers.get("If-None-Match") == meta["etag"]:
            self.send_response(304)
            self.send_header("ETag", meta["etag"])
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        with open(BLOB_PATH, "rb") as f:
            body = f.read()
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("ETag", meta["etag"])
        self.send_header("X-AI-Pro-Updated", meta["updated"])
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def put_sync(self):
        if not self.require_auth():
            return
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0:
            return self.send_json(400, {"error": "empty body"})
        if length > MAX_BLOB:
            return self.send_json(413, {"error": "blob too large (max 10 MiB)"})
        body = self.rfile.read(length)
        try:
            env = json.loads(body)
        except ValueError:
            return self.send_json(400, {"error": "body must be the encrypted envelope JSON"})
        if not isinstance(env, dict) or env.get("format") != "mh-encrypted-backup" \
                or not all(isinstance(env.get(k), str) and env[k] for k in ("kdf", "salt", "iv", "data")):
            return self.send_json(400, {"error": "invalid envelope: expect "
                                                  "{format:'mh-encrypted-backup',version,kdf,salt,iv,data}"})
        with LOCK:
            meta = blob_meta()
            if_match = self.headers.get("If-Match")
            if if_match and meta["exists"] and if_match != meta["etag"]:
                return self.send_json(412, {"error": "etag mismatch: NAS 上已有更新的同步文件",
                                            "etag": meta["etag"], "updated": meta["updated"]})
            if meta["exists"]:
                with open(BLOB_PATH, "rb") as f:
                    atomic_write(BAK_PATH, f.read())
            atomic_write(BLOB_PATH, body)
            new_meta = blob_meta()
        log("sync blob updated: %d bytes" % len(body))
        return self.send_json(200, {"ok": True, "size": new_meta["size"],
                                    "updated": new_meta["updated"], "etag": new_meta["etag"]},
                              {"ETag": new_meta["etag"]})

    def status_page(self):
        """Open status/setup page: no token needed, never shows an existing
        token or saved proxy secrets. Proxy state is loaded by the page via
        the token-authenticated /proxy/status API (token kept in
        sessionStorage only)."""
        meta, token_set = blob_meta(), bool(current_token())
        uptime = int(time.time() - STARTED)
        blob_txt = ("存在（%d 字节，更新于 %s）" % (meta["size"], meta["updated"])
                    if meta["exists"] else "尚不存在（等待任一端首次上传）")
        token_txt = ("已设置（本页不会显示令牌内容）" if token_set
                     else "未设置（请按下方「首次设置」生成并保存）")
        if token_set:
            setup_section = """
<p>✅ 访问令牌已设置。出于安全，本页<b>不会显示</b>令牌内容，也不能在这里覆盖它。</p>
<p>在下方填入你在安装向导 / fnOS 应用设置里设置的同一令牌，即可加载和修改代理设置。
如果忘了令牌：到 fnOS「系统设置 → 应用设置 → AI Pro 同步」重置一个新令牌，
然后在 AI Pro 三端同步更新。</p>"""
        else:
            setup_section = """
<p class="warn">⚠️ 还没有设置访问令牌。安装向导里留空也没关系，在这里完成首次设置即可：
未设置期间，局域网内任何设备都能读写加密同步文件、修改代理设置，
请尽快设置，且不要把 __PORT__ 端口映射到公网。</p>
<ol>
<li>点「生成令牌」，页面会在你的浏览器里生成一个随机令牌（不会上传到任何第三方）。</li>
<li>点「保存令牌」，令牌只会保存到 NAS 本机（文件权限 0600）。仅限局域网、且仅在未设置时可保存一次。</li>
<li>把令牌复制保存好（密码管理器），再按上方说明填到 AI Pro 三端。保存后本页不会再显示它。</li>
</ol>
<label>新令牌（也可自己改成 16 位以上的一串字符）</label>
<input id="generated_token" autocomplete="off" spellcheck="false"
 placeholder="点「生成令牌」后会出现在这里">
<div class="row">
<button type="button" id="generate_token">生成令牌</button>
<button type="button" id="save_generated_token">保存令牌</button>
<button type="button" id="copy_generated">复制令牌</button>
</div>
<p id="setup_msg"></p>
<div id="setup_done" class="ok" hidden>
<p>🎉 令牌已保存。现在请：</p>
<ol>
<li>复制上方令牌，保存到密码管理器（关掉本页后就看不到了）。</li>
<li>在 AI Pro 三端打开「设置 → NAS同步」：服务器地址填
<code class="addr_copy">（本页地址）</code>，访问令牌填刚复制的令牌，三端填同一个。</li>
<li>回到本页，下方代理设置已可用（令牌已填入本页会话）。</li>
</ol>
</div>"""
        page = """<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>AI Pro 同步 · 状态与设置</title><style>
:root{color-scheme:light dark}
*{box-sizing:border-box}
body{font-family:system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;
 max-width:760px;margin:0 auto;padding:24px 16px 48px;line-height:1.7}
h1{font-size:24px;margin:8px 0 4px} h2{font-size:17px;margin:0 0 8px}
.sub{opacity:.75;margin:0 0 16px}
.card{border:1px solid #8884;border-radius:12px;padding:16px 18px;margin:16px 0}
.warn{background:#fff3cd;color:#664d03;border:1px solid #e6c200;padding:10px 14px;border-radius:8px}
.ok{background:#e6f4ea;color:#14532d;border:1px solid #34a853;padding:10px 14px;border-radius:8px}
@media(prefers-color-scheme:dark){.warn{background:#3a3005;color:#ffe58a}
 .ok{background:#0d2b18;color:#a7f3c0}}
code{background:#8883;padding:1px 7px;border-radius:5px;word-break:break-all}
label{display:block;margin:12px 0 3px;font-weight:600}
input,select{width:100%;padding:9px 10px;border:1px solid #8888;border-radius:8px;
 background:transparent;color:inherit;font-size:15px}
button{padding:8px 16px;border:0;border-radius:8px;background:#1677ff;color:#fff;
 font-size:15px;cursor:pointer}
button.ghost{background:transparent;color:#1677ff;border:1px solid #1677ff}
button:disabled{opacity:.5;cursor:default}
.row{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px;align-items:center}
.kv{display:grid;grid-template-columns:110px 1fr;gap:4px 12px}
.kv dt{opacity:.75}.kv dd{margin:0}
.small{font-size:13px;opacity:.8}
</style></head><body>
<h1>AI Pro 同步服务</h1>
<p class="sub">三端加密同步的 NAS 端。服务器只保存客户端加密后的文件，
看不到明文、同步密码与账号凭据。</p>

<section class="card"><h2>服务状态</h2>
<dl class="kv">
<dt>健康状态</dt><dd>✅ 正常运行</dd>
<dt>版本</dt><dd>__VERSION__</dd>
<dt>端口</dt><dd>__PORT__（已运行 __UPTIME__ 秒）</dd>
<dt>同步文件</dt><dd>__BLOB__</dd>
<dt>访问令牌</dt><dd id="token_status_text">__TOKEN_TXT__</dd>
</dl></section>

<section class="card"><h2>在 AI Pro 三端里怎么填</h2>
<ol>
<li>打开 AI Pro（Android / Windows / macOS），进入「设置 → NAS同步」。</li>
<li>服务器地址填：<code id="server_addr">（本页地址）</code>
<button type="button" class="ghost" id="copy_addr">复制地址</button></li>
<li>访问令牌填：与本服务设置的令牌相同，三端填同一个。</li>
<li>同步密码另行设置、三端一致（它和访问令牌是两回事，NAS 上没有同步密码）。</li>
<li>先在常用的一端保存并同步上传，再到其他端下载合并。</li>
</ol>
<p class="small">本服务是局域网明文 HTTP：不要把 __PORT__ 端口映射到公网；
外网使用请走 VPN / FN Connect / 反向代理 HTTPS。密文即使被截获也解不开，
但令牌需要保护。</p></section>

<section class="card"><h2>访问令牌</h2>
__SETUP_SECTION__
<label for="access_token">本页使用的访问令牌（管理下方代理设置时用）</label>
<input id="access_token" type="password" autocomplete="off" spellcheck="false"
 placeholder="填入与 AI Pro 三端相同的令牌">
<div class="row">
<button type="button" id="save_token_session">保存并加载代理状态</button>
<button type="button" class="ghost" id="clear_token">清除</button>
<label style="margin:0;font-weight:400"><input type="checkbox" id="show_token"
 style="width:auto"> 显示令牌</label>
</div>
<p class="small">令牌只保存在本标签页的 sessionStorage 里，关掉标签页即清除；
它只会作为 Authorization 头发送给本服务，不会发往任何第三方。</p>
</section>

<section class="card"><h2>本应用代理（仅本应用，不影响 NAS 系统与其他应用）</h2>
<p id="proxy_status_text">填写上方访问令牌后，将自动加载当前代理状态。</p>
<label>模式</label><select id="mode">
<option value="none">不用代理（直连）</option>
<option value="socks5">SOCKS5 代理</option>
<option value="http">HTTP 代理</option>
<option value="subscription">机场订阅（需 sing-box 核心）</option>
</select>
<label>SOCKS5 / HTTP 代理地址（如 socks5://127.0.0.1:7890）</label>
<input id="proxy_url" autocomplete="off" spellcheck="false"
 placeholder="socks5://user:pass@host:port（已保存时留空=保留原值）">
<label>机场订阅链接（Clash / sing-box / base64）</label>
<input id="subscription_url" autocomplete="off" spellcheck="false"
 placeholder="https://…（已保存时留空=保留原值）">
<label>sing-box 核心路径（订阅节点走流量必需；SOCKS5/HTTP 不需要）</label>
<input id="core_path" autocomplete="off" spellcheck="false" placeholder="/vol1/…/sing-box">
<label>节点</label><select id="selected_node"></select>
<div class="row">
<button type="button" id="save_proxy">保存设置</button>
<button type="button" id="refresh_sub">刷新订阅</button>
<button type="button" id="check_proxy">连通性检测</button>
</div>
<p id="msg"></p>
<p class="small">说明：SOCKS5/HTTP 代理由本服务直接实现出站；订阅里的
ss/vmess/trojan/vless 节点本服务只负责解析与列出，真正走流量需要你提供
sing-box 二进制路径，本服务会生成配置并以本地 SOCKS5（127.0.0.1:__CORE_PORT__）
拉起它，仅供本应用使用。已保存的代理/订阅密钥不会回显到本页。</p>
</section>

<script>
"use strict";
const TOKEN_SET = __TOKEN_SET__;
const $ = id => document.getElementById(id);
const SESSION_KEY = "ai-pro-sync-token";
$("server_addr").textContent = location.origin;
document.querySelectorAll(".addr_copy").forEach(el => el.textContent = location.origin);

// Migrate legacy ?token= links into sessionStorage and strip it from the URL.
try {
  const q = new URLSearchParams(location.search);
  if (q.get("token")) {
    sessionStorage.setItem(SESSION_KEY, q.get("token"));
    history.replaceState(null, "", location.pathname);
  }
  const saved = sessionStorage.getItem(SESSION_KEY);
  if (saved) $("access_token").value = saved;
} catch (e) { /* sessionStorage unavailable: token input still works per-page */ }

const tokenValue = () => $("access_token").value.trim();
function authHeaders(json) {
  const h = {};
  if (json) h["Content-Type"] = "application/json";
  if (tokenValue()) h["Authorization"] = "Bearer " + tokenValue();
  return h;
}
function setMsg(text) { $("msg").textContent = text; }
async function copyText(text, doneText, target) {
  const el = target || $("msg");
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
    } else {  // plain-HTTP LAN page: clipboard API is usually unavailable
      const ta = document.createElement("textarea");
      ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      document.execCommand("copy"); ta.remove();
    }
    el.textContent = doneText;
  } catch (e) { el.textContent = "复制失败，请长按/选中手动复制。"; }
}

async function loadProxy() {
  let r, j;
  try {
    r = await fetch("/proxy/status", {headers: authHeaders(false)});
    j = await r.json().catch(() => ({}));
  } catch (e) { setMsg("❌ 无法连接本服务，请确认 NAS 与本页地址可达。"); return; }
  if (r.status === 401) {
    $("proxy_status_text").textContent =
      "🔒 代理状态需要访问令牌：在上方填入与 AI Pro 三端相同的令牌后点「保存并加载代理状态」。";
    return;
  }
  if (!r.ok) { setMsg("❌ " + (j.error || ("HTTP " + r.status))); return; }
  $("mode").value = j.mode || "none";
  $("core_path").value = j.core_path || "";
  if (j.proxy) $("proxy_url").placeholder = "已保存：" + j.proxy + "（留空=保留原值）";
  if (j.subscription) $("subscription_url").placeholder =
    "已保存：" + j.subscription + "（留空=保留原值）";
  const sel = $("selected_node");
  sel.innerHTML = "";
  (j.nodes || []).forEach(n => {
    const o = document.createElement("option");
    o.value = n.name || "";
    o.textContent = (n.name || "") + "（" + (n.type || "") + " " +
      (n.server || "") + ":" + (n.port || "") + "）";
    if (n.name === j.selected_node) o.selected = true;
    sel.appendChild(o);
  });
  const c = j.last_check || {};
  const checkTxt = !c.at ? "未检测" :
    ((c.ok ? "✅ 通" : "❌ 不通") + " · " + c.latency_ms + " ms · " + c.via +
     " · " + c.at + (c.error ? " · " + c.error : ""));
  $("proxy_status_text").textContent =
    "当前模式：" + (j.mode || "none") + " · 节点：" + (j.selected_node || "—") +
    " · sing-box 核心：" + (j.core_running ? "运行中" : "未运行") +
    " · 连通性：" + checkTxt;
}

async function postProxy(path, body) {
  let r, j;
  try {
    r = await fetch(path, {method: "POST", headers: authHeaders(true),
                           body: JSON.stringify(body)});
    j = await r.json().catch(() => ({}));
  } catch (e) { setMsg("❌ 无法连接本服务，请确认 NAS 与本页地址可达。"); return; }
  if (r.status === 401) {
    setMsg("❌ 令牌不正确或未填写：请在上方填入与 AI Pro 三端相同的访问令牌。");
    return;
  }
  if (!r.ok) { setMsg("❌ " + (j.error || ("HTTP " + r.status))); return; }
  setMsg("✅ 成功。");
  loadProxy();
}
const val = id => $(id).value.trim();
$("save_proxy").addEventListener("click", () => postProxy("/proxy/config", {
  mode: val("mode"), proxy_url: val("proxy_url"),
  subscription_url: val("subscription_url"), core_path: val("core_path"),
  selected_node: val("selected_node")}));
$("refresh_sub").addEventListener("click", () =>
  postProxy("/proxy/subscription/refresh", {subscription_url: val("subscription_url")}));
$("check_proxy").addEventListener("click", () => postProxy("/proxy/check", {}));

$("copy_addr").addEventListener("click", () =>
  copyText(location.origin, "✅ 服务器地址已复制，粘贴到 AI Pro「设置 → NAS同步」。"));
$("save_token_session").addEventListener("click", () => {
  try { sessionStorage.setItem(SESSION_KEY, tokenValue()); } catch (e) {}
  setMsg(tokenValue() ? "令牌已保存在本标签页会话，正在加载代理状态…" : "尚未填写令牌。");
  loadProxy();
});
$("clear_token").addEventListener("click", () => {
  try { sessionStorage.removeItem(SESSION_KEY); } catch (e) {}
  $("access_token").value = "";
  $("proxy_status_text").textContent = "已清除本页令牌。填写访问令牌后将自动加载代理状态。";
  setMsg("");
});
$("show_token").addEventListener("change", e => {
  $("access_token").type = e.target.checked ? "text" : "password";
});
$("access_token").addEventListener("change", () => {
  try { sessionStorage.setItem(SESSION_KEY, tokenValue()); } catch (e) {}
  if (tokenValue()) loadProxy();
});

// First-run token setup (elements exist only while no token is set).
if ($("generate_token")) {
  $("generate_token").addEventListener("click", () => {
    try {
      const bytes = new Uint8Array(32);
      crypto.getRandomValues(bytes);
      $("generated_token").value =
        Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
      $("setup_msg").textContent = "已生成（尚未保存）。确认无误后点「保存令牌」。";
    } catch (e) {
      $("setup_msg").textContent =
        "浏览器无法生成随机令牌，请自己在上方输入 16 位以上的一串字符再保存。";
    }
  });
  $("copy_generated").addEventListener("click", () => {
    const t = $("generated_token").value.trim();
    if (t) copyText(t, "✅ 令牌已复制，请保存到密码管理器，并填到 AI Pro 三端。",
                    $("setup_msg"));
    else $("setup_msg").textContent = "还没有令牌，先点「生成令牌」。";
  });
  $("save_generated_token").addEventListener("click", async () => {
    const t = $("generated_token").value.trim();
    if (t.length < 16) {
      $("setup_msg").textContent = "令牌至少 16 位：先点「生成令牌」，或自己输入更长的一串。";
      return;
    }
    let r, j;
    try {
      r = await fetch("/setup/token", {
        method: "POST",
        headers: {"Content-Type": "application/json", "X-AI-Pro-Setup": "1"},
        body: JSON.stringify({token: t})});
      j = await r.json().catch(() => ({}));
    } catch (e) {
      $("setup_msg").textContent = "❌ 无法连接本服务，请确认 NAS 与本页地址可达。";
      return;
    }
    if (!r.ok) { $("setup_msg").textContent = "❌ " + (j.error || ("HTTP " + r.status)); return; }
    $("setup_msg").textContent = "✅ 令牌已保存到 NAS。";
    $("setup_done").hidden = false;
    $("generate_token").disabled = true;
    $("save_generated_token").disabled = true;
    $("token_status_text").textContent = "已设置（本页不会显示令牌内容）";
    $("access_token").value = t;
    try { sessionStorage.setItem(SESSION_KEY, t); } catch (e) {}
    loadProxy();
  });
}

if (tokenValue() || !TOKEN_SET) loadProxy();
</script></body></html>"""
        page = (page.replace("__SETUP_SECTION__", setup_section)
                    .replace("__VERSION__", html.escape(VERSION))
                    .replace("__PORT__", str(PORT))
                    .replace("__CORE_PORT__", str(CORE_SOCKS_PORT))
                    .replace("__UPTIME__", str(uptime))
                    .replace("__BLOB__", html.escape(blob_txt))
                    .replace("__TOKEN_TXT__", html.escape(token_txt))
                    .replace("__TOKEN_SET__", "true" if token_set else "false"))
        body = page.encode()
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Security-Policy",
                         "default-src 'none'; script-src 'unsafe-inline'; "
                         "style-src 'unsafe-inline'; connect-src 'self'; "
                         "base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

def main():
    os.makedirs(DATA_DIR, exist_ok=True)
    if not current_token():
        log("WARNING: no token set; LAN-only use, do not expose port %d to the internet" % PORT)
    srv = ThreadingHTTPServer((HOST, PORT), Handler)
    log("ai-pro-sync %s listening on %s:%d, data=%s" % (VERSION, HOST, PORT, DATA_DIR))
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        stop_core()


if __name__ == "__main__":
    main()
