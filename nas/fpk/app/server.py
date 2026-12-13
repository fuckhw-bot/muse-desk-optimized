#!/usr/bin/env python3
"""AI Pro for fnOS (飞牛 NAS): full multi-account web client + four-end sync hub.
Python 3 stdlib only, zero deps.

Two distinct data planes, kept apart on purpose:
  1. Sync hub: ONE client-side-encrypted blob (ai-pro-sync.enc.json) shared
     by Android / Windows / macOS. The server never sees its plaintext or
     the sync password (AES-256-GCM + PBKDF2 happens in those clients).
  2. NAS web client (the fourth end): accounts added in this web UI are
     stored NAS-locally in accounts.json (0600). Their imported cookies ARE
     credentials held by this service so it can reverse-proxy chat and
     probe quota server-side; cookie values are never returned to the
     browser, never logged, and are not merged into the encrypted blob
     (this service cannot decrypt it). See nas/README.md for honest limits.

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
import http.client
import ipaddress
import json
import os
import re
import secrets
import shutil
import signal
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

VERSION = os.environ.get("AI_PRO_SYNC_VERSION") or os.environ.get("TRIM_APPVER") or "2.0.8"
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
ACCOUNTS_PATH = os.path.join(DATA_DIR, "accounts.json")
SETTINGS_PATH = os.path.join(DATA_DIR, "settings.json")
WEBUI_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "webui.html")
# Local dev/tests only: allow chat/quota upstreams on private/loopback IPs
# (a fake upstream in tests). Never set by the fpk cmd/main in production.
ALLOW_PRIVATE_UPSTREAM = os.environ.get("AI_PRO_ALLOW_PRIVATE_UPSTREAM") == "1"
SESSION_COOKIE = "ai_pro_session"
# Each account's chat iframe gets its OWN origin (dedicated port) so a
# platform page's JS cannot read the NAS token/parent DOM or call other
# accounts' proxy paths (cross-origin + Origin checks block it). Cookies
# ignore ports, so the session cookie still reaches the chat origin.
# 0 disables; bind failure falls back to same-origin /chat (documented).
CHAT_PORT_BASE = int(os.environ.get("AI_PRO_CHAT_PORT_BASE") or "18800")
_chat_listeners = {}
_chat_listeners_lock = threading.Lock()
SESSION_TTL = 12 * 3600
MAX_CHAT_BODY = 32 * 1024 * 1024
MAX_COOKIE_IMPORT = 256 * 1024
BROWSER_UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
              "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")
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
            return f.read().strip().lstrip("\ufeff").strip()
    except OSError:
        return ""


def blob_meta():
    # Open first, then fstat+hash the same inode: a concurrent atomic
    # replace can never pair one version's size/mtime with another's etag.
    try:
        f = open(BLOB_PATH, "rb")
    except OSError:
        return {"exists": False, "size": 0, "updated": None, "etag": None}
    with f:
        st = os.fstat(f.fileno())
        h = hashlib.sha256()
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return {"exists": True, "size": st.st_size,
            "updated": datetime.fromtimestamp(st.st_mtime, timezone.utc).isoformat(timespec="seconds"),
            "etag": '"' + h.hexdigest() + '"'}


def atomic_write(path, data: bytes, mode=0o600):
    parent = os.path.dirname(path)
    if parent:
        os.makedirs(parent, exist_ok=True)
    # Unique tmp per call: threads in this process share the pid, and two
    # writers to the same path must never share (and clobber) one tmp file.
    tmp = "%s.tmp.%d.%s" % (path, os.getpid(), secrets.token_hex(6))
    try:
        with open(tmp, "wb") as f:
            f.write(data)
            f.flush()
            os.fsync(f.fileno())
        os.chmod(tmp, mode)
        os.replace(tmp, path)
    except BaseException:
        try:
            os.unlink(tmp)
        except OSError:
            pass
        raise
    if parent:  # best-effort durability of the rename itself
        try:
            dfd = os.open(parent, os.O_RDONLY)
            try:
                os.fsync(dfd)
            finally:
                os.close(dfd)
        except OSError:
            pass


# ---------------------------------------------------------------- proxy ----
# Config lives in DATA_DIR/proxy.json (0600). Fields:
#   mode: "none" | "socks5" | "http" | "subscription"
#   proxy_url: socks5://[user:pass@]host:port or http://...
#   subscription_url, core_path, selected_node (name), nodes: [parsed nodes]
#   last_check: {ok, latency_ms, target, at, via, error}
_proxy_lock = threading.Lock()
_core_lock = threading.RLock()
_core_proc = None
_core_fingerprint = None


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
            if hostport.startswith("["):  # IPv6 literal [::1]:8388
                host, _, port = hostport[1:].partition("]:")
            else:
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


def _safe_int(v, default=0):
    try:
        return int(str(v).strip())
    except (TypeError, ValueError):
        return default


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
                "server": n.get("server"), "port": _safe_int(n.get("port")),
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
                    "server": o.get("server"), "port": _safe_int(o.get("server_port")),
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
    # http(s) only: urllib would otherwise happily read file:// (local
    # files) or ftp:// on behalf of whoever can call the refresh API.
    if not re.match(r"^https?://", url or "", re.IGNORECASE):
        raise ValueError("订阅链接需以 http:// 或 https:// 开头")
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
    if len(user.encode()) > 255 or len(pwd.encode()) > 255:
        raise ConnectionError("socks5 username/password too long")
    if not p.hostname:
        raise ConnectionError("socks5 proxy address missing host")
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
    if len(hb) > 255:
        raise ConnectionError("target hostname too long for socks5")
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
    # Read the CONNECT response header byte-wise: a bulk recv could swallow
    # the first bytes of the tunneled stream (e.g. a TLS ServerHello that
    # arrived in the same segment), corrupting the tunnel.
    resp = b""
    while not resp.endswith(b"\r\n\r\n"):
        chunk = sock.recv(1)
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
    sock = connect_upstream(host, port, proxy_url, proxy_kind, timeout,
                            block_private=False)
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
    global _core_proc, _core_fingerprint
    with _core_lock:
        if _core_proc and _core_proc.poll() is None:
            _core_proc.terminate()
            try:
                _core_proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                _core_proc.kill()
        _core_proc = None
        _core_fingerprint = None


def ensure_core(cfg):
    """Spawn sing-box (user-supplied binary) exposing local SOCKS5. Returns proxy url."""
    with _core_lock:  # concurrent checks must not spawn competing cores
        return _ensure_core_locked(cfg)


def _ensure_core_locked(cfg):
    global _core_proc, _core_fingerprint
    fingerprint = hashlib.sha256(json.dumps(
        {k: cfg.get(k) for k in ("core_path", "selected_node", "nodes")},
        sort_keys=True, ensure_ascii=False, default=str).encode()).hexdigest()
    if _core_proc and _core_proc.poll() is None:
        if _core_fingerprint == fingerprint:
            return "socks5://127.0.0.1:%d" % CORE_SOCKS_PORT
        stop_core()  # node/config changed under a running core: restart it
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
    _core_fingerprint = fingerprint
    with open(log_path, "ab") as lf:
        try:
            os.chmod(log_path, 0o600)  # may name node servers
        except OSError:
            pass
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


def _validate_proxy_cfg(cfg):
    """Reject proxy settings that could never work, at save time."""
    mode, url = cfg.get("mode", "none"), (cfg.get("proxy_url") or "").strip()
    if mode in ("socks5", "http") and url:
        p = urllib.parse.urlsplit(url if "://" in url else mode + "://" + url)
        want = ("socks5", "socks") if mode == "socks5" else ("http",)
        if p.scheme.lower() not in want or not p.hostname:
            return "代理地址格式不对：%s 模式请填 %s://[user:pass@]host:port" % (mode, mode)
        try:
            _ = p.port
        except ValueError:
            return "代理地址端口不对"
    sub = (cfg.get("subscription_url") or "").strip()
    if sub and not re.match(r"^https?://", sub, re.IGNORECASE):
        return "订阅链接需以 http:// 或 https:// 开头"
    core = (cfg.get("core_path") or "").strip()
    if core and not os.path.isabs(core):
        return "sing-box 核心路径需填绝对路径（如 /vol1/.../sing-box）"
    return None


def _etag_matches(header, etag, strong):
    """If-Match (strong) / If-None-Match (weak) list + "*" handling."""
    if not header:
        return False
    for cand in header.split(","):
        cand = cand.strip()
        if cand == "*":
            return True
        if strong:
            if cand == etag:  # weak W/"..." never strong-matches
                return True
        elif cand.removeprefix("W/") == etag:
            return True
    return False


def _valid_envelope(env):
    """Shape-check the client-encrypted envelope without decrypting it.

    Permissive about version/kdf (a newer client may sync through an old
    NAS) but strict that salt/iv/data are real base64 of plausible size,
    so a garbage upload cannot replace a good blob.
    """
    if not isinstance(env, dict) or env.get("format") != "mh-encrypted-backup":
        return False
    if not isinstance(env.get("version"), int) or env["version"] < 1:
        return False
    if not isinstance(env.get("kdf"), str) or not 0 < len(env["kdf"]) <= 64:
        return False
    try:
        salt = base64.b64decode(env["salt"], validate=True)
        iv = base64.b64decode(env["iv"], validate=True)
        data = base64.b64decode(env["data"], validate=True)
    except Exception:
        return False
    return 8 <= len(salt) <= 64 and 8 <= len(iv) <= 32 and len(data) >= 17



# ------------------------------------------------------- accounts / quota ----
# NAS web client (fourth end). Accounts live in DATA_DIR/accounts.json (0600,
# atomic writes). Imported cookies are credentials: they are used only for
# server-side chat proxying / quota probes, are never sent back to the
# browser (public_account exposes names/counts only) and never logged.
_accounts_lock = threading.RLock()
_settings_lock = threading.Lock()

# hosts: exact host or any subdomain of a listed suffix is allowed upstream.
# Auth hosts are included so in-proxy email/password login redirects work;
# OAuth popups / passkeys still cannot work through a path-prefix proxy
# (documented in README) -- cookie import is the reliable login path.
PLATFORMS = {
    "muse": {"label": "Muse", "url": "https://muse.ai/", "color": "#1677ff",
             "hosts": ["muse.ai"]},
    "hark": {"label": "Hark", "url": "https://hark.com/", "color": "#7c3aed",
             "hosts": ["hark.com"]},
    "chatgpt": {"label": "ChatGPT", "url": "https://chatgpt.com/", "color": "#0f766e",
                "hosts": ["chatgpt.com", "auth.openai.com", "oaistatic.com",
                          "oaiusercontent.com"]},
    "claude": {"label": "Claude", "url": "https://claude.ai/", "color": "#c2410c",
               "hosts": ["claude.ai", "anthropic.com"]},
    "gemini": {"label": "Gemini", "url": "https://gemini.google.com/", "color": "#2563eb",
               "hosts": ["gemini.google.com", "accounts.google.com",
                         "www.google.com", "googleusercontent.com", "gstatic.com"]},
    "grok": {"label": "Grok", "url": "https://grok.com/", "color": "#111827",
             "hosts": ["grok.com", "x.ai"]},
    "deepseek": {"label": "DeepSeek", "url": "https://chat.deepseek.com/",
                 "color": "#4d6bfe", "hosts": ["deepseek.com"]},
    "kimi": {"label": "Kimi", "url": "https://www.kimi.com/", "color": "#0ea5e9",
             "hosts": ["kimi.com", "moonshot.cn"]},
    "qwen": {"label": "通义千问", "url": "https://chat.qwen.ai/", "color": "#9333ea",
             "hosts": ["qwen.ai", "tongyi.com"]},
    "doubao": {"label": "豆包", "url": "https://www.doubao.com/chat/",
               "color": "#0891b2", "hosts": ["doubao.com", "volces.com"]},
    "perplexity": {"label": "Perplexity", "url": "https://www.perplexity.ai/",
                   "color": "#0d9488", "hosts": ["perplexity.ai"]},
    "copilot": {"label": "Copilot", "url": "https://copilot.microsoft.com/",
                "color": "#0284c7", "hosts": ["copilot.microsoft.com",
                                              "login.microsoftonline.com"]},
    "custom": {"label": "自定义站点", "url": "", "color": "#64748b", "hosts": []},
}


def _host_allowed(host, suffixes):
    host = (host or "").lower().rstrip(".")
    return bool(host) and any(host == s or host.endswith("." + s) for s in suffixes)


def account_base_url(account):
    if account.get("platform") == "custom":
        return account.get("custom_url") or ""
    info = PLATFORMS.get(account.get("platform") or "", {})
    return account.get("custom_url") or info.get("url") or ""


def account_allowed_suffixes(account):
    info = PLATFORMS.get(account.get("platform") or "", {})
    suffixes = list(info.get("hosts") or [])
    base_host = urllib.parse.urlsplit(account_base_url(account)).hostname
    if base_host and base_host not in suffixes:
        suffixes.append(base_host)
    return suffixes


def host_allowed_for_account(account, host):
    return _host_allowed(host, account_allowed_suffixes(account))


def validate_custom_url(url, platform):
    """Return (normalized_url, error). Custom sites: https only (http only
    under the explicit local-test flag), no credentials-in-URL, no private
    IP literals -- the chat proxy must not become an SSRF oracle into the LAN."""
    url = (url or "").strip()
    if not url:
        return "", ("自定义站点必须填网址（https://…）" if platform == "custom" else None)
    if "://" not in url:
        url = "https://" + url
    p = urllib.parse.urlsplit(url)
    if p.scheme not in ("https",) and not (ALLOW_PRIVATE_UPSTREAM and p.scheme == "http"):
        return "", "网址需以 https:// 开头"
    if not p.hostname or p.username or p.password:
        return "", "网址格式不对（不要把账号密码写进网址）"
    if not ALLOW_PRIVATE_UPSTREAM:
        try:
            ip = ipaddress.ip_address(p.hostname)
            if not ip.is_global:
                return "", "不能填局域网/本机地址（防止代理被用来探测内网）"
        except ValueError:
            pass  # hostname: resolved-IP check happens at connect time
        if p.hostname in ("localhost",) or p.hostname.endswith(".local"):
            return "", "不能填局域网/本机地址（防止代理被用来探测内网）"
    path = p.path or "/"
    return urllib.parse.urlunsplit((p.scheme, p.netloc, path, "", "")), None


def load_accounts():
    """Missing file -> []. Corrupt file -> ValueError (never silently wipe
    accounts by treating corruption as empty and overwriting on next save)."""
    try:
        with open(ACCOUNTS_PATH, "r", encoding="utf-8") as f:
            obj = json.load(f)
    except FileNotFoundError:
        return []
    except (OSError, ValueError) as e:
        raise ValueError("accounts.json 读取失败（%s）；文件已保留未覆盖，"
                         "请检查数据目录后重试" % type(e).__name__)
    accounts = obj.get("accounts") if isinstance(obj, dict) else obj
    if not isinstance(accounts, list):
        raise ValueError("accounts.json 格式不对；文件已保留未覆盖")
    return [a for a in accounts if isinstance(a, dict) and a.get("id")]


def save_accounts(accounts):
    atomic_write(ACCOUNTS_PATH,
                 json.dumps({"version": 1, "accounts": accounts},
                            ensure_ascii=False).encode(), 0o600)


def find_account(accounts, account_id):
    return next((a for a in accounts if a.get("id") == account_id), None)


def _now_iso():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def public_account(a):
    """Browser-safe view: cookie VALUES never leave the server."""
    cookies = a.get("cookies") or []
    now = time.time()
    info = PLATFORMS.get(a.get("platform") or "", {})
    return {
        "id": a.get("id"), "platform": a.get("platform"),
        "platform_label": info.get("label") or a.get("platform"),
        "color": info.get("color") or "#64748b",
        "name": a.get("name") or info.get("label") or "账号",
        "note": a.get("note") or "",
        "base_url": account_base_url(a),
        "custom_url": a.get("custom_url") or "",
        "has_cookies": bool(cookies),
        "cookie_count": len(cookies),
        "cookie_names": sorted({c.get("name") for c in cookies if c.get("name")}),
        "expired_cookie_count": sum(1 for c in cookies
                                    if c.get("expires") and c["expires"] < now),
        "quota": a.get("quota"),
        "created_at": a.get("created_at"), "last_opened_at": a.get("last_opened_at"),
        "chat_path": "/chat/%s/" % a.get("id"),
    }


# ---- cookie import / jar ----
_COOKIE_NAME_RE = re.compile(r"^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$")


def _parse_expires(v):
    if v in (None, "", 0):
        return None
    if isinstance(v, (int, float)):
        # EditThisCookie uses epoch seconds; some exporters use ms.
        return float(v) / 1000.0 if v > 1e12 else float(v)
    text = str(v).strip()
    try:
        return float(text)
    except ValueError:
        pass
    try:
        from email.utils import parsedate_to_datetime
        dt = parsedate_to_datetime(text)
        if dt:
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            return dt.timestamp()
    except Exception:
        pass
    try:
        dt = datetime.fromisoformat(text.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.timestamp()
    except ValueError:
        return None


def _cookie_domain_ok(account, domain):
    domain = (domain or "").lower().lstrip(".").rstrip(".")
    if not domain or "." not in domain:
        return False
    for suffix in account_allowed_suffixes(account):
        if domain == suffix or domain.endswith("." + suffix) or \
                suffix.endswith("." + domain):
            return True
    return False


def _normalize_cookie(account, name, value, domain=None, path=None,
                      expires=None, secure=None, http_only=None):
    name = str(name or "").strip()
    value = "" if value is None else str(value)
    if not _COOKIE_NAME_RE.match(name) or len(name) > 256 or len(value) > 16384:
        return None
    if any(ord(ch) < 32 or ord(ch) == 127 for ch in value) or ";" in value:
        return None
    base_host = urllib.parse.urlsplit(account_base_url(account)).hostname or ""
    domain = (str(domain).strip().lower().lstrip(".").rstrip(".")
              if domain else base_host)
    if not _cookie_domain_ok(account, domain):
        return None
    path = str(path or "/")
    if not path.startswith("/"):
        path = "/" + path
    base_scheme = urllib.parse.urlsplit(account_base_url(account)).scheme
    return {"name": name, "value": value, "domain": domain, "path": path[:512],
            "expires": _parse_expires(expires),
            "secure": (base_scheme == "https") if secure is None else bool(secure),
            "http_only": bool(http_only)}


def parse_cookie_import(raw, account):
    """Accept: 'a=1; b=2' header string, JSON array (EditThisCookie style),
    JSON object {name:value} / {cookies:[...]}, Netscape cookies.txt.
    Returns (cookies, rejected_count). Domains unrelated to the platform
    are rejected so a stray export cannot plant another site's cookies."""
    items = []  # (name, value, domain, path, expires, secure, http_only)
    if isinstance(raw, dict):
        raw = raw.get("cookies", raw.get("cookie", raw))
    if isinstance(raw, str):
        text = raw.strip()
        if text.lower().startswith("cookie:"):
            text = text[7:].strip()
        if text[:1] in "[{":
            try:
                return parse_cookie_import(json.loads(text), account)
            except ValueError:
                pass
        for line in text.splitlines():
            line = line.strip()
            if not line or line.startswith("#") and "\t" not in line:
                continue
            if "\t" in line:  # Netscape: domain flag path secure expires name value
                parts = line.lstrip("#").split("\t")
                if len(parts) >= 7:
                    items.append((parts[5], parts[6], parts[0], parts[2],
                                  parts[4], parts[3].upper() == "TRUE", False))
                    continue
            for pair in line.split(";"):
                pair = pair.strip()
                if "=" in pair:
                    n, v = pair.split("=", 1)
                    # Skip Set-Cookie attributes pasted by mistake.
                    if n.strip().lower() in ("path", "domain", "expires",
                                             "max-age", "samesite"):
                        continue
                    items.append((n, v.strip().strip('"'), None, None, None, None, False))
    elif isinstance(raw, list):
        for entry in raw:
            if isinstance(entry, dict) and entry.get("name") is not None:
                items.append((entry.get("name"), entry.get("value"),
                              entry.get("domain"), entry.get("path"),
                              entry.get("expirationDate", entry.get("expires")),
                              entry.get("secure"),
                              entry.get("httpOnly", entry.get("http_only"))))
            elif isinstance(entry, str) and "=" in entry:
                n, v = entry.split("=", 1)
                items.append((n, v, None, None, None, None, False))
    elif isinstance(raw, dict):
        for n, v in raw.items():
            if isinstance(v, (str, int, float)):
                items.append((n, v, None, None, None, None, False))
    cookies, rejected, seen = [], 0, {}
    for name, value, domain, path, expires, secure, http_only in items[:400]:
        cookie = _normalize_cookie(account, name, value, domain, path,
                                   expires, secure, http_only)
        if cookie is None:
            rejected += 1
            continue
        seen[(cookie["name"], cookie["domain"], cookie["path"])] = cookie
    cookies = list(seen.values())
    return cookies, rejected


def cookie_header_for(cookies, host, path="/", secure=True):
    host = (host or "").lower()
    now, pairs = time.time(), []
    for c in cookies or []:
        domain = (c.get("domain") or "").lower()
        if not (host == domain or host.endswith("." + domain)):
            continue
        cpath = c.get("path") or "/"
        if not (path == cpath or path.startswith(cpath.rstrip("/") + "/")
                or cpath == "/"):
            continue
        if c.get("secure") and not secure:
            continue
        if c.get("expires") and c["expires"] < now:
            continue
        pairs.append("%s=%s" % (c["name"], c["value"]))
    return "; ".join(pairs)


def merge_set_cookies(cookies, set_cookie_headers, host, request_path="/"):
    """Merge upstream Set-Cookie into the per-account jar (in place).
    Returns True if anything changed. Browser never sees these headers."""
    changed = False
    for header in set_cookie_headers or []:
        first, _, rest = str(header).partition(";")
        if "=" not in first:
            continue
        name, value = first.split("=", 1)
        attrs = {}
        for part in rest.split(";"):
            k, _, v = part.strip().partition("=")
            if k:
                attrs[k.lower()] = v.strip()
        domain = attrs.get("domain") or host
        # A site may only set cookies for itself / a parent domain.
        if not (host == domain.lstrip(".") or
                host.endswith("." + domain.lstrip("."))):
            continue
        path = attrs.get("path") or "/"
        expires = _parse_expires(attrs.get("expires"))
        if attrs.get("max-age") is not None:
            try:
                expires = time.time() + int(attrs["max-age"])
            except ValueError:
                pass
        key = (name.strip(), domain.lstrip(".").lower(), path)
        existing = next((c for c in cookies
                         if (c["name"], c["domain"], c["path"]) == key), None)
        if expires is not None and expires <= time.time():
            if existing:
                cookies.remove(existing)
                changed = True
            continue
        cookie = {"name": key[0], "value": value.strip(), "domain": key[1],
                  "path": path, "expires": expires,
                  "secure": "secure" in attrs, "http_only": "httponly" in attrs}
        if not _COOKIE_NAME_RE.match(cookie["name"]) or \
                any(ord(ch) < 32 for ch in cookie["value"]):
            continue
        if existing:
            if existing != cookie:
                existing.update(cookie)
                changed = True
        else:
            cookies.append(cookie)
            changed = True
    return changed


def persist_account_cookies(account_id, set_cookie_headers, host, path="/"):
    if not set_cookie_headers:
        return
    with _accounts_lock:
        try:
            accounts = load_accounts()
        except ValueError:
            return
        account = find_account(accounts, account_id)
        if account is None:
            return
        cookies = account.setdefault("cookies", [])
        if merge_set_cookies(cookies, set_cookie_headers, host, path):
            save_accounts(accounts)


# ---- outbound request (quota probes / diagnose; chat streams separately) ----
def connect_upstream(host, port, proxy_url=None, proxy_kind=None,
                     timeout=20, block_private=True):
    """Socket to host:port, direct or via the app proxy. Direct connections
    validate resolved IPs (SSRF guard) and dial the validated IP so DNS
    rebinding between check and connect cannot swap in a LAN address."""
    if proxy_kind == "socks5":
        return socks5_connect(proxy_url, host, port, timeout)
    if proxy_kind == "http":
        return http_proxy_connect(proxy_url, host, port, timeout)
    if block_private and not ALLOW_PRIVATE_UPSTREAM:
        infos = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
        if not infos:
            raise ConnectionError("DNS 解析不到 %s" % host)
        for family, _type, _proto, _name, sockaddr in infos:
            try:
                ip = ipaddress.ip_address(sockaddr[0])
            except ValueError:
                raise ConnectionError("上游地址异常，已拒绝连接")
            if getattr(ip, "ipv4_mapped", None) is not None:
                ip = ip.ipv4_mapped
            if not ip.is_global:
                raise ConnectionError("上游解析到非公网地址，已拒绝（防内网探测）")
        family, _type, _proto, _name, sockaddr = infos[0]
        sock = socket.socket(family, socket.SOCK_STREAM)
        sock.settimeout(timeout)
        sock.connect(sockaddr)
        return sock
    return socket.create_connection((host, port), timeout=timeout)


def open_upstream(url, timeout=20, block_private=True):
    """TLS-wrapped socket to url's host, honoring the app proxy/airport.
    A broken proxy config raises -- never silently fall back to direct,
    or quota/chat would leak the NAS IP the user meant to hide."""
    p = urllib.parse.urlsplit(url)
    host = p.hostname
    port = p.port or (443 if p.scheme in ("https", "wss") else 80)
    proxy_url, kind, _via = resolve_outbound(load_proxy_cfg())
    sock = connect_upstream(host, port, proxy_url, kind, timeout, block_private)
    if p.scheme in ("https", "wss"):
        sock = ssl.create_default_context().wrap_socket(sock, server_hostname=host)
    return sock, host, port


def outbound_request(url, method="GET", headers=None, body=None, timeout=20,
                     max_bytes=2 * 1024 * 1024, block_private=True):
    """One HTTP request through the app proxy. Returns (status, [(k,v)], bytes).
    Does not follow redirects (callers decide, so cookies stay per-account)."""
    p = urllib.parse.urlsplit(url)
    sock, host, _port = open_upstream(url, timeout, block_private)
    try:
        path = p.path or "/"
        if p.query:
            path += "?" + p.query
        hdrs = {"Host": p.netloc, "User-Agent": BROWSER_UA,
                "Accept-Encoding": "identity", "Connection": "close"}
        hdrs.update(headers or {})
        if body is not None:
            hdrs["Content-Length"] = str(len(body))
        lines = ["%s %s HTTP/1.1" % (method, path)] + \
                ["%s: %s" % kv for kv in hdrs.items()]
        sock.sendall(("\r\n".join(lines) + "\r\n\r\n").encode("utf-8", "replace"))
        if body:
            sock.sendall(body)
        resp = http.client.HTTPResponse(sock)
        resp.begin()
        data = resp.read(max_bytes + 1) if method != "HEAD" else b""
        return resp.status, resp.getheaders(), data[:max_bytes]
    finally:
        try:
            sock.close()
        except OSError:
            pass


# ---- quota probing (叠号-aligned method: server-side direct API requests
# with the account's stored cookies, through the app proxy -- never iframe
# scraping). Endpoint honesty: ChatGPT /backend-api/wham/usage and Claude
# /api/organizations/{id}/usage are the known web endpoints; Muse/Hark and
# others have no confirmed public quota endpoint, so candidate identity/
# usage paths are probed and "no_signal" is reported plainly instead of
# inventing a number. ----
_QUOTA_CANDIDATES = {
    "muse": ["/api/usage", "/api/account/usage", "/api/me"],
    "hark": ["/api/usage", "/api/account", "/api/me"],
    "chatgpt": ["/backend-api/wham/usage", "/backend-api/me",
                "/backend-api/accounts/check/v4-2023-04-27"],
    "claude": [],  # special org flow below
    "grok": ["/api/rate-limits", "/rest/rate-limits", "/api/me"],
    "gemini": ["/api/me"],
    "deepseek": ["/api/v0/users/current", "/api/me"],
    "kimi": ["/api/user", "/api/me"],
    "qwen": ["/api/me"],
    "doubao": ["/api/me"],
    "perplexity": ["/api/me", "/api/user"],
    "copilot": ["/api/me"],
    "custom": ["/api/usage", "/api/me"],
}
_WINDOW_LABELS = {"five_hour": "5 小时窗口", "seven_day": "7 天窗口",
                  "primary_window": "主窗口", "secondary_window": "次窗口",
                  "primary": "主窗口", "secondary": "次窗口"}


def _iso_or_epoch(v):
    if v in (None, ""):
        return None
    if isinstance(v, (int, float)):
        return datetime.fromtimestamp(
            v / 1000.0 if v > 1e12 else v, timezone.utc).isoformat(timespec="seconds")
    text = str(v).strip()
    if re.fullmatch(r"\d{10,13}", text):
        return _iso_or_epoch(int(text))
    return text[:64]


def extract_quota(obj):
    """Normalize assorted quota JSON shapes into windows/plan/identity."""
    windows, plan, identity = [], None, {}

    def add_window(label, used=None, remaining=None, limit=None, resets=None):
        if used is None and remaining is not None and limit:
            used = 100.0 * (1 - float(remaining) / float(limit))
        window = {"label": label or "额度",
                  "used_percent": round(float(used), 1) if used is not None else None,
                  "remaining_percent": (round(100 - float(used), 1)
                                        if used is not None else None),
                  "remaining": remaining, "limit": limit,
                  "resets_at": _iso_or_epoch(resets)}
        if window not in windows:
            windows.append(window)

    def walk(node, label=""):
        nonlocal plan
        if isinstance(node, dict):
            low = {str(k).lower(): v for k, v in node.items()}
            used = next((low[k] for k in ("utilization", "used_percent",
                                          "usage_percent", "percent_used")
                         if isinstance(low.get(k), (int, float))), None)
            resets = next((low[k] for k in ("resets_at", "reset_at", "resetsat",
                                            "reset_time", "next_reset")
                           if low.get(k) not in (None, "")), None)
            if used is not None:
                add_window(_WINDOW_LABELS.get(label, label or "额度"),
                           used=used, resets=resets)
            remaining = next((low[k] for k in ("remaining_messages",
                                               "messages_remaining",
                                               "remaining_count", "remaining")
                              if isinstance(low.get(k), (int, float))), None)
            limit = next((low[k] for k in ("limit", "total", "cap", "max")
                          if isinstance(low.get(k), (int, float))), None)
            if remaining is not None and used is None:
                add_window(_WINDOW_LABELS.get(label, label or "剩余额度"),
                           remaining=remaining, limit=limit, resets=resets)
            for key in ("plan", "plan_type", "subscription", "tier",
                        "account_plan", "plan_name"):
                if plan is None and isinstance(low.get(key), str) and low[key]:
                    plan = low[key][:64]
            for src, dst in (("name", "name"), ("display_name", "name"),
                             ("email", "email"), ("username", "name")):
                if dst not in identity and isinstance(low.get(src), str) \
                        and low[src].strip():
                    identity[dst] = low[src].strip()[:128]
            for k, v in node.items():
                walk(v, str(k))
        elif isinstance(node, list):
            for item in node[:20]:
                walk(item, label)

    walk(obj)
    return windows, plan, identity


def _quota_summary(status, windows, plan):
    if windows:
        parts = []
        for w in windows[:3]:
            if w["remaining_percent"] is not None:
                parts.append("%s 剩 %s%%" % (w["label"], w["remaining_percent"]))
            elif w["remaining"] is not None:
                parts.append("%s 剩 %s" % (w["label"], w["remaining"]))
        return " · ".join(parts) + ((" · " + plan) if plan else "")
    return {"no_cookies": "未导入 Cookie，无法查额度",
            "unauthorized": "登录已失效，请修复登录（重新导入 Cookie）",
            "blocked": "被上游风控/验证拦截（403），请换代理节点或重新导入 Cookie",
            "no_signal": "已请求但额度接口无信号（该平台额度接口未确认）",
            "error": "额度请求失败"}.get(status, "额度未知")


def probe_quota(account_id):
    """Probe one account, cache the result on it, return the quota dict."""
    with _accounts_lock:
        accounts = load_accounts()
        account = find_account(accounts, account_id)
        if account is None:
            return None
        base = account_base_url(account)
        result = {"status": "no_signal", "checked_at": _now_iso(),
                  "windows": [], "plan": None, "identity": {},
                  "source": None, "http_status": None, "message": ""}
        if not account.get("cookies"):
            result["status"] = "no_cookies"
            result["summary"] = _quota_summary("no_cookies", [], None)
            account["quota"] = result
            save_accounts(accounts)
            return result

        def get(url):
            """GET with this account's cookies; follow <=3 redirects,
            merging any refreshed Set-Cookie back into the jar."""
            for _hop in range(4):
                p = urllib.parse.urlsplit(url)
                if not host_allowed_for_account(account, p.hostname):
                    raise ValueError("额度接口跳转到未允许的域名，已停止")
                cookie = cookie_header_for(account.get("cookies") or [],
                                           p.hostname, p.path or "/",
                                           p.scheme == "https")
                headers = {"Accept": "application/json",
                           "Referer": base}
                if cookie:
                    headers["Cookie"] = cookie
                status, hdrs, body = outbound_request(url, headers=headers, timeout=12)
                merge_set_cookies(account.setdefault("cookies", []),
                                  [v for k, v in hdrs
                                   if k.lower() == "set-cookie"],
                                  p.hostname, p.path or "/")
                location = next((v for k, v in hdrs
                                 if k.lower() == "location"), None)
                if status in (301, 302, 303, 307, 308) and location:
                    url = urllib.parse.urljoin(url, location)
                    continue
                return status, body, p.path
            return 0, b"", urllib.parse.urlsplit(url).path

        saw_auth_wall, saw_block, last_error = False, False, ""
        urls = [urllib.parse.urljoin(base, path)
                for path in _QUOTA_CANDIDATES.get(account.get("platform"), ["/api/me"])]
        try:
            if account.get("platform") == "claude":
                status, body, _path = get(urllib.parse.urljoin(base, "/api/organizations"))
                result["http_status"] = status
                orgs = json.loads(body) if status == 200 else []
                org_id = None
                if isinstance(orgs, list) and orgs:
                    org_id = orgs[0].get("uuid") or orgs[0].get("id")
                    _w, _p, ident = extract_quota(orgs[0])
                    result["identity"].update(ident)
                if org_id:
                    urls = [urllib.parse.urljoin(
                        base, "/api/organizations/%s/usage" % org_id)]
                elif status in (401, 403):
                    saw_auth_wall = status == 401
                    saw_block = status == 403
            for url in urls:
                status, body, path = get(url)
                result["http_status"] = status
                if status in (401,):
                    saw_auth_wall = True
                    continue
                if status == 403:
                    saw_block = True
                    continue
                if status != 200:
                    continue
                try:
                    obj = json.loads(body)
                except ValueError:
                    continue
                windows, plan, identity = extract_quota(obj)
                if plan and not result["plan"]:
                    result["plan"] = plan
                for k, v in identity.items():
                    result["identity"].setdefault(k, v)
                if windows:
                    result.update(status="ok", windows=windows, source=path)
                    break
                if identity or plan:
                    result["source"] = path  # logged in, quota just unconfirmed
        except Exception as e:  # sanitized messages only; never cookies
            last_error = str(e)[:200]
        if result["status"] != "ok":
            if saw_auth_wall and not result["identity"]:
                result["status"] = "unauthorized"
            elif saw_block and not result["identity"]:
                result["status"] = "blocked"
            elif last_error and not result["identity"]:
                result["status"] = "error"
                result["message"] = last_error
            else:
                result["status"] = "no_signal"
        result["summary"] = _quota_summary(result["status"], result["windows"],
                                           result["plan"])
        # First identity fetch names the account (like phone/desktop);
        # a user-chosen name is never overwritten.
        ident_name = result["identity"].get("name") or result["identity"].get("email")
        if ident_name and not account.get("name_custom"):
            account["name"] = ident_name
        account["quota"] = result
        save_accounts(accounts)
        log("quota probe platform=%s status=%s" %
            (account.get("platform"), result["status"]))
        return result


# ---- settings / alerts / health / diagnose ----
_DEFAULT_SETTINGS = {"quota_alert_remaining_percent": 20,
                     "quota_stale_hours": 24}


def load_settings():
    try:
        with open(SETTINGS_PATH, "r", encoding="utf-8") as f:
            obj = json.load(f)
        if isinstance(obj, dict):
            merged = dict(_DEFAULT_SETTINGS)
            merged.update({k: obj[k] for k in _DEFAULT_SETTINGS if k in obj})
            return merged
    except (OSError, ValueError):
        pass
    return dict(_DEFAULT_SETTINGS)


def save_settings(settings):
    with _settings_lock:
        atomic_write(SETTINGS_PATH, json.dumps(settings).encode(), 0o600)


def compute_alerts(accounts, settings=None):
    """Quota/login alerts from cached probe results (no network here)."""
    settings = settings or load_settings()
    threshold = settings.get("quota_alert_remaining_percent", 20)
    stale_before = time.time() - float(settings.get("quota_stale_hours", 24)) * 3600
    alerts = []
    for a in accounts:
        pub = public_account(a)
        quota = a.get("quota") or {}

        def add(level, kind, message, action):
            alerts.append({"account_id": a["id"], "account_name": pub["name"],
                           "platform": a.get("platform"),
                           "platform_label": pub["platform_label"],
                           "level": level, "type": kind,
                           "message": message, "action": action})

        if not pub["has_cookies"]:
            add("warn", "no_cookies", "未导入 Cookie，聊天与额度都不可用", "import_cookie")
            continue
        if pub["expired_cookie_count"]:
            add("warn", "cookie_expired",
                "%d 个 Cookie 已过期" % pub["expired_cookie_count"], "repair")
        if quota.get("status") in ("unauthorized", "blocked"):
            add("error", "login", quota.get("summary") or "登录失效", "repair")
        for w in quota.get("windows") or []:
            rp = w.get("remaining_percent")
            if rp is not None and rp <= threshold:
                add("error" if rp <= 5 else "warn", "quota_low",
                    "%s 仅剩 %s%%%s" % (w["label"], rp,
                                        ("，%s 重置" % w["resets_at"])
                                        if w.get("resets_at") else ""),
                    "quota")
            elif w.get("remaining") is not None and \
                    isinstance(w["remaining"], (int, float)) and w["remaining"] <= 2:
                add("warn", "quota_low",
                    "%s 仅剩 %s" % (w["label"], w["remaining"]), "quota")
        checked = quota.get("checked_at")
        checked_ts = None
        if checked:
            try:
                checked_ts = datetime.fromisoformat(checked).timestamp()
            except ValueError:
                checked_ts = None
        if checked_ts is None or checked_ts < stale_before:
            add("info", "quota_stale", "额度数据已过期或从未刷新", "quota")
    order = {"error": 0, "warn": 1, "info": 2}
    return sorted(alerts, key=lambda x: order.get(x["level"], 3))


def health_report(run_outbound=False):
    """Four-end sync hub + NAS client health. Outbound check is opt-in
    (it uses the app proxy and can take seconds)."""
    checks = []

    def add(cid, label, status, detail, action=""):
        checks.append({"id": cid, "label": label, "status": status,
                       "detail": detail, "action": action})

    add("service", "NAS 服务", "ok",
        "AI Pro %s 运行中，已运行 %d 秒" % (VERSION, int(time.time() - STARTED)))
    add("token", "访问令牌", "ok" if current_token() else "warn",
        "已设置" if current_token() else
        "未设置：局域网内可访问，请尽快在「我 → 访问令牌」设置", "settings")
    meta = blob_meta()
    if meta["exists"]:
        age_h = None
        try:
            age_h = (datetime.now(timezone.utc) -
                     datetime.fromisoformat(meta["updated"])).total_seconds() / 3600
        except (ValueError, TypeError):
            pass
        add("sync", "四端同步文件（加密）",
            "warn" if age_h is not None and age_h > 72 else "ok",
            "%d 字节，最后更新 %s（NAS 看不到明文，也分不清是哪一端上传的）"
            % (meta["size"], meta["updated"]), "sync")
    else:
        add("sync", "四端同步文件（加密）", "warn",
            "尚不存在：任一端（安卓/Windows/macOS）首次同步后会出现", "sync")
    try:
        accounts = load_accounts()
        with_cookies = sum(1 for a in accounts if a.get("cookies"))
        add("accounts", "NAS 网页端账号", "ok" if accounts else "warn",
            "共 %d 个账号，%d 个已导入 Cookie" % (len(accounts), with_cookies),
            "accounts")
        alerts = compute_alerts(accounts)
        bad = [x for x in alerts if x["level"] in ("error", "warn")]
        add("alerts", "额度/登录提醒", "error" if any(
            x["level"] == "error" for x in bad) else ("warn" if bad else "ok"),
            "%d 条需处理提醒" % len(bad) if bad else "暂无额度或登录提醒",
            "alerts")
    except ValueError as e:
        add("accounts", "NAS 网页端账号", "error", str(e), "accounts")
    proxy = public_proxy_status()
    last = proxy.get("last_check") or {}
    if run_outbound:
        result = run_connectivity_check("https://www.google.com/generate_204")
        add("proxy", "本应用代理/机场", "ok" if result.get("ok") else "error",
            "%s · %s ms%s" % (result.get("via"), result.get("latency_ms"),
                               (" · " + result["error"]) if result.get("error") else ""),
            "settings")
    else:
        add("proxy", "本应用代理/机场",
            "ok" if proxy["mode"] == "none" or last.get("ok") else "warn",
            "模式 %s%s（点「深度检测」会真实出站测一次）"
            % (proxy["mode"],
               ("，上次检测 %s" % ("通" if last.get("ok") else "不通"))
               if last.get("at") else "，尚未检测"), "settings")
    try:
        usage = shutil.disk_usage(DATA_DIR if os.path.isdir(DATA_DIR) else ".")
        free_gb = usage.free / 1e9
        writable = os.access(DATA_DIR, os.W_OK) if os.path.isdir(DATA_DIR) else False
        add("storage", "数据目录", "ok" if writable and free_gb > 0.2 else "warn",
            "可用 %.1f GB，%s" % (free_gb, "可写" if writable else "不可写"),
            "settings")
    except OSError as e:
        add("storage", "数据目录", "error", "无法读取：%s" % type(e).__name__)
    overall = ("error" if any(c["status"] == "error" for c in checks) else
               "warn" if any(c["status"] == "warn" for c in checks) else "ok")
    return {"overall": overall, "checked_at": _now_iso(), "checks": checks}


def ensure_chat_listener(account_id):
    """Start (once) a chat-only listener for one account; return its port
    or None when disabled/unbindable (caller falls back to same-origin)."""
    if not CHAT_PORT_BASE:
        return None
    with _chat_listeners_lock:
        existing = _chat_listeners.get(account_id)
        if existing:
            return existing[0]
        start = CHAT_PORT_BASE + (int(account_id[:4], 16) % 80
                                  if re.fullmatch(r"[0-9a-f]{4,}", account_id)
                                  else 0)
        for offset in range(80):
            port = CHAT_PORT_BASE + (start - CHAT_PORT_BASE + offset) % 80
            try:
                srv = ThreadingHTTPServer((HOST, port), Handler)
            except OSError:
                continue
            srv.daemon_threads = True
            srv.ai_pro_chat_only = True
            srv.ai_pro_chat_account = account_id
            threading.Thread(target=srv.serve_forever, daemon=True).start()
            _chat_listeners[account_id] = (port, srv)
            log("chat origin for account %s on port %d" % (account_id, port))
            return port
        log("WARNING: no free chat-origin port for account %s; "
            "falling back to same-origin chat" % account_id)
        return None


def stop_chat_listeners():
    with _chat_listeners_lock:
        for _port, srv in _chat_listeners.values():
            threading.Thread(target=srv.shutdown, daemon=True).start()
        _chat_listeners.clear()


def diagnose_account(account_id, live=False):
    """Login-repair diagnosis: cookie jar shape + (optionally) live quota
    probe and platform reachability through the app proxy."""
    accounts = load_accounts()
    account = find_account(accounts, account_id)
    if account is None:
        return None
    pub = public_account(account)
    issues, steps = [], []
    if not pub["has_cookies"]:
        issues.append("还没有导入 Cookie")
        steps += ["在电脑浏览器登录该平台，用 Cookie 导出扩展导出 JSON",
                  "回到这里点「导入 Cookie」粘贴（只存 NAS，不回显）",
                  "或点「打开聊天」尝试在代理页里邮箱/密码登录（通行密钥/OAuth 弹窗大概率不行）"]
    if pub["expired_cookie_count"]:
        issues.append("%d 个 Cookie 已过期" % pub["expired_cookie_count"])
        steps.append("重新在浏览器登录后导出最新 Cookie 并替换导入")
    quota = account.get("quota") or {}
    if quota.get("status") == "unauthorized":
        issues.append("上次额度探测显示登录已失效（401）")
        steps.append("重新导入 Cookie；若仍失效，先在官网确认账号本身能登录")
    elif quota.get("status") == "blocked":
        issues.append("上次请求被上游风控拦截（403）")
        steps += ["在「我 → 本应用代理」换一个机场节点后重试",
                  "或重新导入 Cookie 后再测"]
    elif quota.get("status") == "no_signal" and pub["has_cookies"]:
        issues.append("能请求但额度接口无信号（平台未确认额度接口，或 Cookie 不完整）")
        steps.append("确认导出的是该平台全部 Cookie（含 HttpOnly），再刷新额度")
    live_result = None
    if live:
        live_result = {"quota": probe_quota(account_id)}
        accounts = load_accounts()
        account = find_account(accounts, account_id) or account
        try:
            status, _hdrs, _body = outbound_request(
                account_base_url(account), method="GET", max_bytes=65536)
            live_result["platform_http_status"] = status
            live_result["platform_reachable"] = status < 500
        except Exception as e:
            live_result["platform_reachable"] = False
            live_result["platform_error"] = str(e)[:200]
            issues.append("经本应用代理连不上平台：%s" % str(e)[:120])
            steps.append("检查「我 → 本应用代理/机场」设置与节点连通性")
    return {"account": public_account(account), "issues": issues,
            "steps": steps, "live": live_result,
            "healthy": not issues}

# ------------------------------------------------------------------ http ----
_LAN_NETS = [ipaddress.ip_network(n) for n in (
    "127.0.0.0/8", "10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16",
    "169.254.0.0/16", "100.64.0.0/10",  # CGNAT incl. Tailscale tailnets
    "::1/128", "fc00::/7", "fe80::/10")]


def _ip_is_lan(text):
    try:
        ip = ipaddress.ip_address((text or "").strip())
    except ValueError:
        return False
    if getattr(ip, "ipv4_mapped", None) is not None:
        ip = ip.ipv4_mapped
    return any(ip.version == net.version and ip in net for net in _LAN_NETS)


_SESSION_SECRET = secrets.token_hex(32)


def _chat_bootstrap_js(account):
    """Injected into proxied HTML: pull root-relative / allowed-host
    requests back through /chat/<id>/ and namespace browser storage per
    account (all accounts share the NAS origin, so without this their
    localStorage/IndexedDB would mix). Best-effort by design -- see README
    limits (passkeys, OAuth popups, service workers cannot be proxied)."""
    prefix = "/chat/%s" % account["id"]
    suffixes = json.dumps(account_allowed_suffixes(account))
    return (
        "(function(){try{var P=" + json.dumps(prefix) + ",SUF=" + suffixes + ";"
        "function allowed(h){h=(h||'').toLowerCase();return SUF.some(function(s){"
        "return h===s||h.endsWith('.'+s);});}"
        "function map(u){try{var x=new URL(u,location.href);"
        "if(x.origin===location.origin){"
        "if(x.pathname.indexOf(P+'/')===0||x.pathname===P)return u;"
        "return P+x.pathname+x.search+x.hash;}"
        "if((x.protocol==='http:'||x.protocol==='https:')&&allowed(x.hostname))"
        "return P+'/__host/'+x.hostname+x.pathname+x.search+x.hash;"
        "if((x.protocol==='ws:'||x.protocol==='wss:')&&allowed(x.hostname))"
        "return (location.protocol==='https:'?'wss://':'ws://')+location.host"
        "+P+'/__host/'+x.hostname+x.pathname+x.search;"
        "}catch(e){}return u;}"
        "var of=window.fetch;if(of)window.fetch=function(i,o){"
        "try{if(typeof i==='string'||i instanceof URL)i=map(String(i));"
        "else if(i&&i.url)i=new Request(map(i.url),i);}catch(e){}"
        "return of.call(this,i,o);};"
        "var xo=XMLHttpRequest.prototype.open;"
        "XMLHttpRequest.prototype.open=function(m,u){"
        "arguments[1]=map(u);return xo.apply(this,arguments);};"
        "var OW=window.WebSocket;if(OW)window.WebSocket=function(u,p){"
        "return p?new OW(map(u),p):new OW(map(u));};"
        "var OE=window.EventSource;if(OE)window.EventSource=function(u,o){"
        "return new OE(map(u),o);};"
        "if(navigator.sendBeacon){var ob=navigator.sendBeacon.bind(navigator);"
        "navigator.sendBeacon=function(u,d){return ob(map(u),d);};}"
        "['pushState','replaceState'].forEach(function(k){var f=history[k];"
        "history[k]=function(s,t,u){if(u!=null){try{var x=new URL(u,location.href);"
        "u=(x.origin===location.origin&&x.pathname.indexOf(P+'/')!==0)"
        "?P+x.pathname+x.search+x.hash:map(u);}catch(e){}}"
        "return f.call(history,s,t,u);};});"
        "var ow=window.open;window.open=function(u){"
        "if(u)arguments[0]=map(u);return ow.apply(window,arguments);};"
        "document.addEventListener('click',function(e){"
        "var a=e.target&&e.target.closest?e.target.closest('a[href]'):null;"
        "if(!a||a.hasAttribute('download'))return;"
        "var m=map(a.href);if(m!==a.href&&a.target!=='_blank'){"
        "e.preventDefault();location.href=m;}"
        "else if(m!==a.href&&a.target==='_blank'){a.href=m;}},true);"
        "var NS='ai-pro:'+P+':';"
        "try{var SP=Storage.prototype,og=SP.getItem,os=SP.setItem,"
        "or=SP.removeItem,oc=SP.clear,ok=SP.key;"
        "SP.getItem=function(k){return og.call(this,NS+k);};"
        "SP.setItem=function(k,v){return os.call(this,NS+k,v);};"
        "SP.removeItem=function(k){return or.call(this,NS+k);};"
        "SP.clear=function(){var ks=[];for(var i=0;i<this.length;i++){"
        "var k=ok.call(this,i);if(k&&k.indexOf(NS)===0)ks.push(k);}"
        "ks.forEach(function(k){or.call(this,k);},this);};"
        "}catch(e){}"
        "try{if(window.indexedDB){var io=indexedDB.open.bind(indexedDB),"
        "id=indexedDB.deleteDatabase.bind(indexedDB);"
        "indexedDB.open=function(n,v){return v===undefined?io(NS+n):io(NS+n,v);};"
        "indexedDB.deleteDatabase=function(n){return id(NS+n);};}}catch(e){}"
        "try{var desc=Object.getOwnPropertyDescriptor(Document.prototype,'cookie');"
        "if(desc&&desc.get&&desc.set)Object.defineProperty(document,'cookie',{"
        "get:function(){return desc.get.call(document).split('; ')"
        ".filter(function(c){return c.indexOf(NS)===0;})"
        ".map(function(c){return c.slice(NS.length);}).join('; ');},"
        "set:function(v){var p=String(v).split(';');"
        "p[0]=NS+p[0].trim();desc.set.call(document,p.join(';'));},"
        "configurable:true});}catch(e){}"
        "try{if(navigator.serviceWorker)navigator.serviceWorker.register="
        "function(){return Promise.reject(new Error('service worker disabled in AI Pro proxy'));};"
        "}catch(e){}"
        "}catch(e){}})();"
    )



class Handler(BaseHTTPRequestHandler):
    server_version = "AIProSync/" + VERSION
    protocol_version = "HTTP/1.1"
    timeout = 60  # per-recv socket timeout: no forever-hung handler threads

    def handle_one_request(self):
        self._response_started = False
        try:
            super().handle_one_request()
        except (BrokenPipeError, ConnectionResetError, TimeoutError):
            self.close_connection = True
        except Exception as e:  # disk full, vanished blob, malformed input...
            self.close_connection = True
            log("request failed: %s: %s" % (type(e).__name__, str(e)[:200]))
            if not getattr(self, "_response_started", False):
                try:
                    self.send_json(500, {"error": "服务器内部错误，请查看应用日志后重试"})
                except Exception:
                    pass

    def handle_error(self, request, client_address):  # one line, no traceback
        log("connection error from %s" % (client_address[0],))

    def send_response(self, code, message=None):
        self._response_started = True
        super().send_response(code, message)

    def log_message(self, fmt, *args):  # path only, no query (may hold token)
        log("%s %s" % (self.command, urllib.parse.urlsplit(self.path).path))

    # helpers
    def chat_only_guard(self, path):
        """On a per-account chat origin, only that account's /chat paths
        (and /health for reachability probes) exist -- no /api, /sync,
        /proxy or root page for platform JS to abuse."""
        if not getattr(self.server, "ai_pro_chat_only", False):
            return False
        account_id = getattr(self.server, "ai_pro_chat_account", "")
        if path == "/health" or path == "/chat/" + account_id or \
                path.startswith("/chat/" + account_id + "/"):
            return False
        self.close_connection = True
        self.send_json(404, {"error": "not found"})
        return True

    def send_json(self, code, obj, extra=None):
        body = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        # No CORS grant: native clients and the same-origin status page do
        # not need it, and "*" would let any website read responses.
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def read_body(self, limit):
        """Read a request body (Content-Length or chunked).

        Returns bytes, or None when over `limit` / malformed (caller
        answers 413/400 and the connection is closed, since unread body
        bytes would corrupt keep-alive parsing of the next request).
        """
        if "chunked" in (self.headers.get("Transfer-Encoding") or "").lower():
            body = b""
            while True:
                size_line = self.rfile.readline(8192).strip().split(b";")[0]
                try:
                    size = int(size_line, 16)
                except ValueError:
                    self.close_connection = True
                    return None
                if size == 0:
                    while self.rfile.readline(8192) not in (b"\r\n", b"\n", b""):
                        pass  # trailers
                    return body
                if len(body) + size > limit:
                    self.close_connection = True
                    return None
                chunk = self.rfile.read(size)
                if len(chunk) != size or self.rfile.read(2) != b"\r\n":
                    self.close_connection = True
                    return None
                body += chunk
        raw = self.headers.get("Content-Length")
        if raw is None:
            return b""
        try:
            length = int(raw)
        except ValueError:
            self.close_connection = True
            return None
        if length < 0 or length > limit:
            self.close_connection = True
            return None
        body = self.rfile.read(length) if length else b""
        if len(body) != length:
            self.close_connection = True
            return None
        return body

    def cross_site(self):
        """True for browser requests from another origin.

        Native clients (desktop/Android) send no Origin/Sec-Fetch-Site and
        are unaffected; the status page is same-origin. This stops a
        malicious website in a LAN browser from driving state-changing
        requests (blob overwrite, proxy/core_path changes) while no token
        is set yet, or with a token it somehow learned via CSRF form.
        """
        if (self.headers.get("Sec-Fetch-Site") or "").lower() == "cross-site":
            return True
        origin = self.headers.get("Origin")
        return bool(origin) and \
            urllib.parse.urlsplit(origin).netloc != (self.headers.get("Host") or "")

    def reject_cross_site(self):
        if not self.cross_site():
            return False
        self.close_connection = True  # body (if any) stays unread
        self.send_json(403, {"error": "跨站请求已拒绝；请从本服务状态页或 AI Pro 客户端操作"})
        return True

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
        # bytes compare: a non-ASCII header value must 401, not raise
        return hmac.compare_digest(supplied.encode(), token.encode())

    def client_is_lan(self):
        if not _ip_is_lan(self.client_address[0]):
            return False
        # Behind a loopback/LAN reverse proxy the peer is the proxy, so a
        # forwarded public client must not inherit its LAN trust. A direct
        # internet client cannot use this to gain trust: its own peer
        # address already failed the check above.
        forwarded = self.headers.get("X-Forwarded-For")
        if forwarded:
            return _ip_is_lan(forwarded.split(",")[0])
        return True

    def require_auth(self, allow_query=False, config_change=False):
        if not current_token():
            if config_change and not self.client_is_lan():
                self.close_connection = True
                self.send_json(403, {"error": "未设置访问令牌时，仅局域网可修改代理设置；"
                                              "请先在 fnOS 应用设置中设置令牌"})
                return False
            return True
        if self.authed(allow_query):
            return True
        self.close_connection = True  # request body (if any) stays unread
        self.send_json(401, {"error": "访问令牌不正确（或还没填）。怎么办：打开本服务状态页核对令牌，"
                                      "在 AI Pro 同步设置里粘贴同一串令牌，三端填同一个；"
                                      "忘了令牌就在飞牛「应用设置 → AI Pro 同步」重置。"})
        return False

    # routes
    def do_OPTIONS(self):
        # Deliberately no Access-Control-Allow-Origin: see send_json.
        self.send_response(204)
        self.send_header("Allow", "GET, PUT, POST, PATCH, DELETE, HEAD, OPTIONS")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):
        path = urllib.parse.urlsplit(self.path).path
        if self.chat_only_guard(path):
            return
        if path == "/health":
            # token_set (not the token) lets clients tell "no token yet"
            # apart from "wrong token" in plain language.
            return self.send_json(200, {"ok": True, "service": "ai-pro-sync",
                                        "version": VERSION,
                                        "token_set": bool(current_token())})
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
        if path.startswith("/api/"):
            if self.api_dispatch("GET", path):
                return
            return self.send_json(404, {"error": "not found"})
        m = re.fullmatch(r"/chat/([A-Za-z0-9_-]+)(?:/(.*))?", path, re.S)
        if m:
            if m.group(2) is None:
                self.send_response(302)
                self.send_header("Location", "/chat/%s/" % m.group(1))
                self.send_header("Content-Length", "0")
                self.end_headers()
                return
            return self.chat_proxy(m.group(1), m.group(2) or "")
        return self.send_json(404, {"error": "not found"})

    do_HEAD = do_GET

    def do_PUT(self):
        path = urllib.parse.urlsplit(self.path).path
        if self.chat_only_guard(path):
            return
        if path.startswith("/api/"):
            if self.api_dispatch("PUT", path):
                return
            self.close_connection = True
            return self.send_json(404, {"error": "not found"})
        m = re.fullmatch(r"/chat/([A-Za-z0-9_-]+)/(.*)", path, re.S)
        if m:
            return self.chat_proxy(m.group(1), m.group(2))
        if path == "/sync":
            return self.put_sync()
        self.close_connection = True
        return self.send_json(404, {"error": "not found"})

    def do_POST(self):
        path = urllib.parse.urlsplit(self.path).path
        if self.chat_only_guard(path):
            return
        if path == "/setup/token":
            return self.setup_token()
        if path.startswith("/api/"):
            if self.api_dispatch("POST", path):
                return
            self.close_connection = True
            return self.send_json(404, {"error": "not found"})
        m = re.fullmatch(r"/chat/([A-Za-z0-9_-]+)/(.*)", path, re.S)
        if m:
            return self.chat_proxy(m.group(1), m.group(2))
        if path not in ("/proxy/config", "/proxy/check", "/proxy/subscription/refresh"):
            self.close_connection = True
            return self.send_json(404, {"error": "not found"})
        if self.reject_cross_site():
            return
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
                        if data[key] is None and key in ("proxy_url", "subscription_url"):
                            cfg[key] = ""  # explicit clear (empty string = keep)
                            continue
                        val = str(data[key]).strip()
                        # Secrets are never echoed back to the form; empty = keep existing.
                        if key in ("proxy_url", "subscription_url") and not val and cfg.get(key):
                            continue
                        cfg[key] = val
                if cfg.get("mode") not in ("none", "socks5", "http", "subscription"):
                    return self.send_json(400, {"error": "mode must be none|socks5|http|subscription"})
                err = _validate_proxy_cfg(cfg)
                if err:
                    return self.send_json(400, {"error": err})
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

    def do_PATCH(self):
        path = urllib.parse.urlsplit(self.path).path
        if self.chat_only_guard(path):
            return
        if path.startswith("/api/") and self.api_dispatch("PATCH", path):
            return
        m = re.fullmatch(r"/chat/([A-Za-z0-9_-]+)/(.*)", path, re.S)
        if m:
            return self.chat_proxy(m.group(1), m.group(2))
        self.close_connection = True
        return self.send_json(404, {"error": "not found"})

    def do_DELETE(self):
        path = urllib.parse.urlsplit(self.path).path
        if self.chat_only_guard(path):
            return
        if path.startswith("/api/") and self.api_dispatch("DELETE", path):
            return
        m = re.fullmatch(r"/chat/([A-Za-z0-9_-]+)/(.*)", path, re.S)
        if m:
            return self.chat_proxy(m.group(1), m.group(2))
        self.close_connection = True
        return self.send_json(404, {"error": "not found"})

    def setup_token(self):
        """First-run only: persist a browser-generated token (0600).

        Accepted only while no token is set and only from the LAN, so an
        existing token can never be read back or overwritten from the web.
        The custom header + JSON content type + same-origin check keep other
        websites from POSTing here cross-origin (CSRF) while unset.
        """
        if not self.client_is_lan():
            self.close_connection = True
            return self.send_json(403, {"error": "首次设置令牌仅限局域网访问；"
                                                 "请在家里网络打开本服务根页面完成设置"})
        if self.headers.get("X-AI-Pro-Setup") != "1" or \
                "application/json" not in (self.headers.get("Content-Type") or ""):
            self.close_connection = True
            return self.send_json(403, {"error": "请从本服务根页面的首次设置区域保存令牌"})
        origin = self.headers.get("Origin")
        if origin and urllib.parse.urlsplit(origin).netloc != (self.headers.get("Host") or ""):
            self.close_connection = True
            return self.send_json(403, {"error": "跨站请求已拒绝；请从本服务根页面保存令牌"})
        if current_token():
            self.close_connection = True
            return self.send_json(409, {"error": "访问令牌已设置，不能通过网页查看或覆盖；"
                                                 "如需更换，请在 fnOS「系统设置 → 应用设置 → "
                                                 "AI Pro 同步」中重置，再同步更新三端"})
        if "AI_PRO_SYNC_TOKEN" in os.environ:
            self.close_connection = True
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
            try:
                atomic_write(TOKEN_FILE, token.encode(), 0o600)
            except OSError as e:
                log("setup token persist failed: %s" % type(e).__name__)
                return self.send_json(500, {"error": "令牌保存失败：NAS 上应用 etc 目录不可写，"
                                                     "请改在 fnOS 应用设置里设置令牌"})
        log("access token set via first-run setup page")
        # Deliberately do not echo the token back; the page already has it.
        return self.send_json(200, {"ok": True, "token_set": True})

    def get_sync(self):
        if not self.require_auth():
            return
        try:
            with open(BLOB_PATH, "rb") as f:  # one inode: bytes+mtime agree
                updated = datetime.fromtimestamp(
                    os.fstat(f.fileno()).st_mtime, timezone.utc
                ).isoformat(timespec="seconds")
                body = f.read()
        except OSError:
            return self.send_json(404, {"error": "no sync blob yet"})
        # ETag is over the exact bytes being sent, even if a PUT replaced
        # the file a moment ago (a mismatched etag would cause a spurious
        # 412 on the client's next upload).
        etag = '"' + hashlib.sha256(body).hexdigest() + '"'
        if _etag_matches(self.headers.get("If-None-Match"), etag, strong=False):
            self.send_response(304)
            self.send_header("ETag", etag)
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("ETag", etag)
        self.send_header("X-AI-Pro-Updated", updated)
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def put_sync(self):
        if self.reject_cross_site():
            return
        if not self.require_auth():
            return
        body = self.read_body(MAX_BLOB)
        if body is None:
            return self.send_json(413, {"error": "blob too large (max 10 MiB) "
                                                  "or malformed Content-Length"})
        if not body:
            return self.send_json(400, {"error": "empty body"})
        try:
            env = json.loads(body)
        except ValueError:
            return self.send_json(400, {"error": "body must be the encrypted envelope JSON"})
        if not _valid_envelope(env):
            return self.send_json(400, {"error": "invalid envelope: expect "
                                                  "{format:'mh-encrypted-backup',version,kdf,"
                                                  "salt:b64,iv:b64,data:b64}"})
        with LOCK:
            meta = blob_meta()
            if_match = self.headers.get("If-Match")
            # Deliberate deviation: a specific If-Match with no blob yet
            # still creates it (a wiped NAS must accept the re-upload a
            # client holding a stale etag makes; 412 would loop it).
            # If-Match: * with no blob is a precondition failure.
            if if_match and ((meta["exists"] and
                              not _etag_matches(if_match, meta["etag"], strong=True))
                             or (not meta["exists"] and if_match.strip() == "*")):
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

    # ---- web client session (cookie auth for iframe chat proxy) ----
    def make_session(self):
        mode = "tok" if current_token() else "lan"
        payload = "%d.%s" % (int(time.time()) + SESSION_TTL, mode)
        key = (current_token() or _SESSION_SECRET).encode()
        sig = hmac.new(key, payload.encode(), hashlib.sha256).hexdigest()
        return payload + "." + sig

    def valid_session(self):
        raw = ""
        for part in (self.headers.get("Cookie") or "").split(";"):
            name, _, value = part.strip().partition("=")
            if name == SESSION_COOKIE:
                raw = value.strip()
        parts = raw.split(".")
        if len(parts) != 3:
            return False
        exp, mode, sig = parts
        if mode != ("tok" if current_token() else "lan"):
            return False
        try:
            if int(exp) < time.time():
                return False
        except ValueError:
            return False
        if mode == "lan" and not self.client_is_lan():
            return False
        key = (current_token() or _SESSION_SECRET).encode()
        want = hmac.new(key, ("%s.%s" % (exp, mode)).encode(),
                        hashlib.sha256).hexdigest()
        return hmac.compare_digest(sig, want)

    def require_app_auth(self):
        """Accounts/chat/settings APIs: bearer token or session cookie.
        With no token set yet, LAN only (cookies on the NAS are credentials,
        stricter than the encrypted-blob sync endpoints)."""
        if not current_token():
            if self.client_is_lan():
                return True
            self.close_connection = True
            self.send_json(403, {"error": "未设置访问令牌时，账号功能仅限局域网；"
                                          "请先设置令牌"})
            return False
        if self.authed() or self.valid_session():
            return True
        self.close_connection = True
        self.send_json(401, {"error": "需要访问令牌：请在页面输入与三端相同的令牌"})
        return False

    def read_json(self, limit=1024 * 1024):
        raw = self.read_body(limit)
        if raw is None:
            self.send_json(413, {"error": "请求体过大"})
            return None
        if not raw:
            return {}
        try:
            data = json.loads(raw)
        except ValueError:
            self.send_json(400, {"error": "请求需为 JSON"})
            return None
        if not isinstance(data, dict):
            self.send_json(400, {"error": "请求需为 JSON 对象"})
            return None
        return data

    # ---- /api/* dispatch ----
    def api_dispatch(self, method, path):
        if path == "/api/session":
            if method == "POST":
                if self.reject_cross_site():
                    return True
                data = self.read_json(4096)
                if data is None:
                    return True
                if current_token():
                    supplied = str(data.get("token") or "").strip()
                    auth = self.headers.get("Authorization") or ""
                    if not supplied and auth.lower().startswith("bearer "):
                        supplied = auth[7:].strip()
                    if not hmac.compare_digest(supplied.encode(),
                                               current_token().encode()):
                        return self.send_json(401, {"error": "访问令牌不正确"}) or True
                elif not self.client_is_lan():
                    return self.send_json(403, {"error": "未设置令牌时仅限局域网"}) or True
                cookie = ("%s=%s; Path=/; HttpOnly; SameSite=Lax; Max-Age=%d"
                          % (SESSION_COOKIE, self.make_session(), SESSION_TTL))
                return self.send_json(200, {"ok": True, "token_set": bool(current_token())},
                                      {"Set-Cookie": cookie}) or True
            if method == "DELETE":
                if self.reject_cross_site():
                    return True
                return self.send_json(200, {"ok": True},
                                      {"Set-Cookie": SESSION_COOKIE +
                                       "=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0"}) or True
            return False
        if not path.startswith("/api/"):
            return False
        if method not in ("GET", "HEAD") and self.reject_cross_site():
            return True
        if not self.require_app_auth():
            return True
        try:
            return self._api_inner(method, path)
        except ValueError as e:
            return self.send_json(500, {"error": str(e)[:300]}) or True

    def _api_inner(self, method, path):
        if path == "/api/overview" and method == "GET":
            accounts = load_accounts()
            meta = blob_meta()
            return self.send_json(200, {
                "version": VERSION, "uptime": int(time.time() - STARTED),
                "chat_port_base": CHAT_PORT_BASE,
                "token_set": bool(current_token()),
                "sync": meta, "proxy": public_proxy_status(),
                "accounts": [public_account(a) for a in accounts],
                "alerts": compute_alerts(accounts),
                "settings": load_settings(),
                "health": health_report(False),
                "ends": [
                    {"id": "android", "label": "Android 手机"},
                    {"id": "windows", "label": "Windows 桌面"},
                    {"id": "macos", "label": "macOS 桌面"},
                    {"id": "nas", "label": "NAS 网页端（本页，第四端）"}],
            }) or True
        if path == "/api/platforms" and method == "GET":
            return self.send_json(200, {"platforms": [
                {"id": pid, "label": info["label"], "url": info["url"],
                 "color": info["color"]} for pid, info in PLATFORMS.items()]}) or True
        if path == "/api/alerts" and method == "GET":
            return self.send_json(200, {"alerts": compute_alerts(load_accounts())}) or True
        if path == "/api/health-check" and method in ("GET", "POST"):
            deep = False
            if method == "POST":
                data = self.read_json(4096)
                if data is None:
                    return True
                deep = bool(data.get("deep"))
            return self.send_json(200, health_report(deep)) or True
        if path == "/api/settings":
            if method == "GET":
                return self.send_json(200, load_settings()) or True
            if method == "PUT":
                data = self.read_json(4096)
                if data is None:
                    return True
                settings = load_settings()
                try:
                    if "quota_alert_remaining_percent" in data:
                        v = float(data["quota_alert_remaining_percent"])
                        if not 0 <= v <= 90:
                            raise ValueError
                        settings["quota_alert_remaining_percent"] = v
                    if "quota_stale_hours" in data:
                        v = float(data["quota_stale_hours"])
                        if not 1 <= v <= 720:
                            raise ValueError
                        settings["quota_stale_hours"] = v
                except (TypeError, ValueError):
                    return self.send_json(400, {"error": "设置数值超出范围"}) or True
                save_settings(settings)
                return self.send_json(200, settings) or True
            return False
        if path == "/api/accounts/export" and method == "GET":
            # Metadata only: cookie values are credentials and are NOT exported.
            payload = {"format": "ai-pro-nas-accounts", "version": 1,
                       "exported_at": _now_iso(),
                       "accounts": [{"platform": a.get("platform"),
                                     "name": a.get("name"), "note": a.get("note"),
                                     "custom_url": a.get("custom_url") or ""}
                                    for a in load_accounts()]}
            body = json.dumps(payload, ensure_ascii=False, indent=2).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Disposition",
                             'attachment; filename="ai-pro-nas-accounts.json"')
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            if self.command != "HEAD":
                self.wfile.write(body)
            return True
        if path == "/api/accounts/import" and method == "POST":
            data = self.read_json(2 * 1024 * 1024)
            if data is None:
                return True
            items = data.get("accounts")
            if not isinstance(items, list) or len(items) > 100:
                return self.send_json(400, {"error": "导入格式不对：需要 {accounts:[…]}"}) or True
            created, skipped = 0, 0
            with _accounts_lock:
                accounts = load_accounts()
                for item in items:
                    item = dict(item) if isinstance(item, dict) else {}
                    item.pop("cookies", None)  # metadata import only
                    account, err = self._build_account(item)
                    if err:
                        skipped += 1
                        continue
                    accounts.append(account)
                    created += 1
                save_accounts(accounts)
            return self.send_json(200, {"ok": True, "created": created,
                                        "skipped": skipped}) or True
        if path == "/api/quota/refresh-all" and method == "POST":
            if self.read_json(4096) is None:
                return True
            results = {}
            for a in load_accounts():
                if a.get("cookies"):
                    results[a["id"]] = probe_quota(a["id"])
            accounts = load_accounts()
            return self.send_json(200, {
                "results": results,
                "accounts": [public_account(a) for a in accounts],
                "alerts": compute_alerts(accounts)}) or True
        if path == "/api/accounts":
            if method == "GET":
                return self.send_json(200, {"accounts": [
                    public_account(a) for a in load_accounts()]}) or True
            if method == "POST":
                data = self.read_json(MAX_COOKIE_IMPORT + 65536)
                if data is None:
                    return True
                account, err = self._build_account(data)
                if err:
                    return self.send_json(400, {"error": err}) or True
                with _accounts_lock:
                    accounts = load_accounts()
                    accounts.append(account)
                    save_accounts(accounts)
                log("account added platform=%s cookies=%d" %
                    (account["platform"], len(account["cookies"])))
                return self.send_json(201, {"account": public_account(account)}) or True
            return False
        m = re.fullmatch(r"/api/accounts/([A-Za-z0-9_-]+)(?:/(cookies|quota|diagnose|repair|chat-session))?",
                         path)
        if not m:
            return False
        account_id, action = m.group(1), m.group(2)
        if action is None and method == "PATCH":
            data = self.read_json(65536)
            if data is None:
                return True
            with _accounts_lock:
                accounts = load_accounts()
                account = find_account(accounts, account_id)
                if account is None:
                    return self.send_json(404, {"error": "账号不存在"}) or True
                if "name" in data:
                    name = str(data["name"]).strip()[:64]
                    if not name:
                        return self.send_json(400, {"error": "名称不能为空"}) or True
                    account["name"], account["name_custom"] = name, True
                if "note" in data:
                    account["note"] = str(data["note"])[:200]
                if "custom_url" in data:
                    url, err = validate_custom_url(data["custom_url"],
                                                   account["platform"])
                    if err:
                        return self.send_json(400, {"error": err}) or True
                    if url and account["platform"] != "custom" and not \
                            _host_allowed(urllib.parse.urlsplit(url).hostname,
                                          PLATFORMS[account["platform"]]["hosts"]):
                        return self.send_json(400, {"error": "该平台账号的网址域名不在允许列表"}) or True
                    account["custom_url"] = url
                save_accounts(accounts)
                return self.send_json(200, {"account": public_account(account)}) or True
        if action is None and method == "DELETE":
            with _accounts_lock:
                accounts = load_accounts()
                kept = [a for a in accounts if a["id"] != account_id]
                if len(kept) == len(accounts):
                    return self.send_json(404, {"error": "账号不存在"}) or True
                save_accounts(kept)
            log("account removed id=%s" % account_id)
            return self.send_json(200, {"ok": True}) or True
        if action == "cookies" and method == "POST":
            data = self.read_json(MAX_COOKIE_IMPORT + 65536)
            if data is None:
                return True
            with _accounts_lock:
                accounts = load_accounts()
                account = find_account(accounts, account_id)
                if account is None:
                    return self.send_json(404, {"error": "账号不存在"}) or True
                cookies, rejected = parse_cookie_import(
                    data.get("cookies", ""), account)
                if not cookies:
                    return self.send_json(400, {
                        "error": "没有解析到可用 Cookie（%d 条被拒：域名与平台不符或格式不对）。"
                                 "请粘贴 Cookie 头字符串或导出 JSON" % rejected}) or True
                if data.get("mode") == "merge":
                    merged = {(c["name"], c["domain"], c["path"]): c
                              for c in account.get("cookies") or []}
                    merged.update({(c["name"], c["domain"], c["path"]): c
                                   for c in cookies})
                    account["cookies"] = list(merged.values())
                else:
                    account["cookies"] = cookies
                account["quota"] = None  # stale after credential change
                save_accounts(accounts)
                return self.send_json(200, {
                    "account": public_account(account),
                    "imported": len(cookies), "rejected": rejected}) or True
        if action == "cookies" and method == "DELETE":
            with _accounts_lock:
                accounts = load_accounts()
                account = find_account(accounts, account_id)
                if account is None:
                    return self.send_json(404, {"error": "账号不存在"}) or True
                account["cookies"], account["quota"] = [], None
                save_accounts(accounts)
                return self.send_json(200, {"account": public_account(account)}) or True
        if action == "chat-session" and method == "POST":
            if self.read_json(4096) is None:
                return True
            if find_account(load_accounts(), account_id) is None:
                return self.send_json(404, {"error": "账号不存在"}) or True
            port = ensure_chat_listener(account_id)
            return self.send_json(200, {
                "chat_port": port, "isolated_origin": bool(port),
                "chat_path": "/chat/%s/" % account_id}) or True
        if action == "quota" and method == "POST":
            if self.read_json(4096) is None:
                return True
            quota = probe_quota(account_id)
            if quota is None:
                return self.send_json(404, {"error": "账号不存在"}) or True
            account = find_account(load_accounts(), account_id)
            return self.send_json(200, {"quota": quota,
                                        "account": public_account(account)}) or True
        if action == "diagnose" and method in ("GET", "POST"):
            live = False
            if method == "POST":
                data = self.read_json(4096)
                if data is None:
                    return True
                live = bool(data.get("live"))
            report = diagnose_account(account_id, live=live)
            if report is None:
                return self.send_json(404, {"error": "账号不存在"}) or True
            return self.send_json(200, report) or True
        if action == "repair" and method == "POST":
            data = self.read_json(4096)
            if data is None:
                return True
            repair = data.get("action")
            if repair not in ("clear_cookies", "clear_quota", "clear_both"):
                return self.send_json(400, {"error": "未知修复动作"}) or True
            with _accounts_lock:
                accounts = load_accounts()
                account = find_account(accounts, account_id)
                if account is None:
                    return self.send_json(404, {"error": "账号不存在"}) or True
                if repair in ("clear_cookies", "clear_both"):
                    account["cookies"] = []
                account["quota"] = None
                save_accounts(accounts)
            return self.send_json(200, diagnose_account(account_id)) or True
        return False

    def _build_account(self, data):
        platform = str(data.get("platform") or "").strip()
        if platform not in PLATFORMS:
            return None, "未知平台"
        custom_url, err = validate_custom_url(data.get("custom_url") or "", platform)
        if err:
            return None, err
        if custom_url and platform != "custom" and not _host_allowed(
                urllib.parse.urlsplit(custom_url).hostname,
                PLATFORMS[platform]["hosts"]):
            return None, "该平台账号的网址域名不在允许列表（防把 Cookie 发给仿冒站）"
        name = str(data.get("name") or "").strip()[:64]
        account = {"id": secrets.token_hex(8), "platform": platform,
                   "name": name or PLATFORMS[platform]["label"],
                   "name_custom": bool(name),
                   "note": str(data.get("note") or "")[:200],
                   "custom_url": custom_url, "cookies": [], "quota": None,
                   "created_at": _now_iso(), "last_opened_at": None}
        raw_cookies = data.get("cookies")
        if raw_cookies not in (None, ""):
            cookies, rejected = parse_cookie_import(raw_cookies, account)
            if not cookies:
                return None, ("Cookie 没有一条可用（%d 条被拒：域名与平台不符或格式不对）"
                              % rejected)
            account["cookies"] = cookies
        return account, None

    # ---- chat reverse proxy: /chat/<id>/... and /chat/<id>/__host/<h>/... ----
    def chat_proxy(self, account_id, rest):
        if self.command not in ("GET", "HEAD") and self.reject_cross_site():
            return
        if not self.require_app_auth():
            return
        try:
            accounts = load_accounts()
        except ValueError as e:
            return self.send_json(500, {"error": str(e)[:300]})
        account = find_account(accounts, account_id)
        if account is None:
            return self.send_json(404, {"error": "账号不存在，请回消息列表重新选择"})
        base = account_base_url(account)
        base_parts = urllib.parse.urlsplit(base)
        query = urllib.parse.urlsplit(self.path).query
        if rest.startswith("__host/"):
            tail = rest[len("__host/"):]
            host, _, sub = tail.partition("/")
            host = urllib.parse.unquote(host).lower()
            upstream_path = "/" + sub
            scheme = base_parts.scheme or "https"
        else:
            host = base_parts.hostname or ""
            upstream_path = "/" + rest if rest else (base_parts.path or "/")
            scheme = base_parts.scheme or "https"
        if not host_allowed_for_account(account, host):
            return self.send_json(403, {"error": "该域名不在此账号平台的允许列表，已拒绝代理"})
        # Preserve a non-default port from the account base URL (custom
        # sites / local test upstreams); __host targets use scheme defaults.
        authority = base_parts.netloc if host == base_parts.hostname else host
        upstream_url = urllib.parse.urlunsplit(
            (scheme, authority, upstream_path, query, ""))
        if self.command == "GET" and not rest:
            with _accounts_lock:
                fresh = load_accounts()
                target = find_account(fresh, account_id)
                if target is not None:
                    target["last_opened_at"] = _now_iso()
                    save_accounts(fresh)
        body = b""
        if self.command not in ("GET", "HEAD"):
            body = self.read_body(MAX_CHAT_BODY)
            if body is None:
                return self.send_json(413, {"error": "上传内容过大（上限 32 MiB）"})
        headers = self._upstream_headers(account, host, scheme, upstream_url,
                                         len(body) if body else None,
                                         authority=authority)
        if (self.headers.get("Upgrade") or "").lower() == "websocket":
            return self._chat_websocket(account, upstream_url, headers)
        try:
            sock, _h, _p = open_upstream(upstream_url, timeout=120)
        except Exception as e:
            return self.send_json(502, {"error": "连不上平台（经本应用代理）：%s。"
                                                  "请检查代理/机场设置后重试"
                                         % str(e)[:160]})
        try:
            request_line = "%s %s HTTP/1.1" % (
                self.command,
                upstream_path + (("?" + query) if query else ""))
            lines = [request_line] + ["%s: %s" % kv for kv in headers.items()]
            sock.sendall(("\r\n".join(lines) + "\r\n\r\n").encode("utf-8", "replace"))
            if body:
                sock.sendall(body)
            resp = http.client.HTTPResponse(sock)
            resp.begin()
            self._send_upstream_response(account, resp, upstream_url)
        except (BrokenPipeError, ConnectionResetError, TimeoutError):
            self.close_connection = True
        except Exception as e:
            log("chat proxy failed platform=%s: %s" %
                (account.get("platform"), type(e).__name__))
            if not getattr(self, "_response_started", False):
                self.send_json(502, {"error": "平台连接中断，请刷新重试"})
            self.close_connection = True
        finally:
            try:
                sock.close()
            except OSError:
                pass

    def _upstream_headers(self, account, host, scheme, upstream_url, body_len, authority=None):
        skip = {"host", "cookie", "content-length", "connection", "keep-alive",
                "proxy-connection", "te", "trailer", "transfer-encoding",
                "upgrade", "origin", "referer", "accept-encoding",
                "x-forwarded-for", "x-forwarded-host", "x-forwarded-proto"}
        headers = {}
        for key, value in self.headers.items():
            low = key.lower()
            if low in skip or low.startswith("sec-fetch-") or \
                    low.startswith("x-forwarded-"):
                continue
            if low == "authorization" and current_token() and \
                    value.strip().lower() == "bearer " + current_token().lower():
                continue  # never leak the NAS token upstream
            headers[key] = value
        headers["Host"] = authority or host
        headers["Accept-Encoding"] = "identity"
        headers["Connection"] = "close"
        if "User-Agent" not in headers:
            headers["User-Agent"] = BROWSER_UA
        cookie = cookie_header_for(account.get("cookies") or [], host,
                                   urllib.parse.urlsplit(upstream_url).path or "/",
                                   scheme == "https")
        if cookie:
            headers["Cookie"] = cookie
        if self.command not in ("GET", "HEAD") or self.headers.get("Origin"):
            headers["Origin"] = "%s://%s" % (scheme, authority or host)
        headers["Referer"] = account_base_url(account)
        if body_len is not None:
            headers["Content-Length"] = str(body_len)
        return headers

    def _rewrite_location(self, account, value, upstream_url):
        absolute = urllib.parse.urljoin(upstream_url, value)
        p = urllib.parse.urlsplit(absolute)
        if p.scheme in ("http", "https") and \
                host_allowed_for_account(account, p.hostname):
            base_host = urllib.parse.urlsplit(account_base_url(account)).hostname
            if p.hostname == base_host:
                return "/chat/%s%s%s" % (account["id"], p.path or "/",
                                         ("?" + p.query) if p.query else "")
            return "/chat/%s/__host/%s%s%s" % (
                account["id"], p.hostname, p.path or "/",
                ("?" + p.query) if p.query else "")
        return value

    def _send_upstream_response(self, account, resp, upstream_url):
        set_cookies = [v for k, v in resp.getheaders()
                       if k.lower() == "set-cookie"]
        if set_cookies:
            persist_account_cookies(
                account["id"], set_cookies,
                urllib.parse.urlsplit(upstream_url).hostname,
                urllib.parse.urlsplit(upstream_url).path or "/")
        drop = {"set-cookie", "content-security-policy",
                "content-security-policy-report-only", "x-frame-options",
                "strict-transport-security", "alt-svc", "connection",
                "keep-alive", "transfer-encoding", "content-length",
                "cross-origin-opener-policy", "cross-origin-embedder-policy",
                "cross-origin-resource-policy", "content-encoding"}
        out_headers = []
        content_type = ""
        for key, value in resp.getheaders():
            low = key.lower()
            if low == "content-type":
                content_type = value.lower()
            if low in drop:
                continue
            if low in ("location", "refresh"):
                value = self._rewrite_location(account, value, upstream_url) \
                    if low == "location" else value
            out_headers.append((key, value))
        no_body = self.command == "HEAD" or resp.status in (204, 304) or \
            100 <= resp.status < 200
        textish = any(t in content_type for t in (
            "text/html", "text/css", "javascript", "application/json",
            "text/plain", "image/svg", "application/xml", "text/xml"))
        if no_body:
            self.send_response(resp.status)
            for k, v in out_headers:
                self.send_header(k, v)
            self.send_header("Content-Length", "0")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            return
        if textish and "text/event-stream" not in content_type:
            data = resp.read(8 * 1024 * 1024 + 1)
            if len(data) <= 8 * 1024 * 1024:
                rewritten = self._rewrite_text(account, data, content_type)
                self.send_response(resp.status)
                for k, v in out_headers:
                    self.send_header(k, v)
                self.send_header("Content-Length", str(len(rewritten)))
                self.send_header("Cache-Control", "no-store")
                self.send_header("Referrer-Policy", "no-referrer")
                self.end_headers()
                self.wfile.write(rewritten)
                return
            prefix = data  # too large to rewrite: stream as-is (documented)
        else:
            prefix = b""
        # Streaming relay (SSE / downloads / media): chunked to the browser.
        self.send_response(resp.status)
        for k, v in out_headers:
            self.send_header(k, v)
        self.send_header("Transfer-Encoding", "chunked")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Referrer-Policy", "no-referrer")
        self.end_headers()
        self.close_connection = True
        if prefix:
            self._write_chunk(prefix)
        while True:
            chunk = resp.read1(65536) if hasattr(resp, "read1") else resp.read(65536)
            if not chunk:
                break
            self._write_chunk(chunk)
            self.wfile.flush()
        self.wfile.write(b"0\r\n\r\n")
        self.wfile.flush()

    def _write_chunk(self, data):
        self.wfile.write(("%x\r\n" % len(data)).encode() + data + b"\r\n")

    def _rewrite_text(self, account, data, content_type):
        try:
            text = data.decode("utf-8")
        except UnicodeDecodeError:
            return data
        prefix = "/chat/%s" % account["id"]
        for suffix in account_allowed_suffixes(account):
            # Absolute + protocol-relative URLs for allowed hosts (and
            # subdomains) are pulled back through the per-account proxy.
            pattern = re.compile(
                r"(https?:)?//((?:[A-Za-z0-9-]+\.)*" + re.escape(suffix) +
                r")(?::\d+)?(?=[/:?#\"'\\\s<>)\]]|$)")
            text = pattern.sub(
                lambda m: "%s/__host/%s" % (prefix, m.group(2).lower()), text)
            ws_pattern = re.compile(
                r"wss?://((?:[A-Za-z0-9-]+\.)*" + re.escape(suffix) +
                r")(?::\d+)?(?=[/:?#\"'\\\s<>)\]]|$)")
            scheme = "wss" if (self.headers.get("X-Forwarded-Proto") == "https") else "ws"
            text = ws_pattern.sub(
                lambda m: "%s://%s%s/__host/%s" % (
                    scheme, self.headers.get("Host") or "127.0.0.1",
                    prefix, m.group(1).lower()), text)
        if "text/html" in content_type:
            text = re.sub(r"<meta[^>]+http-equiv=[\"']?content-security-policy[^>]*>",
                          "", text, flags=re.I)
            # Root-relative asset/link URLs belong to the upstream origin.
            text = re.sub(
                r"(\b(?:href|src|action|poster|data-src)=[\"'])/(?!chat/)",
                r"\1" + prefix + "/", text)
            bootstrap = "<script>%s</script>" % _chat_bootstrap_js(account)
            m = re.search(r"<head[^>]*>", text, flags=re.I)
            if m:
                text = text[:m.end()] + bootstrap + text[m.end():]
            else:
                text = bootstrap + text
        if "text/css" in content_type:
            text = re.sub(r"url\((['\"]?)/(?!chat/)",
                          r"url(\1" + prefix + "/", text)
        return text.encode()

    def _chat_bootstrap_js(self, account):  # pragma: no cover - see module fn
        return _chat_bootstrap_js(account)

    def _chat_websocket(self, account, upstream_url, headers):
        """Relay a WebSocket upgrade through the app proxy with the
        account's cookies. Only allowlisted hosts reach here."""
        ws_url = re.sub(r"^http", "ws", upstream_url)
        try:
            sock, _h, _p = open_upstream(ws_url, timeout=30)
        except Exception as e:
            return self.send_json(502, {"error": "WebSocket 连不上平台：%s"
                                         % str(e)[:160]})
        try:
            p = urllib.parse.urlsplit(upstream_url)
            path = (p.path or "/") + (("?" + p.query) if p.query else "")
            fwd = dict(headers)
            fwd.update({"Connection": "Upgrade", "Upgrade": "websocket"})
            for key in ("Sec-WebSocket-Key", "Sec-WebSocket-Version",
                        "Sec-WebSocket-Protocol", "Sec-WebSocket-Extensions"):
                if self.headers.get(key):
                    fwd[key] = self.headers[key]
            lines = ["GET %s HTTP/1.1" % path] + \
                    ["%s: %s" % kv for kv in fwd.items()]
            sock.sendall(("\r\n".join(lines) + "\r\n\r\n").encode())
            upstream_file = sock.makefile("rb")
            status_line = upstream_file.readline(8192).decode("latin-1").strip()
            resp_headers = []
            while True:
                line = upstream_file.readline(8192)
                if line in (b"\r\n", b"\n", b""):
                    break
                if b":" in line:
                    k, v = line.decode("latin-1").split(":", 1)
                    resp_headers.append((k.strip(), v.strip()))
            set_cookies = [v for k, v in resp_headers if k.lower() == "set-cookie"]
            if set_cookies:
                persist_account_cookies(account["id"], set_cookies, p.hostname,
                                        p.path or "/")
            self.wfile.write((status_line + "\r\n").encode())
            for k, v in resp_headers:
                if k.lower() not in ("set-cookie", "content-security-policy"):
                    self.wfile.write(("%s: %s\r\n" % (k, v)).encode("latin-1"))
            self.wfile.write(b"\r\n")
            self.wfile.flush()
            self._response_started = True
            self.close_connection = True
            if " 101" not in status_line:
                # Non-upgrade answer: relay whatever body follows, then close.
                sock.settimeout(10)
                while True:
                    chunk = upstream_file.read1(65536)
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    self.wfile.flush()
                return
            sock.settimeout(None)
            self.connection.settimeout(None)

            def pump(src_read, dst_write):
                try:
                    while True:
                        chunk = src_read(65536)
                        if not chunk:
                            break
                        dst_write(chunk)
                except (OSError, ValueError):
                    pass
                finally:
                    for closer in (lambda: sock.shutdown(socket.SHUT_RDWR),
                                   lambda: self.connection.shutdown(socket.SHUT_RDWR)):
                        try:
                            closer()
                        except OSError:
                            pass

            thread = threading.Thread(
                target=pump,
                args=(upstream_file.read1,
                      lambda d: (self.wfile.write(d), self.wfile.flush())),
                daemon=True)
            thread.start()
            pump(lambda n: self.rfile.read1(n), sock.sendall)
            thread.join(timeout=5)
        except (BrokenPipeError, ConnectionResetError, TimeoutError, OSError):
            self.close_connection = True
        finally:
            try:
                sock.close()
            except OSError:
                pass


    def status_page(self):
        """Full AI Pro web client shell (webui.html). Open page, but it
        embeds no account data and never an existing token: data loads via
        token/session-authenticated /api/* after the lock screen."""
        try:
            with open(WEBUI_PATH, "r", encoding="utf-8") as f:
                page = f.read()
        except OSError:
            page = ("<!DOCTYPE html><html lang=\"zh-CN\"><meta charset=utf-8>"
                    "<title>AI Pro</title><p>AI Pro 网页端文件缺失（webui.html），"
                    "请重新安装应用。同步服务本身仍在运行。</p>")
        meta, token_set = blob_meta(), bool(current_token())
        blob_txt = ("存在（%d 字节，更新于 %s）" % (meta["size"], meta["updated"])
                    if meta["exists"] else "尚不存在（等待任一端首次上传）")
        page = (page.replace("__VERSION__", html.escape(VERSION))
                    .replace("__PORT__", str(PORT))
                    .replace("__CORE_PORT__", str(CORE_SOCKS_PORT))
                    .replace("__UPTIME__", str(int(time.time() - STARTED)))
                    .replace("__BLOB__", html.escape(blob_txt))
                    .replace("__TOKEN_TXT__", "已设置（本页不会显示令牌内容）"
                             if token_set else "未设置（下方已自动生成，复制后点保存）")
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
                         "img-src 'self' data:; frame-src 'self'; "
                         "base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

def main():
    os.makedirs(DATA_DIR, exist_ok=True)
    if not current_token():
        log("WARNING: no token set; LAN-only use, do not expose port %d to the internet" % PORT)
    srv = ThreadingHTTPServer((HOST, PORT), Handler)
    srv.daemon_threads = True
    log("ai-pro-sync %s listening on %s:%d, data=%s" % (VERSION, HOST, PORT, DATA_DIR))

    def _shutdown(signum, frame):
        # cmd/main stops us with SIGTERM; without this the sing-box core
        # (own session) would be orphaned and keep holding 18788 with a
        # stale node config across restarts.
        log("received signal %d, shutting down" % signum)
        threading.Thread(target=srv.shutdown, daemon=True).start()

    for sig in (signal.SIGTERM, signal.SIGINT):
        try:
            signal.signal(sig, _shutdown)
        except (ValueError, OSError):
            pass
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        stop_core()
        stop_chat_listeners()
        srv.server_close()


if __name__ == "__main__":
    main()
