/**
 * Chrome/Edge extension bridge (extension channel).
 *
 * A loopback-only (127.0.0.1) HTTP + WebSocket server the bundled
 * browser companion extension pairs with using a locally generated
 * pairing key. Scope of this slice, honestly:
 *  - GET /health, WS auth (extension origin + constant-time key check),
 *    ping/pong and list_accounts (id/name/platform only, no cookies).
 *  - Chat / agent-task messages are answered with an explicit
 *    "not connected yet" error instead of pretending to run them.
 *
 * Config (enabled/port/pairing key) lives in its own local-only file
 * under userData — never in the synced/exported app config. The key
 * is encrypted with the injected codec (Electron safeStorage in main)
 * when available; the file itself is written 0600 either way.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import type { BrowserBridgeStatus } from '../src/types';

export interface SecretCodec {
  /** True when backed by the OS keychain (Electron safeStorage). */
  available: boolean;
  encrypt(plain: string): string;
  decrypt(stored: string): string | null;
}

export const identityCodec: SecretCodec = {
  available: false,
  encrypt: (plain) => `plain:${Buffer.from(plain, 'utf-8').toString('base64')}`,
  decrypt: (stored) => {
    if (!stored.startsWith('plain:')) return null;
    try {
      return Buffer.from(stored.slice(6), 'base64').toString('utf-8');
    } catch {
      return null;
    }
  },
};

export const DEFAULT_BRIDGE_PORT = 18791;
const MAX_CLIENTS = 8;
const MAX_FRAME_BYTES = 1024 * 1024;
const AUTH_TIMEOUT_MS = 5_000;

export function validateBridgePort(raw: unknown): number | null {
  const port = typeof raw === 'string' ? Number(raw.trim()) : Number(raw);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) return null;
  return port;
}

/** 24 random bytes as hex (same shape as the reference implementation). */
export function generatePairingKey(): string {
  return crypto.randomBytes(24).toString('hex');
}

export function constantTimeEq(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length || ab.length === 0) return false;
  return crypto.timingSafeEqual(ab, bb);
}

/** Only real extension pages may open the WebSocket. */
export function validateExtensionOrigin(origin: string | undefined): boolean {
  if (!origin) return false;
  const m = /^(chrome-extension|edge-extension):\/\/([a-z0-9_-]+)\/?$/i.exec(
    origin.trim()
  );
  return Boolean(m);
}

interface StoredConfig {
  enabled: boolean;
  port: number;
  pairingKeyEnc: string;
  extensionDir: string | null;
}

export interface BridgeAccountItem {
  id: string;
  name: string;
  platform: string;
}

interface WsClient {
  socket: import('node:net').Socket;
  buffer: Buffer;
  fragments: Buffer[];
  authed: boolean;
  authTimer: NodeJS.Timeout | null;
}

function encodeTextFrame(text: string): Buffer {
  const payload = Buffer.from(text, 'utf-8');
  const len = payload.length;
  let header: Buffer;
  if (len < 126) {
    header = Buffer.from([0x81, len]);
  } else if (len <= 0xffff) {
    header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

function encodeControlFrame(opcode: number, payload: Buffer): Buffer {
  const len = Math.min(payload.length, 125);
  return Buffer.concat([
    Buffer.from([0x80 | opcode, len]),
    payload.subarray(0, len),
  ]);
}

export class BrowserBridge {
  private readonly configPath: string;
  private readonly userDataDir: string;
  private readonly codec: SecretCodec;
  private readonly listAccounts: () => BridgeAccountItem[];
  private config: StoredConfig;
  private server: http.Server | null = null;
  private clients = new Set<WsClient>();
  private lastError: string | null = null;
  private queue: Promise<void> = Promise.resolve();

  constructor(
    userDataDir: string,
    codec: SecretCodec,
    listAccounts: () => BridgeAccountItem[]
  ) {
    this.userDataDir = userDataDir;
    this.configPath = path.join(userDataDir, 'browser-bridge.json');
    this.codec = codec;
    this.listAccounts = listAccounts;
    this.config = this.load();
  }

  private load(): StoredConfig {
    const fallback: StoredConfig = {
      enabled: false,
      port: DEFAULT_BRIDGE_PORT,
      pairingKeyEnc: '',
      extensionDir: null,
    };
    try {
      const parsed = JSON.parse(
        fs.readFileSync(this.configPath, 'utf-8')
      ) as Partial<StoredConfig>;
      return {
        enabled: parsed.enabled === true,
        port: validateBridgePort(parsed.port) ?? DEFAULT_BRIDGE_PORT,
        pairingKeyEnc:
          typeof parsed.pairingKeyEnc === 'string' ? parsed.pairingKeyEnc : '',
        extensionDir:
          typeof parsed.extensionDir === 'string' && parsed.extensionDir
            ? parsed.extensionDir
            : null,
      };
    } catch {
      return fallback;
    }
  }

  private persist(): void {
    fs.mkdirSync(this.userDataDir, { recursive: true });
    const tmp = `${this.configPath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.config, null, 2), {
      encoding: 'utf-8',
      mode: 0o600,
    });
    fs.renameSync(tmp, this.configPath);
    try {
      fs.chmodSync(this.configPath, 0o600);
    } catch {
      /* Windows: mode is best-effort */
    }
  }

  private pairingKey(): string {
    if (!this.config.pairingKeyEnc) return '';
    return this.codec.decrypt(this.config.pairingKeyEnc) ?? '';
  }

  status(): BrowserBridgeStatus {
    const key = this.pairingKey();
    return {
      enabled: this.config.enabled,
      running: this.server !== null,
      port: this.config.port,
      pairingKey: key,
      hasPairingKey: key.length > 0,
      connectedClients: [...this.clients].filter((c) => c.authed).length,
      extensionDir: this.config.extensionDir,
      lastError: this.lastError,
      keyStorage: this.codec.available ? 'safeStorage' : 'local-file',
    };
  }

  /** Serialize start/stop/restart so rapid toggles cannot race binds. */
  private enqueue(task: () => Promise<void>): Promise<void> {
    this.queue = this.queue.then(task, task);
    return this.queue;
  }

  async startIfEnabled(): Promise<BrowserBridgeStatus> {
    if (this.config.enabled) {
      await this.enqueue(async () => {
        await this.stopServer();
        await this.startServer();
      });
    }
    return this.status();
  }

  async update(patch: {
    enabled?: boolean;
    port?: number;
  }): Promise<{ ok: boolean; error?: string; status: BrowserBridgeStatus }> {
    if (patch.port !== undefined) {
      const port = validateBridgePort(patch.port);
      if (port === null) {
        return {
          ok: false,
          error: '端口需为 1024–65535 的整数',
          status: this.status(),
        };
      }
      this.config.port = port;
    }
    if (patch.enabled !== undefined) this.config.enabled = patch.enabled;
    // Enabling without a key would run an unpairable server; mint one.
    if (this.config.enabled && !this.pairingKey()) {
      this.config.pairingKeyEnc = this.codec.encrypt(generatePairingKey());
    }
    this.persist();
    await this.enqueue(async () => {
      await this.stopServer();
      if (this.config.enabled) await this.startServer();
      else this.lastError = null;
    });
    const status = this.status();
    return status.enabled && !status.running
      ? { ok: false, error: status.lastError ?? '桥接服务启动失败', status }
      : { ok: true, status };
  }

  /** Generate a key if none exists yet (the “生成配对密钥” button). */
  ensurePairingKey(): BrowserBridgeStatus {
    if (!this.pairingKey()) {
      this.config.pairingKeyEnc = this.codec.encrypt(generatePairingKey());
      this.persist();
    }
    return this.status();
  }

  /** Reset: new key, every paired client is disconnected immediately. */
  async regeneratePairingKey(): Promise<BrowserBridgeStatus> {
    this.config.pairingKeyEnc = this.codec.encrypt(generatePairingKey());
    this.persist();
    for (const client of [...this.clients]) this.dropClient(client, true);
    return this.status();
  }

  async dispose(): Promise<void> {
    await this.enqueue(() => this.stopServer());
  }

  private startServer(): Promise<void> {
    return new Promise((resolve) => {
      const server = http.createServer((req, res) => {
        const origin = req.headers.origin;
        if (validateExtensionOrigin(origin)) {
          res.setHeader('Access-Control-Allow-Origin', origin as string);
        }
        if ((req.method === 'GET' || req.method === 'HEAD') && req.url === '/health') {
          const body = JSON.stringify({
            ok: true,
            service: 'ai-pro-browser-bridge',
            version: 1,
            connectedClients: [...this.clients].filter((c) => c.authed).length,
          });
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(req.method === 'HEAD' ? undefined : body);
          return;
        }
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: 'not found' }));
      });
      server.on('upgrade', (req, socket) => this.handleUpgrade(req, socket as import('node:net').Socket));
      server.once('error', (err: NodeJS.ErrnoException) => {
        this.lastError =
          err.code === 'EADDRINUSE'
            ? `端口 ${this.config.port} 已被占用，请换一个端口`
            : `绑定 127.0.0.1:${this.config.port} 失败：${err.message}`;
        if (this.server === server) this.server = null;
        resolve();
      });
      server.listen(this.config.port, '127.0.0.1', () => {
        this.server = server;
        this.lastError = null;
        resolve();
      });
    });
  }

  private stopServer(): Promise<void> {
    for (const client of [...this.clients]) this.dropClient(client, true);
    const server = this.server;
    this.server = null;
    if (!server) return Promise.resolve();
    return new Promise((resolve) => {
      const timer = setTimeout(resolve, 800);
      timer.unref?.();
      server.close(() => {
        clearTimeout(timer);
        resolve();
      });
    });
  }

  private handleUpgrade(req: http.IncomingMessage, socket: import('node:net').Socket): void {
    const reject = (code: number, text: string) => {
      socket.write(
        `HTTP/1.1 ${code} ${text}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`
      );
      socket.destroy();
    };
    if (!validateExtensionOrigin(req.headers.origin)) {
      reject(403, 'Forbidden');
      return;
    }
    const key = req.headers['sec-websocket-key'];
    if (typeof key !== 'string' || !key) {
      reject(400, 'Bad Request');
      return;
    }
    if (this.clients.size >= MAX_CLIENTS) {
      reject(503, 'Too Many Clients');
      return;
    }
    const accept = crypto
      .createHash('sha1')
      .update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`)
      .digest('base64');
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n' +
        'Upgrade: websocket\r\nConnection: Upgrade\r\n' +
        `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
    );
    const client: WsClient = {
      socket,
      buffer: Buffer.alloc(0),
      fragments: [],
      authed: false,
      authTimer: setTimeout(() => {
        this.sendJson(client, { type: 'auth_error', error: '配对超时' });
        this.dropClient(client, true);
      }, AUTH_TIMEOUT_MS),
    };
    client.authTimer?.unref?.();
    this.clients.add(client);
    socket.on('data', (chunk: Buffer) => this.onData(client, chunk));
    socket.on('close', () => this.dropClient(client, false));
    socket.on('error', () => this.dropClient(client, false));
  }

  private dropClient(client: WsClient, destroy: boolean): void {
    if (client.authTimer) clearTimeout(client.authTimer);
    this.clients.delete(client);
    if (destroy) client.socket.destroy();
  }

  private sendJson(client: WsClient, value: unknown): void {
    if (!client.socket.destroyed) {
      client.socket.write(encodeTextFrame(JSON.stringify(value)));
    }
  }

  private onData(client: WsClient, chunk: Buffer): void {
    client.buffer = Buffer.concat([client.buffer, chunk]);
    for (;;) {
      const frame = this.parseFrame(client);
      if (!frame) return;
      if (frame === 'error') {
        this.dropClient(client, true);
        return;
      }
      this.onFrame(client, frame.opcode, frame.payload);
      if (!this.clients.has(client)) return;
    }
  }

  private parseFrame(
    client: WsClient
  ): { opcode: number; payload: Buffer } | null | 'error' {
    const buf = client.buffer;
    if (buf.length < 2) return null;
    const fin = (buf[0] & 0x80) !== 0;
    const opcode = buf[0] & 0x0f;
    const masked = (buf[1] & 0x80) !== 0;
    let len = buf[1] & 0x7f;
    let offset = 2;
    if (len === 126) {
      if (buf.length < offset + 2) return null;
      len = buf.readUInt16BE(offset);
      offset += 2;
    } else if (len === 127) {
      if (buf.length < offset + 8) return null;
      const big = buf.readBigUInt64BE(offset);
      if (big > BigInt(MAX_FRAME_BYTES)) return 'error';
      len = Number(big);
      offset += 8;
    }
    if (len > MAX_FRAME_BYTES) return 'error';
    // Browsers always mask client frames; unmasked means not a browser.
    if (!masked) return 'error';
    if (buf.length < offset + 4 + len) return null;
    const mask = buf.subarray(offset, offset + 4);
    const payload = Buffer.from(buf.subarray(offset + 4, offset + 4 + len));
    for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i % 4];
    client.buffer = buf.subarray(offset + 4 + len);
    if (!fin && (opcode === 0x1 || opcode === 0x2 || opcode === 0x0)) {
      client.fragments.push(payload);
      return { opcode: -1, payload: Buffer.alloc(0) };
    }
    if (opcode === 0x0) {
      const whole = Buffer.concat([...client.fragments, payload]);
      client.fragments = [];
      return { opcode: 0x1, payload: whole };
    }
    return { opcode, payload };
  }

  private onFrame(client: WsClient, opcode: number, payload: Buffer): void {
    if (opcode === -1) return; // fragment buffered
    if (opcode === 0x8) {
      client.socket.write(encodeControlFrame(0x8, Buffer.alloc(0)));
      this.dropClient(client, true);
      return;
    }
    if (opcode === 0x9) {
      client.socket.write(encodeControlFrame(0xa, payload));
      return;
    }
    if (opcode !== 0x1) return; // binary/pong ignored
    let msg: { type?: unknown; token?: unknown };
    try {
      msg = JSON.parse(payload.toString('utf-8')) as typeof msg;
    } catch {
      return;
    }
    if (!client.authed) {
      const expected = this.pairingKey();
      const token = typeof msg.token === 'string' ? msg.token.trim() : '';
      if (msg.type !== 'auth' || !expected || !constantTimeEq(token, expected)) {
        this.sendJson(client, {
          type: 'auth_error',
          error: '配对密钥无效或已重置，请在扩展选项页重新填入',
        });
        this.dropClient(client, true);
        return;
      }
      client.authed = true;
      if (client.authTimer) clearTimeout(client.authTimer);
      this.sendJson(client, {
        type: 'auth_ok',
        accounts: this.listAccounts(),
        bridgeVersion: 1,
      });
      return;
    }
    switch (msg.type) {
      case 'ping':
        this.sendJson(client, { type: 'pong' });
        break;
      case 'list_accounts':
        this.sendJson(client, {
          type: 'accounts_list',
          accounts: this.listAccounts(),
        });
        break;
      default:
        // Honest boundary: chat/agent tasks are not wired in this slice.
        this.sendJson(client, {
          type: 'error',
          requestType: typeof msg.type === 'string' ? msg.type : null,
          error: '该能力尚未接入桌面端（当前仅支持配对、心跳与账号列表）',
        });
    }
  }

  /**
   * Write the loadable companion extension into userData. The pairing
   * key is deliberately NOT embedded — the user pastes it into the
   * extension options page, so copying the folder leaks nothing.
   */
  prepareExtensionDir(): { ok: boolean; error?: string; status: BrowserBridgeStatus } {
    const root = path.join(this.userDataDir, 'browser-extension');
    try {
      fs.mkdirSync(root, { recursive: true });
      for (const [name, content] of Object.entries(extensionFiles(this.config.port))) {
        fs.writeFileSync(path.join(root, name), content, 'utf-8');
      }
      this.config.extensionDir = root;
      this.persist();
      return { ok: true, status: this.status() };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : '准备扩展目录失败',
        status: this.status(),
      };
    }
  }
}

function extensionFiles(defaultPort: number): Record<string, string> {
  const manifest = {
    manifest_version: 3,
    name: 'AI Pro 浏览器伴侣',
    version: '0.1.0',
    description: '与本机 AI Pro 桌面端配对（127.0.0.1 本地桥接）',
    permissions: ['storage', 'alarms'],
    host_permissions: ['http://127.0.0.1/*'],
    background: { service_worker: 'background.js' },
    action: { default_popup: 'popup.html', default_title: 'AI Pro 浏览器伴侣' },
    options_page: 'options.html',
  };
  const background = [
    "'use strict';",
    'let ws = null;',
    "let state = 'disconnected';",
    'let pingTimer = null;',
    'function setState(next) {',
    '  state = next;',
    "  chrome.action.setBadgeText({ text: next === 'paired' ? 'OK' : '' });",
    "  chrome.action.setBadgeBackgroundColor({ color: '#2563eb' });",
    '}',
    'async function connect() {',
    "  const cfg = await chrome.storage.local.get({ port: " + defaultPort + ", key: '' });",
    "  if (!cfg.key) { setState('no-key'); return; }",
    '  if (ws) { try { ws.close(); } catch (e) {} ws = null; }',
    "  setState('connecting');",
    "  ws = new WebSocket('ws://127.0.0.1:' + cfg.port + '/bridge');",
    '  ws.onopen = function () {',
    "    ws.send(JSON.stringify({ type: 'auth', token: cfg.key }));",
    '  };',
    '  ws.onmessage = function (ev) {',
    '    let msg = null;',
    '    try { msg = JSON.parse(ev.data); } catch (e) { return; }',
    "    if (msg.type === 'auth_ok') {",
    "      setState('paired');",
    '      clearInterval(pingTimer);',
    "      pingTimer = setInterval(function () {",
    "        if (ws && ws.readyState === 1) ws.send(JSON.stringify({ type: 'ping' }));",
    '      }, 25000);',
    "    } else if (msg.type === 'auth_error') { setState('auth-error'); }",
    '  };',
    "  ws.onclose = function () { clearInterval(pingTimer); if (state !== 'auth-error') setState('disconnected'); };",
    "  ws.onerror = function () { setState('disconnected'); };",
    '}',
    "chrome.runtime.onInstalled.addListener(connect);",
    "chrome.runtime.onStartup.addListener(connect);",
    "chrome.storage.onChanged.addListener(function (changes, area) {",
    "  if (area === 'local' && (changes.port || changes.key)) connect();",
    '});',
    "chrome.alarms.create('aipro-keepalive', { periodInMinutes: 1 });",
    "chrome.alarms.onAlarm.addListener(function () {",
    "  if (!ws || ws.readyState > 1) connect();",
    '});',
    "chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {",
    "  if (msg && msg.type === 'reconnect') { connect().then(function () { sendResponse({ state: state }); }); return true; }",
    "  if (msg && msg.type === 'status') { sendResponse({ state: state }); return false; }",
    '  return false;',
    '});',
    'connect();',
    '',
  ].join('\n');
  const optionsHtml = [
    '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">',
    '<title>AI Pro 浏览器伴侣设置</title>',
    '<style>body{font-family:system-ui,sans-serif;margin:32px;max-width:520px;color:#111}',
    'label{display:block;margin:16px 0 6px;font-size:14px}',
    'input{width:100%;box-sizing:border-box;padding:10px 12px;border:1px solid #ccc;border-radius:10px;font-size:14px}',
    'button{margin-top:20px;padding:10px 22px;border:0;border-radius:999px;background:#2563eb;color:#fff;font-size:14px;cursor:pointer}',
    '#status{margin-top:14px;font-size:13px;color:#555}</style></head><body>',
    '<h2>AI Pro 浏览器伴侣</h2>',
    '<p style="font-size:13px;color:#555">在 AI Pro 桌面端「设置 → 扩展与通道」开启浏览器桥接，',
    '把那里的端口与配对密钥填到这里。密钥只保存在本机浏览器中。</p>',
    '<label for="port">桥接端口</label><input id="port" type="number" min="1024" max="65535">',
    '<label for="key">配对密钥</label><input id="key" type="password" autocomplete="off">',
    '<button id="save" type="button">保存并配对</button>',
    '<div id="status"></div>',
    '<script src="options.js"></script></body></html>',
    '',
  ].join('\n');
  const optionsJs = [
    "'use strict';",
    "const portEl = document.getElementById('port');",
    "const keyEl = document.getElementById('key');",
    "const statusEl = document.getElementById('status');",
    "chrome.storage.local.get({ port: " + defaultPort + ", key: '' }).then(function (cfg) {",
    '  portEl.value = cfg.port;',
    '  keyEl.value = cfg.key;',
    '});',
    "document.getElementById('save').addEventListener('click', async function () {",
    '  const port = Number(portEl.value);',
    '  if (!Number.isInteger(port) || port < 1024 || port > 65535) {',
    "    statusEl.textContent = '端口需为 1024–65535 的整数'; return;",
    '  }',
    "  await chrome.storage.local.set({ port: port, key: keyEl.value.trim() });",
    "  statusEl.textContent = '已保存，正在配对…（图标出现 OK 即配对成功）';",
    "  chrome.runtime.sendMessage({ type: 'reconnect' });",
    '});',
    '',
  ].join('\n');
  const popupHtml = [
    '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">',
    '<style>body{font-family:system-ui,sans-serif;margin:16px;width:240px;color:#111}',
    'button{margin-top:12px;padding:8px 16px;border:0;border-radius:999px;background:#2563eb;color:#fff;cursor:pointer}',
    '#status{font-size:13px;color:#444}</style></head><body>',
    '<strong>AI Pro 浏览器伴侣</strong>',
    '<div id="status">读取状态中…</div>',
    '<button id="options" type="button">配对设置</button>',
    '<script src="popup.js"></script></body></html>',
    '',
  ].join('\n');
  const popupJs = [
    "'use strict';",
    'const labels = {',
    "  paired: '已与桌面端配对',",
    "  connecting: '正在连接桌面端…',",
    "  disconnected: '未连接（请确认桌面端已开启桥接）',",
    "  'no-key': '尚未填入配对密钥',",
    "  'auth-error': '配对密钥无效，请重新填入',",
    '};',
    "chrome.runtime.sendMessage({ type: 'status' }).then(function (res) {",
    "  document.getElementById('status').textContent =",
    "    labels[res && res.state] || '未连接';",
    "}).catch(function () {",
    "  document.getElementById('status').textContent = '未连接';",
    '});',
    "document.getElementById('options').addEventListener('click', function () {",
    '  chrome.runtime.openOptionsPage();',
    '});',
    '',
  ].join('\n');
  const readme = [
    'AI Pro 浏览器伴侣 — 安装说明',
    '',
    '1. 在 Chrome / Edge 地址栏打开 chrome://extensions（Edge 为 edge://extensions）',
    '2. 打开右上角「开发者模式」',
    '3. 点「加载已解压的扩展程序」，选择本文件夹',
    '4. 打开扩展的「选项」，填入 AI Pro 桌面端「设置 → 扩展与通道」里显示的端口与配对密钥',
    '5. 工具栏图标出现 OK 即配对成功',
    '',
    '桥接服务只监听本机 127.0.0.1，配对密钥不写在本文件夹内。',
    '',
  ].join('\n');
  return {
    'manifest.json': `${JSON.stringify(manifest, null, 2)}\n`,
    'background.js': background,
    'options.html': optionsHtml,
    'options.js': optionsJs,
    'popup.html': popupHtml,
    'popup.js': popupJs,
    'README.txt': readme,
  };
}
