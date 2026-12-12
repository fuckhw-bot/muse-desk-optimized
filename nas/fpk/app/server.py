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
import secrets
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

VERSION = os.environ.get("AI_PRO_SYNC_VERSION") or os.environ.get("TRIM_APPVER") or "1.9.7"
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
        self.send_header("Allow", "GET, PUT, POST, HEAD, OPTIONS")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):
        path = urllib.parse.urlsplit(self.path).path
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
        return self.send_json(404, {"error": "not found"})

    do_HEAD = do_GET

    def do_PUT(self):
        if urllib.parse.urlsplit(self.path).path == "/sync":
            return self.put_sync()
        self.close_connection = True
        return self.send_json(404, {"error": "not found"})

    def do_POST(self):
        path = urllib.parse.urlsplit(self.path).path
        if path == "/setup/token":
            return self.setup_token()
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
                     else "未设置（下方已自动生成，复制后点保存）")
        if token_set:
            setup_section = """
<p>✅ 访问令牌已设置。出于安全，本页<b>不会显示</b>令牌内容，也不能在这里覆盖它。</p>
<p>在 AI Pro 三端同步设置里填的必须是同一串令牌。不确定对不对：
在下方粘贴令牌点「验证令牌」，这里会直接告诉你对不对。</p>
<p>忘了令牌怎么办：到飞牛「系统设置 → 应用设置 → AI Pro 同步」重置一个新令牌，
然后在 AI Pro 三端把令牌换成新的，各点一次「保存并立即同步」。</p>"""
        else:
            setup_section = """
<p class="warn">⚠️ 还没有设置访问令牌。下面已经自动生成了一个，
请先复制保存好，再点「保存令牌」。未设置期间局域网内任何设备都能读写
加密同步文件，请尽快设置，且不要把 __PORT__ 端口映射到公网。</p>
<label for="generated_token">你的访问令牌（保存后本页不会再显示，请先复制）</label>
<input id="generated_token" class="token-big" autocomplete="off" spellcheck="false"
 placeholder="正在生成…">
<div class="row">
<button type="button" id="copy_generated">📋 复制令牌</button>
<button type="button" id="save_generated_token">保存令牌</button>
<button type="button" class="ghost" id="generate_token">换一个</button>
</div>
<p id="setup_msg" role="status" aria-live="polite"></p>
<div id="setup_done" class="ok" hidden>
<p>🎉 令牌已保存。接下来在 AI Pro 三端各填一次（之后自动同步，不用再管）：</p>
<ol>
<li>打开同步设置（桌面「设置 → 备份与同步」；安卓「发现 → NAS 同步与备份 → 同步设置」）。</li>
<li>NAS 地址填 <code class="addr_copy">（本页地址）</code>，
访问令牌粘贴刚复制的令牌，同步密码自己定一串 8 位以上（三端同一个）。</li>
<li>点「保存并立即同步」，看到「已同步」就完成了。</li>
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
input,select{width:100%;min-height:44px;padding:9px 10px;border:1px solid #8888;border-radius:8px;
 background:transparent;color:inherit;font-size:15px}
button{min-height:44px;padding:8px 16px;border:0;border-radius:8px;background:#1677ff;color:#fff;
 font-size:15px;cursor:pointer}
button.ghost{background:transparent;color:#0f66e0;border:1px solid #0f66e0}
@media(prefers-color-scheme:dark){button.ghost{color:#5ea8ff;border-color:#5ea8ff}}
button:focus-visible,input:focus-visible,select:focus-visible,summary:focus-visible{outline:2px solid #1677ff;outline-offset:2px}
label:has(>input[type=checkbox]){min-height:44px;display:flex;align-items:center;gap:6px}
button:disabled{opacity:.5;cursor:default}
.row{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px;align-items:center}
.kv{display:grid;grid-template-columns:110px 1fr;gap:4px 12px}
.kv dt{opacity:.75}.kv dd{margin:0}
.small{font-size:13px;opacity:.8}
.token-big{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:17px;letter-spacing:.5px;padding:12px}
details.card summary{cursor:pointer;list-style:none}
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

<section class="card"><h2>在 AI Pro 三端里怎么填（每台只填一次）</h2>
<ol>
<li>打开同步设置：桌面「设置 → 备份与同步」；安卓「发现 → NAS 同步与备份 → 同步设置」。</li>
<li>NAS 地址填：<code id="server_addr">（本页地址）</code>
<button type="button" class="ghost" id="copy_addr">复制地址</button></li>
<li>访问令牌填：下方设置的那串令牌，三端填同一个。</li>
<li>同步密码：自己定一串 8 位以上，三端填同一个（它和令牌是两回事，NAS 上没有同步密码）。</li>
<li>点「保存并立即同步」，看到「已同步」就完成了。之后自动同步，
不用手动上传下载。</li>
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
<button type="button" id="save_token_session">验证令牌</button>
<button type="button" class="ghost" id="clear_token">清除</button>
<label style="margin:0;font-weight:400"><input type="checkbox" id="show_token"
 style="width:auto"> 显示令牌</label>
</div>
<p id="token_msg" role="status" aria-live="polite"></p>
<p class="small">令牌只保存在本标签页的 sessionStorage 里，关掉标签页即清除；
它只会作为 Authorization 头发送给本服务，不会发往任何第三方。</p>
</section>

<details class="card"><summary><h2 style="display:inline">高级设置：本应用代理（一般不用管）</h2></summary>
<p class="small">仅本应用使用，不影响 NAS 系统与其他应用。</p>
<p id="proxy_status_text" role="status" aria-live="polite">填写上方访问令牌后，将自动加载当前代理状态。</p>
<label for="mode">模式</label><select id="mode">
<option value="none">不用代理（直连）</option>
<option value="socks5">SOCKS5 代理</option>
<option value="http">HTTP 代理</option>
<option value="subscription">机场订阅（需 sing-box 核心）</option>
</select>
<label for="proxy_url">SOCKS5 / HTTP 代理地址（如 socks5://127.0.0.1:7890）</label>
<input id="proxy_url" autocomplete="off" spellcheck="false"
 placeholder="socks5://user:pass@host:port（已保存时留空=保留原值）">
<label style="font-weight:400"><input type="checkbox" id="clear_proxy_url"
 style="width:auto"> 清除已保存的代理地址</label>
<label for="subscription_url">机场订阅链接（Clash / sing-box / base64）</label>
<input id="subscription_url" autocomplete="off" spellcheck="false"
 placeholder="https://…（已保存时留空=保留原值）">
<label style="font-weight:400"><input type="checkbox" id="clear_subscription_url"
 style="width:auto"> 清除已保存的订阅链接</label>
<label for="core_path">sing-box 核心路径（订阅节点走流量必需；SOCKS5/HTTP 不需要）</label>
<input id="core_path" autocomplete="off" spellcheck="false" placeholder="/vol1/…/sing-box">
<label for="selected_node">节点</label><select id="selected_node"><option value="">暂无节点（先刷新订阅）</option></select>
<div class="row">
<button type="button" id="save_proxy">保存设置</button>
<button type="button" id="refresh_sub">刷新订阅</button>
<button type="button" id="check_proxy">连通性检测</button>
</div>
<p id="msg" role="status" aria-live="polite"></p>
<p class="small">说明：SOCKS5/HTTP 代理由本服务直接实现出站；订阅里的
ss/vmess/trojan/vless 节点本服务只负责解析与列出，真正走流量需要你提供
sing-box 二进制路径，本服务会生成配置并以本地 SOCKS5（127.0.0.1:__CORE_PORT__）
拉起它，仅供本应用使用。已保存的代理/订阅密钥不会回显到本页。</p>
</details>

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
      "🔒 代理状态需要访问令牌：在上方填入与 AI Pro 三端相同的令牌后点「验证令牌」。";
    if (tokenValue()) $("token_msg").textContent =
      "❌ 令牌不正确：和 NAS 上设置的不一致。忘了就到飞牛「应用设置 → AI Pro 同步」重置，再更新三端。";
    return;
  }
  if (tokenValue()) $("token_msg").textContent =
    "✅ 令牌正确。在 AI Pro 三端填同一串令牌即可。";
  if (!r.ok) { setMsg("❌ " + (j.error || ("HTTP " + r.status))); return; }
  $("mode").value = j.mode || "none";
  $("clear_proxy_url").checked = false;
  $("clear_subscription_url").checked = false;
  $("core_path").value = j.core_path || "";
  if (j.proxy) $("proxy_url").placeholder = "已保存：" + j.proxy + "（留空=保留原值）";
  if (j.subscription) $("subscription_url").placeholder =
    "已保存：" + j.subscription + "（留空=保留原值）";
  const sel = $("selected_node");
  sel.innerHTML = "";
  if (!(j.nodes || []).length) {
    const o = document.createElement("option");
    o.value = ""; o.textContent = "暂无节点（先刷新订阅）";
    sel.appendChild(o);
  }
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

let proxyBusy = false;
async function postProxy(path, body) {
  if (proxyBusy) return;
  proxyBusy = true;
  ["save_proxy", "refresh_sub", "check_proxy"].forEach(id => $(id).disabled = true);
  setMsg("正在处理…");
  try {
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
  } finally {
    proxyBusy = false;
    ["save_proxy", "refresh_sub", "check_proxy"].forEach(id => $(id).disabled = false);
  }
}
const val = id => $(id).value.trim();
$("save_proxy").addEventListener("click", () => postProxy("/proxy/config", {
  mode: val("mode"),
  proxy_url: $("clear_proxy_url").checked ? null : val("proxy_url"),
  subscription_url: $("clear_subscription_url").checked ? null
    : val("subscription_url"),
  core_path: val("core_path"),
  selected_node: val("selected_node")}));
$("refresh_sub").addEventListener("click", () =>
  postProxy("/proxy/subscription/refresh", {subscription_url: val("subscription_url")}));
$("check_proxy").addEventListener("click", () => postProxy("/proxy/check", {}));

$("copy_addr").addEventListener("click", () =>
  copyText(location.origin, "✅ 服务器地址已复制，粘贴到 AI Pro 同步设置的「NAS 地址」。"));
$("save_token_session").addEventListener("click", () => {
  try { sessionStorage.setItem(SESSION_KEY, tokenValue()); } catch (e) {}
  $("token_msg").textContent = tokenValue() ? "正在验证令牌…" : "先粘贴令牌再验证。";
  loadProxy();
});
$("clear_token").addEventListener("click", () => {
  try { sessionStorage.removeItem(SESSION_KEY); } catch (e) {}
  $("access_token").value = "";
  $("access_token").type = "password";
  $("show_token").checked = false;
  $("token_msg").textContent = "";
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
  const generateToken = () => {
    try {
      const bytes = new Uint8Array(32);
      crypto.getRandomValues(bytes);
      $("generated_token").value =
        Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
      $("setup_msg").textContent = "已生成（尚未保存）。先复制保存好，再点「保存令牌」。";
    } catch (e) {
      $("setup_msg").textContent =
        "浏览器无法生成随机令牌，请自己在上方输入 16 位以上的一串字符再保存。";
    }
  };
  $("generate_token").addEventListener("click", generateToken);
  generateToken();  // show a ready-to-copy token immediately
  $("setup_msg").textContent =
    "已自动生成。先点「复制令牌」保存好，再点「保存令牌」。";
  $("copy_generated").addEventListener("click", () => {
    const t = $("generated_token").value.trim();
    if (t) copyText(t, "✅ 令牌已复制，请保存到密码管理器，并填到 AI Pro 三端。",
                    $("setup_msg"));
    else $("setup_msg").textContent = "还没有令牌，先点「生成令牌」。";
  });
  $("save_generated_token").addEventListener("click", async () => {
    const t = $("generated_token").value.trim();
    if (t.length < 16) {
      $("setup_msg").textContent = "令牌至少 16 位：点「换一个」重新生成，或自己输入更长的一串。";
      return;
    }
    $("save_generated_token").disabled = true;
    let r, j;
    try {
      r = await fetch("/setup/token", {
        method: "POST",
        headers: {"Content-Type": "application/json", "X-AI-Pro-Setup": "1"},
        body: JSON.stringify({token: t})});
      j = await r.json().catch(() => ({}));
    } catch (e) {
      $("setup_msg").textContent = "❌ 无法连接本服务，请确认 NAS 与本页地址可达。";
      $("save_generated_token").disabled = false;
      return;
    }
    if (!r.ok) { $("setup_msg").textContent = "❌ " + (j.error || ("HTTP " + r.status));
      $("save_generated_token").disabled = false; return; }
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
        srv.server_close()


if __name__ == "__main__":
    main()
