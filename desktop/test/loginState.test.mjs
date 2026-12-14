import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canFetchProfile,
  classifyLogin,
  EMPTY_LOGIN_SIGNALS,
  isAppUrl,
  isHookValueFresh,
  isLoginUrl,
  nextProfileSyncState,
  PLATFORM_LOGIN_SPECS,
  profileRetryDelayMs,
  profileSyncStateLabel,
} from '../src/lib/loginState.ts';
import { PLATFORM_REGISTRY } from '../src/types.ts';

const sig = (patch) => ({ ...EMPTY_LOGIN_SIGNALS, ...patch });
const verdict = (platform, url, patch) =>
  classifyLogin(platform, url, sig(patch)).verdict;

test('login specs cover 20 AI + 6 social + custom (registry 27)', () => {
  assert.equal(PLATFORM_REGISTRY.length, 27);
  for (const def of PLATFORM_REGISTRY) {
    assert.ok(PLATFORM_LOGIN_SPECS[def.id], def.id);
  }
});

test('login URL / auth host is not_logged_in on every platform', () => {
  assert.equal(verdict('muse', 'https://muse.ai/login', {}), 'not_logged_in');
  assert.equal(verdict('chatgpt', 'https://auth.openai.com/authorize', { hasComposer: true }), 'not_logged_in');
  assert.equal(verdict('gemini', 'https://accounts.google.com/signin', {}), 'not_logged_in');
  assert.equal(verdict('deepseek', 'https://chat.deepseek.com/sign_in', {}), 'not_logged_in');
  assert.equal(verdict('copilot', 'https://login.microsoftonline.com/common/oauth2', {}), 'not_logged_in');
  assert.equal(verdict('wenxin', 'https://passport.baidu.com/v2/?login', {}), 'not_logged_in');
  assert.equal(verdict('yuanbao', 'https://open.weixin.qq.com/connect/qrconnect', {}), 'not_logged_in');
  assert.equal(isLoginUrl('claude', 'https://claude.ai/login'), true);
  assert.equal(isLoginUrl('claude', 'https://claude.ai/new'), false);
});

test('guest chat: composer + login CTA is NOT logged in (the bug)', () => {
  for (const [platform, url] of [
    ['chatgpt', 'https://chatgpt.com/'],
    ['doubao', 'https://www.doubao.com/chat'],
    ['kimi', 'https://kimi.moonshot.cn/'],
    ['perplexity', 'https://www.perplexity.ai/'],
    ['deepseek', 'https://chat.deepseek.com/'],
    ['metaai', 'https://www.meta.ai/'],
    ['hailuo', 'https://hailuoai.com/'],
    ['qianwen', 'https://www.qianwen.com/'],
  ]) {
    assert.equal(
      verdict(platform, url, { hasComposer: true, hasLoginCta: true }),
      'not_logged_in',
      platform
    );
  }
});

test('password login form / modal is not_logged_in even on app URL', () => {
  assert.equal(
    verdict('doubao', 'https://www.doubao.com/chat', {
      hasComposer: true, hasPasswordField: true, hasLoginForm: true,
    }),
    'not_logged_in'
  );
  assert.equal(
    verdict('hark', 'https://hark.com/', {
      hasPasswordField: true, hasLoginCta: true,
    }),
    'not_logged_in'
  );
});

test('logged in: user menu / platform signal / connected status', () => {
  assert.equal(verdict('chatgpt', 'https://chatgpt.com/c/123', { hasUserMenu: true, hasComposer: true }), 'logged_in');
  assert.equal(verdict('gemini', 'https://gemini.google.com/app', { hasPlatformSignal: true }), 'logged_in');
  assert.equal(verdict('muse', 'https://muse.ai/', { hasConnectedStatus: true }), 'logged_in');
  assert.equal(verdict('claude', 'https://claude.ai/new', { hasUserMenu: true }), 'logged_in');
  // stray login text does not veto a real user menu
  assert.equal(
    verdict('kimi', 'https://kimi.moonshot.cn/chat', { hasUserMenu: true, hasLoginCta: true }),
    'logged_in'
  );
});

test('logged in: composer on app URL with no login CTA', () => {
  for (const [platform, url] of [
    ['muse', 'https://muse.ai/'],
    ['hark', 'https://hark.com/chat'],
    ['claude', 'https://claude.ai/new'],
    ['gemini', 'https://gemini.google.com/app/abc'],
    ['deepseek', 'https://chat.deepseek.com/'],
    ['doubao', 'https://www.doubao.com/chat/123'],
    ['stepfun', 'https://chat.stepfun.com/chats/1'],
    ['xinghuo', 'https://xinghuo.xfyun.cn/desk'],
  ]) {
    assert.equal(verdict(platform, url, { hasComposer: true }), 'logged_in', platform);
  }
});

test('unknown: marketing page, avatar-only, composer off app URL', () => {
  assert.equal(verdict('claude', 'https://claude.ai/pricing', { hasComposer: true }), 'unknown');
  assert.equal(verdict('gemini', 'https://gemini.google.com/about', { hasComposer: true }), 'unknown');
  assert.equal(verdict('muse', 'https://muse.ai/', { hasAccountAvatar: true }), 'unknown');
  assert.equal(verdict('muse', 'https://muse.ai/', {}), 'unknown');
  assert.equal(verdict('muse', '', { hasComposer: true }), 'unknown');
  assert.equal(isAppUrl('gemini', 'https://gemini.google.com/app'), true);
  assert.equal(isAppUrl('gemini', 'https://gemini.google.com/about'), false);
});

test('state machine: happy path and login transition', () => {
  let s = 'unknown';
  s = nextProfileSyncState(s, 'check_started'); assert.equal(s, 'checking');
  s = nextProfileSyncState(s, 'not_logged_in'); assert.equal(s, 'not_logged_in');
  // login page -> app page navigation re-checks
  s = nextProfileSyncState(s, 'check_started'); assert.equal(s, 'checking');
  s = nextProfileSyncState(s, 'login_detected'); assert.equal(s, 'logged_in_syncing');
  assert.equal(canFetchProfile(s), true);
  s = nextProfileSyncState(s, 'sync_succeeded'); assert.equal(s, 'synced');
  // periodic refresh
  s = nextProfileSyncState(s, 'check_started'); assert.equal(s, 'checking');
  s = nextProfileSyncState(s, 'login_detected');
  s = nextProfileSyncState(s, 'sync_failed'); assert.equal(s, 'sync_failed');
  // manual retry from failed
  s = nextProfileSyncState(s, 'check_started'); assert.equal(s, 'checking');
});

test('state machine: fetch gate, logout, unknown, reset', () => {
  for (const s of ['unknown', 'checking', 'not_logged_in', 'synced', 'sync_failed']) {
    assert.equal(canFetchProfile(s), false, s);
  }
  // logout mid-sync -> not_logged_in, never sync_failed
  assert.equal(nextProfileSyncState('logged_in_syncing', 'not_logged_in'), 'not_logged_in');
  assert.equal(nextProfileSyncState('synced', 'not_logged_in'), 'not_logged_in');
  // ambiguous page -> back to unknown, not failed
  assert.equal(nextProfileSyncState('checking', 'verdict_unknown'), 'unknown');
  // cannot jump straight to fetching without checking
  assert.equal(nextProfileSyncState('unknown', 'login_detected'), 'unknown');
  assert.equal(nextProfileSyncState('not_logged_in', 'login_detected'), 'not_logged_in');
  assert.equal(nextProfileSyncState('synced', 'reset'), 'unknown');
});

test('retry backoff is increasing and capped', () => {
  const delays = [0, 1, 2, 3, 4, 5, 99].map(profileRetryDelayMs);
  for (let i = 1; i < 5; i++) assert.ok(delays[i] > delays[i - 1]);
  assert.equal(delays[6], delays[4]);
});

test('hook freshness: pre-login identity is never applied', () => {
  assert.equal(isHookValueFresh(1000, 2000), false); // collected before logout verdict
  assert.equal(isHookValueFresh(3000, 2000), true); // collected after login
  assert.equal(isHookValueFresh(undefined, 2000), false);
  assert.equal(isHookValueFresh(undefined, 0), true);
});

test('state labels', () => {
  assert.equal(profileSyncStateLabel('not_logged_in'), '未登录');
  assert.equal(profileSyncStateLabel('logged_in_syncing'), '正在同步形象…');
  assert.match(profileSyncStateLabel('sync_failed'), /保留原形象/);
});

import {
  isIdentityComplete,
  isPlaceholderAccountName,
  shouldAutoSyncIdentity,
} from '../src/lib/loginState.ts';

test('placeholder names: generated labels are not a synced identity', () => {
  for (const n of ['Muse 1', 'Muse', 'Muse账号2', 'Hark 1', '主力号', '账号 3', '']) {
    assert.equal(isPlaceholderAccountName(n), true, n);
  }
  for (const n of ['小明', 'Alice', 'Muse 粉丝']) {
    // 'Muse 粉丝' keeps the legacy Muse-prefix placeholder rule.
    assert.equal(isPlaceholderAccountName(n), n.startsWith('Muse '), n);
  }
});

test('identity complete only after a real fetch or full custom (name-refresh bug)', () => {
  // Imported/synced/typed name + avatar, never fetched after login:
  // must NOT short-circuit the first post-login fetch.
  const imported = { name: 'someone@example.com', avatarUrl: 'data:x' };
  assert.equal(isIdentityComplete(imported), false);
  assert.equal(shouldAutoSyncIdentity('muse', imported), true);
  // Fetched once: done.
  assert.equal(isIdentityComplete({ ...imported, profileSyncedAt: 123 }), true);
  // Recorded confidence per field also counts as fetched.
  assert.equal(isIdentityComplete({
    ...imported, profileNameConfidence: 80, profileAvatarConfidence: 80,
  }), true);
  assert.equal(isIdentityComplete({
    ...imported, profileNameConfidence: 80,
  }), false);
  // Fully custom: done, never overwritten.
  assert.equal(isIdentityComplete({
    name: '我的备注', customName: true,
    avatarUrl: 'data:y', customAvatar: true,
  }), true);
  // Custom name only: avatar still auto-fetches once.
  assert.equal(isIdentityComplete({
    name: '我的备注', customName: true,
  }), false);
  // Placeholder name never counts, even with a sync stamp.
  assert.equal(isIdentityComplete({
    name: 'Muse 1', avatarUrl: 'data:x', profileSyncedAt: 123,
  }), false);
});

test('auto identity sync is Muse-only, once', () => {
  const fresh = { name: 'Hark 1' };
  assert.equal(shouldAutoSyncIdentity('hark', fresh), false);
  assert.equal(shouldAutoSyncIdentity('chatgpt', fresh), false);
  assert.equal(shouldAutoSyncIdentity('muse', { name: 'Muse 1' }), true);
  assert.equal(shouldAutoSyncIdentity('muse', {
    name: '小明', avatarUrl: 'data:x', profileSyncedAt: 1,
  }), false);
});

test('social platforms: guest feed + login CTA is not logged in', () => {
  for (const [platform, url] of [
    ['tiktok', 'https://www.tiktok.com/'],
    ['instagram', 'https://www.instagram.com/'],
    ['facebook', 'https://www.facebook.com/'],
    ['x', 'https://x.com/explore'],
  ]) {
    assert.equal(
      verdict(platform, url, { hasComposer: true, hasLoginCta: true }),
      'not_logged_in', platform);
  }
});

test('social platforms: login URLs and logged-in signals', () => {
  assert.equal(isLoginUrl('instagram', 'https://www.instagram.com/accounts/login/'), true);
  assert.equal(isLoginUrl('x', 'https://x.com/i/flow/login'), true);
  assert.equal(isLoginUrl('facebook', 'https://www.facebook.com/login'), true);
  assert.equal(isLoginUrl('tiktok', 'https://www.tiktok.com/login'), true);
  assert.equal(verdict('whatsapp', 'https://web.whatsapp.com/',
    { hasPlatformSignal: true, hasComposer: true }), 'logged_in');
  assert.equal(verdict('telegram', 'https://web.telegram.org/a/',
    { hasPlatformSignal: true }), 'logged_in');
  assert.equal(verdict('x', 'https://x.com/home',
    { hasPlatformSignal: true, hasComposer: true }), 'logged_in');
  // QR-pairing pages: no signals yet -> unknown, never logged_in
  assert.equal(verdict('whatsapp', 'https://web.whatsapp.com/', {}), 'unknown');
  assert.equal(verdict('telegram', 'https://web.telegram.org/k/', {}), 'unknown');
});
