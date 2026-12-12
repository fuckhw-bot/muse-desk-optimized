// End-to-end extractor regression with a minimal fake DOM: a Muse chat
// page containing a sidebar conversation link with an "MD" file icon and
// the chat title "聊天页加载反馈", a message attachment, a header chat
// title, and the real profile card. Only the real avatar/name may pass
// validation. (Selector engine covers just what the script uses.)
// Minimal fake DOM to run EXTRACT_PROFILE_SCRIPT against a simulated
// Muse chat page containing the regression elements.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EXTRACT_PROFILE_SCRIPT } from '../src/lib/profileExtract.ts';
import { scoreAvatarCandidate, validateDisplayName } from '../src/lib/profileValidation.ts';

class TextNode { constructor(text, parent) { this.nodeValue = text; this.parentElement = parent; } }
class El {
  constructor(tag, attrs = {}, rect = {}, children = []) {
    this.tagName = tag.toUpperCase();
    this.attrs = attrs;
    this.className = attrs.class || '';
    this.alt = attrs.alt || '';
    this.rect = { left: 0, top: 0, width: 100, height: 20, ...rect };
    this.rect.right = this.rect.left + this.rect.width;
    this.rect.bottom = this.rect.top + this.rect.height;
    this.children = [];
    this.parentElement = null;
    this.style = {};
    for (const c of children) this.append(c);
    if (attrs.text) this.append(new TextNode(attrs.text, this));
    if (tag === 'img') { this.currentSrc = attrs.src || ''; this.complete = true; this.naturalWidth = attrs.nw || 128; this.naturalHeight = attrs.nh || 128; }
  }
  append(c) { if (c instanceof El) c.parentElement = this; else c.parentElement = this; this.children.push(c); return c; }
  getAttribute(n) { return n === 'class' ? (this.className || null) : (this.attrs[n] ?? null); }
  getBoundingClientRect() { return this.rect; }
  get textContent() { return this.children.map(c => c instanceof TextNode ? c.nodeValue : c.textContent).join(' '); }
  descendants(out = []) { for (const c of this.children) if (c instanceof El) { out.push(c); c.descendants(out); } return out; }
  querySelectorAll(sel) { return this.descendants().filter(el => matches(el, sel)); }
  closest(sel) { let cur = this; while (cur) { if (matches(cur, sel)) return cur; cur = cur.parentElement; } return null; }
}
function splitSel(sel) {
  const parts = []; let depth = 0, cur = '', inQ = false;
  for (const ch of sel) {
    if (ch === '"') inQ = !inQ;
    if (!inQ && ch === '[') depth++;
    if (!inQ && ch === ']') depth--;
    if (ch === ',' && depth === 0 && !inQ) { parts.push(cur.trim()); cur = ''; } else cur += ch;
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}
function matches(el, sel) {
  return splitSel(sel).some(part => {
    let rest = part;
    const tagM = rest.match(/^[a-zA-Z][\w-]*/);
    if (tagM) { if (el.tagName !== tagM[0].toUpperCase()) return false; rest = rest.slice(tagM[0].length); }
    const attrRe = /\[([\w-]+)(?:([*^$]?=)"([^"]*)"( i)?)?\]/g;
    let m;
    while ((m = attrRe.exec(rest))) {
      if (!m[2]) { if (!(m[1] in el.attrs)) return false; continue; }
      const val = m[1] === 'class' ? el.className : (el.attrs[m[1]] ?? '');
      const hay = m[4] ? String(val).toLowerCase() : String(val);
      const needle = m[4] ? m[3].toLowerCase() : m[3];
      const ok = m[2] === '*=' ? hay.includes(needle) : m[2] === '^=' ? hay.startsWith(needle) : m[2] === '$=' ? hay.endsWith(needle) : hay === needle;
      if (!ok) return false;
    }
    rest = rest.replace(attrRe, '');
    const classRe = /\.([\w-]+)/g;
    while ((m = classRe.exec(rest))) if (!el.className.split(/\s+/).includes(m[1])) return false;
    return true;
  });
}

const R = (left, top, width, height) => ({ left, top, width, height });
// Sidebar conversation list: MD icon + chat title link (the regression)
const convLink = new El('a', { href: '/chat/abc123', 'aria-label': '聊天页加载反馈', title: '聊天页加载反馈' }, R(0, 100, 260, 48), [
  new El('img', { src: 'https://muse.ai/assets/file-icons/md.svg', alt: 'MD', class: 'file-icon', nw: 40, nh: 40 }, R(12, 104, 40, 40)),
  new El('span', { text: '聊天页加载反馈' }, R(60, 112, 140, 20)),
]);
const sidebar = new El('aside', {}, R(0, 0, 280, 800), [convLink]);
// Header chat title
const header = new El('header', {}, R(280, 0, 900, 56), [
  new El('h1', { text: '聊天页加载反馈' }, R(640, 14, 200, 28)),
]);
// Message area with attachment MD card
const message = new El('article', { class: 'markdown message-content' }, R(320, 80, 700, 300), [
  new El('div', { class: 'attachment file-card' }, R(340, 120, 240, 56), [
    new El('img', { src: 'https://cdn.example.com/icons/md.png', alt: 'MD', nw: 48, nh: 48 }, R(348, 124, 48, 48)),
    new El('span', { text: 'notes.md' }, R(404, 134, 100, 20)),
  ]),
  new El('p', { text: '这是消息正文，不是账号名' }, R(340, 200, 400, 20)),
]);
// Muse profile card: real avatar + name + 已连接
const profileCard = new El('section', { class: 'profile-card' }, R(1040, 80, 300, 260), [
  new El('img', { src: 'https://cdn.muse.ai/users/u1/avatar.jpg', alt: '5', class: 'profile-avatar' }, R(1140, 100, 96, 96)),
  new El('div', { text: '5' }, R(1170, 204, 40, 24)),
  new El('div', { text: '已连接' }, R(1160, 236, 60, 20)),
]);
const composer = new El('textarea', { placeholder: '发送消息' }, R(340, 700, 700, 60));
const body = new El('body', {}, R(0, 0, 1400, 800), [sidebar, header, message, profileCard, composer]);

globalThis.window = {
  innerWidth: 1400, innerHeight: 800,
  location: { href: 'https://muse.ai/chat/abc123' },
  getComputedStyle: (el) => ({
    display: 'block', visibility: 'visible', opacity: '1',
    borderRadius: el.className.includes('avatar') || el.className.includes('file-icon') ? '50%' : '8px',
    backgroundImage: 'none',
  }),
};
globalThis.document = {
  body, title: '聊天页加载反馈 - Muse',
  querySelectorAll: (sel) => body.querySelectorAll(sel),
  createTreeWalker: (root) => {
    const texts = [];
    const walk = (el) => { for (const c of el.children) { if (c instanceof TextNode) texts.push(c); else walk(c); } };
    walk(root);
    let i = 0;
    return { nextNode: () => texts[i++] || null };
  },
  createRange: () => ({ node: null, selectNodeContents(n) { this.node = n; }, getBoundingClientRect() { return this.node.parentElement.rect; } }),
  createElement: (tag) => ({
    tagName: tag.toUpperCase(), width: 0, height: 0,
    getContext: () => ({ drawImage() {} }),
    toDataURL: () => 'data:image/jpeg;base64,FAKE',
  }),
};
globalThis.NodeFilter = { SHOW_TEXT: 4 };

test('extractor on Muse chat page: MD icon + chat title never win', () => {
const result = eval(EXTRACT_PROFILE_SCRIPT);
const acceptedAvatars = result.avatarCandidates.filter(c => scoreAvatarCandidate(c).accepted);
  const acceptedNames = result.nameCandidates.filter(n => validateDisplayName(n.text, n.source).accepted);
  assert.equal(acceptedAvatars.length, 1);
  assert.ok(acceptedAvatars[0].src.includes('avatar.jpg'));
  assert.ok(acceptedNames.length >= 1);
  assert.ok(acceptedNames.every(n => n.text === '5'));
  assert.ok(!result.nameCandidates.some(n => n.text === '聊天页加载反馈'));
  const md = result.avatarCandidates.find(c => c.src.includes('md.svg'));
  assert.ok(md && md.inConversationList);
  assert.equal(scoreAvatarCandidate(md).accepted, false);
});
