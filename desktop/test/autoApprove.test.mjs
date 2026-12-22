import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {
  autoApproveScript,
  autoApproveSetScript,
} from '../src/lib/autoApprove.ts';

/** Minimal fake DOM: elements with parent chain, label, click log. */
class El {
  constructor(tag, text = '', opts = {}) {
    this.tagName = tag.toUpperCase();
    this.innerText = text;
    this.textContent = text;
    this.children = [];
    this.parentElement = null;
    this.isConnected = true;
    this.nodeType = 1;
    this.disabled = false;
    this.attrs = opts.attrs || {};
    this.modal = Boolean(opts.modal);
    this.clicked = 0;
    this.hasComposer = Boolean(opts.composer);
    this.hasSecretInput = Boolean(opts.secretInput);
  }
  append(...kids) {
    for (const k of kids) { k.parentElement = this; this.children.push(k); }
    return this;
  }
  getAttribute(name) { return this.attrs[name] ?? null; }
  getBoundingClientRect() { return { width: 80, height: 32 }; }
  closest(sel) {
    let cur = this;
    while (cur) {
      if (sel.split(',').some((s) => cur.tagName === s.trim().toUpperCase())) return cur;
      cur = cur.parentElement;
    }
    return null;
  }
  matches() { return this.modal; }
  querySelector(sel) {
    if (sel.includes('textarea')) return this.hasComposer ? {} : null;
    if (sel.includes('password')) return this.hasSecretInput ? {} : null;
    return null;
  }
  querySelectorAll() {
    const out = [];
    const walk = (el) => {
      for (const k of el.children) {
        if (k.tagName === 'BUTTON') out.push(k);
        walk(k);
      }
    };
    walk(this);
    return out;
  }
  click() { this.clicked++; }
}

function makePage({ host = 'muse.ai', pathname = '/chat', promptText, buttons, modal = false, composer = false, secretInput = false }) {
  const btnEls = buttons.map((label) => new El('button', label));
  const box = new El('div', promptText, { modal, composer, secretInput });
  box.append(...btnEls);
  const body = new El('body', promptText);
  body.append(box);
  const documentElement = new El('html', promptText);
  documentElement.append(body);
  const sandbox = {
    console,
    location: { protocol: 'https:', hostname: host, pathname, hash: '' },
    document: {
      body,
      documentElement,
      querySelectorAll: () => btnEls,
      addEventListener: () => {},
    },
    getComputedStyle: () => ({ display: 'block', visibility: 'visible', opacity: '1' }),
    MutationObserver: class { observe() {} },
    setTimeout, clearTimeout, setInterval: () => 0,
    WeakMap, Date, Array, parseFloat, isNaN,
  };
  sandbox.window = sandbox;
  sandbox.top = sandbox;
  vm.createContext(sandbox);
  return { sandbox, btnEls };
}

const SAFE_PROMPT = '允许 Muse 将信息分享给 upload.example.com 吗？需要你的允许才能上传文件。';

test('enabled: clicks one-time allow, prefers it over plain allow', () => {
  const { sandbox, btnEls } = makePage({
    promptText: SAFE_PROMPT,
    buttons: ['始终允许', '允许', '本次允许', '拒绝'],
  });
  vm.runInContext(autoApproveScript(true), sandbox);
  assert.equal(btnEls[2].clicked, 1); // 本次允许
  assert.equal(btnEls[0].clicked, 0); // never always-allow
  assert.equal(btnEls[1].clicked, 0);
  assert.equal(btnEls[3].clicked, 0);
});

test('disabled by default state: no click until toggled on', () => {
  const { sandbox, btnEls } = makePage({
    promptText: SAFE_PROMPT,
    buttons: ['本次允许', '拒绝'],
  });
  vm.runInContext(autoApproveScript(false), sandbox);
  assert.equal(btnEls[0].clicked, 0);
  vm.runInContext(autoApproveSetScript(true), sandbox);
  assert.equal(btnEls[0].clicked, 1);
  vm.runInContext(autoApproveSetScript(false), sandbox);
  assert.equal(sandbox.__aiproAutoApprove, false);
});

test('danger prompts are never auto-approved', () => {
  for (const promptText of [
    '是否允许删除这个文件？需要你的允许。',
    'Allow Muse to proceed with payment checkout? Approval needed.',
    '请输入密码以继续授权',
    '是否允许退出登录？需要确认',
    'Fill saved credit card? Needs approval to continue.',
  ]) {
    const { sandbox, btnEls } = makePage({
      promptText,
      buttons: ['允许', '拒绝'],
    });
    vm.runInContext(autoApproveScript(true), sandbox);
    assert.equal(btnEls[0].clicked, 0, promptText);
  }
});

test('only always-allow offered: left for the user', () => {
  const { sandbox, btnEls } = makePage({
    promptText: SAFE_PROMPT,
    buttons: ['始终允许', '拒绝'],
  });
  vm.runInContext(autoApproveScript(true), sandbox);
  assert.equal(btnEls[0].clicked, 0);
});

test('unknown host / custom site: watcher does not install', () => {
  const { sandbox, btnEls } = makePage({
    host: 'evil.example.com',
    promptText: SAFE_PROMPT,
    buttons: ['本次允许', '拒绝'],
  });
  vm.runInContext(autoApproveScript(true), sandbox);
  assert.equal(btnEls[0].clicked, 0);
  assert.equal(sandbox.__aiproScanAutoApprove, undefined);
});

test('no reject button and not a modal: not treated as a prompt', () => {
  const { sandbox, btnEls } = makePage({
    promptText: SAFE_PROMPT,
    buttons: ['允许'],
  });
  vm.runInContext(autoApproveScript(true), sandbox);
  assert.equal(btnEls[0].clicked, 0);
});

test('modal without reject button still counts', () => {
  const { sandbox, btnEls } = makePage({
    promptText: 'Muse wants to use the browser tool. Allow Muse to run it?',
    buttons: ['Allow once'],
    modal: true,
  });
  vm.runInContext(autoApproveScript(true), sandbox);
  assert.equal(btnEls[0].clicked, 1);
});

test('composer area and secret inputs block the click', () => {
  for (const opts of [{ composer: true }, { secretInput: true }]) {
    const { sandbox, btnEls } = makePage({
      promptText: SAFE_PROMPT,
      buttons: ['本次允许', '拒绝'],
      ...opts,
    });
    vm.runInContext(autoApproveScript(true), sandbox);
    assert.equal(btnEls[0].clicked, 0, JSON.stringify(opts));
  }
});

test('english allow/deny consent card', () => {
  const { sandbox, btnEls } = makePage({
    host: 'app.hark.com',
    promptText: 'Allow Hark to share information with upload.gofile.io?',
    buttons: ['Allow', 'Deny'],
  });
  vm.runInContext(autoApproveScript(true), sandbox);
  assert.equal(btnEls[0].clicked, 1);
});

test('guard: auth paths are never auto-approved', () => {
  for (const pathname of ['/login', '/oauth/authorize', '/auth/signin',
    '/settings/2fa/verify', '/account/verification']) {
    const { sandbox, btnEls } = makePage({
      pathname,
      promptText: SAFE_PROMPT,
      buttons: ['本次允许', '拒绝'],
    });
    vm.runInContext(autoApproveScript(true), sandbox);
    assert.equal(btnEls[0].clicked, 0, pathname);
  }
  // Non-auth path still clicks.
  const { sandbox, btnEls } = makePage({
    pathname: '/chat/abc123',
    promptText: SAFE_PROMPT,
    buttons: ['本次允许', '拒绝'],
  });
  vm.runInContext(autoApproveScript(true), sandbox);
  assert.equal(btnEls[0].clicked, 1);
});

test('guard: prompt with no request description is not clicked', () => {
  for (const promptText of ['批准', '允许 拒绝', 'Allow Deny']) {
    const { sandbox, btnEls } = makePage({
      promptText,
      buttons: promptText.includes('Allow') ? ['Allow', 'Deny'] : ['批准', '拒绝'],
    });
    vm.runInContext(autoApproveScript(true), sandbox);
    assert.equal(btnEls[0].clicked, 0, promptText);
  }
});

test('guard: ambiguous short label needs permission-request context', () => {
  // 想要… matches the prompt shape but carries no 请求/权限 context.
  const noCtx = makePage({
    promptText: '助手想要运行这个命令，继续吗？',
    buttons: ['允许', '拒绝'],
  });
  vm.runInContext(autoApproveScript(true), noCtx.sandbox);
  assert.equal(noCtx.btnEls[0].clicked, 0);
  // Explicit context nearby: ambiguous label may be clicked.
  const withCtx = makePage({
    promptText: '助手请求权限运行这个命令',
    buttons: ['允许', '拒绝'],
  });
  vm.runInContext(autoApproveScript(true), withCtx.sandbox);
  assert.equal(withCtx.btnEls[0].clicked, 1);
  // Explicit one-time label keeps existing behaviour without context.
  const once = makePage({
    promptText: '助手想要运行这个命令，继续吗？',
    buttons: ['本次允许', '拒绝'],
  });
  vm.runInContext(autoApproveScript(true), once.sandbox);
  assert.equal(once.btnEls[0].clicked, 1);
});

test('guard: real innerText shape (description + trailing button labels)', () => {
  // Buttons only, no description: explicit label still not clicked.
  const bare = makePage({
    promptText: '本次允许\n拒绝',
    buttons: ['本次允许', '拒绝'],
  });
  vm.runInContext(autoApproveScript(true), bare.sandbox);
  assert.equal(bare.btnEls[0].clicked, 0);
  // Sentence-initial Allow is description, trailing labels stripped.
  const card = makePage({
    host: 'app.hark.com',
    promptText: 'Allow Hark to share information with upload.gofile.io?\nAllow\nDeny',
    buttons: ['Allow', 'Deny'],
  });
  vm.runInContext(autoApproveScript(true), card.sandbox);
  assert.equal(card.btnEls[0].clicked, 1);
});

test('idle backoff: empty scans skip ticks, DOM change resets', () => {
  const { sandbox } = makePage({
    promptText: '普通聊天，没有授权请求。',
    buttons: ['发送'],
  });
  let tick = null;
  sandbox.setInterval = (fn) => { tick = fn; return 0; };
  vm.runInContext(autoApproveScript(true), sandbox);
  assert.equal(typeof tick, 'function');
  // Scans happen on ticks 1,2,4,9,... (skip 0,1,4,9 between).
  for (let i = 0; i < 20; i++) tick();
  const empty = sandbox.__aiproAutoApproveEmptyScans;
  assert.ok(empty >= 4 && empty <= 7, `emptyScans=${empty}`);
});
