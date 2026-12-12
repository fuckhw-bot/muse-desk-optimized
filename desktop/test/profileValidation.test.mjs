import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  decideProfileUpdate,
  isFileOrAttachmentSignal,
  LEGACY_CONFIDENCE,
  scoreAvatarCandidate,
  validateAvatarImageDimensions,
  validateDisplayName,
} from '../src/lib/profileValidation.ts';
import { EXTRACT_PROFILE_SCRIPT } from '../src/lib/profileExtract.ts';
import {
  nextProfileSyncState,
  profileSyncStateLabel,
} from '../src/lib/loginState.ts';

// Fixtures mirror the signals the in-page extractor collects. The first
// two are the reported regression: an "MD" markdown-file icon became the
// avatar and the chat title "聊天页加载反馈" became the account name,
// overwriting a previously correct avatar/name.

const mdIconCandidate = {
  source: 'generic-chrome',
  src: 'https://muse.ai/assets/file-icons/md.svg',
  alt: 'MD',
  ariaLabel: '',
  className: 'file-icon attachment-thumb',
  contextText: 'notes.md 12 KB',
  width: 40,
  height: 40,
  naturalWidth: 40,
  naturalHeight: 40,
  circular: true,
  inSidebar: true,
  inConversationList: true,
};

const realMuseAvatar = {
  source: 'profile-card',
  src: 'https://cdn.muse.ai/users/u123/avatar.jpg',
  alt: '5',
  className: 'profile-avatar',
  width: 96,
  height: 96,
  naturalWidth: 256,
  naturalHeight: 256,
  circular: true,
};

test('regression: MD markdown file icon is rejected as avatar', () => {
  const scored = scoreAvatarCandidate(mdIconCandidate);
  assert.equal(scored.accepted, false);
  assert.ok(scored.rejectReason);
  // Even dressed up as a profile-card candidate it must not pass.
  assert.equal(
    scoreAvatarCandidate({ ...mdIconCandidate, source: 'profile-card', inConversationList: false }).accepted,
    false
  );
  // Each signal alone is enough to reject.
  for (const patch of [
    { src: 'https://x.example/icons/md.png', alt: '', className: '', contextText: '', inConversationList: false },
    { src: 'https://x.example/img/1.png', alt: 'MD', className: '', contextText: '', inConversationList: false },
    { src: 'https://x.example/img/1.png', alt: '', className: 'attachment-icon', contextText: '', inConversationList: false },
    { src: 'https://x.example/img/1.png', alt: '', className: '', contextText: 'report.md', inConversationList: false },
    { src: 'https://x.example/attachments/abc.png', alt: '', className: '', contextText: '', inConversationList: false },
  ]) {
    assert.equal(scoreAvatarCandidate({ ...mdIconCandidate, ...patch }).accepted, false, JSON.stringify(patch));
  }
});

test('file/attachment glyphs for common types are rejected', () => {
  for (const ext of ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'zip', 'txt', 'csv', 'mp4']) {
    const candidate = {
      source: 'header',
      src: `https://cdn.example.com/assets/icon-${ext}.svg`,
      alt: ext.toUpperCase(),
      width: 48, height: 48, circular: true, inChrome: true,
    };
    assert.equal(scoreAvatarCandidate(candidate).accepted, false, ext);
    assert.equal(isFileOrAttachmentSignal(candidate), true, ext);
  }
  // Image-file glyph / document URL / attachment context.
  assert.equal(scoreAvatarCandidate({
    source: 'generic-chrome', src: 'https://x.example/icons/png.svg', alt: 'PNG',
    width: 40, height: 40, circular: true,
  }).accepted, false);
  assert.equal(scoreAvatarCandidate({
    source: 'api-hook', src: 'https://x.example/files/report.pdf',
  }).accepted, false);
  assert.equal(scoreAvatarCandidate({
    ...realMuseAvatar, inAttachment: true,
  }).rejectReason, 'attachment-context');
});

test('regression: chat title is rejected as display name from every source', () => {
  for (const source of ['conversation-title', 'page-title', 'heading', 'message-text', 'generic-label', 'unknown']) {
    assert.equal(validateDisplayName('聊天页加载反馈', source).accepted, false, source);
  }
  // Even if a chat title leaks into a profile-ish source, the UI-phrase
  // sanity check rejects it.
  for (const source of ['profile-card', 'near-avatar', 'user-menu-label', 'api-display-name']) {
    const v = validateDisplayName('聊天页加载反馈', source);
    assert.equal(v.accepted, false, source);
    assert.equal(v.rejectReason, 'ui-label-name', source);
  }
});

test('real profile avatar/name are accepted with high confidence', () => {
  const avatar = scoreAvatarCandidate(realMuseAvatar);
  assert.equal(avatar.accepted, true);
  assert.ok(avatar.confidence >= 85, String(avatar.confidence));

  // The reported account is literally named "5".
  const digitName = validateDisplayName('5', 'profile-card');
  assert.equal(digitName.accepted, true);
  assert.ok(digitName.confidence >= 80);
  assert.equal(validateDisplayName('张三', 'profile-card').accepted, true);
  assert.equal(validateDisplayName('Ada Lovelace', 'api-display-name').accepted, true);
  assert.equal(validateDisplayName('小明', 'user-menu-label').accepted, true);
  // "profile-card" / "profile-icon" contain "file-card" / "file-icon" as
  // substrings; they are profile signals, not file glyphs.
  assert.equal(scoreAvatarCandidate({
    ...realMuseAvatar, className: 'profile-card-avatar profile-icon',
  }).accepted, true);
});

test('placeholder / tiny / non-square / message-content images rejected', () => {
  const cases = [
    [{ ...realMuseAvatar, src: 'https://x.example/default-avatar.png', alt: 'default avatar' }, 'placeholder-avatar'],
    [{ ...realMuseAvatar, src: 'https://x.example/guest-user.png' }, 'placeholder-avatar'],
    [{ ...realMuseAvatar, width: 16, height: 16 }, 'tiny-image'],
    [{ ...realMuseAvatar, naturalWidth: 16, naturalHeight: 16 }, 'tiny-image'],
    [{ ...realMuseAvatar, width: 96, height: 40 }, 'non-square-image'],
    [{ ...realMuseAvatar, naturalWidth: 640, naturalHeight: 200 }, 'non-square-image'],
    [{ ...realMuseAvatar, inMessageContent: true }, 'message-content'],
    [{ ...realMuseAvatar, inConversationList: true }, 'conversation-list'],
    [{ ...realMuseAvatar, src: 'https://x.example/logo.png', alt: 'site logo' }, 'brand-or-logo'],
    [{ ...realMuseAvatar, src: 'data:image/svg+xml;base64,PHN2Zz4=' }, 'svg-glyph'],
    [{ ...realMuseAvatar, width: 400, height: 400 }, 'oversized-image'],
  ];
  for (const [candidate, reason] of cases) {
    const scored = scoreAvatarCandidate(candidate);
    assert.equal(scored.accepted, false, reason);
    assert.equal(scored.rejectReason, reason);
  }
  assert.equal(validateAvatarImageDimensions(16, 16).accepted, false);
  assert.equal(validateAvatarImageDimensions(800, 200).accepted, false);
  assert.equal(validateAvatarImageDimensions(256, 256).accepted, true);
  assert.equal(validateAvatarImageDimensions(0, 0).accepted, false);
});

test('other platforms: user-menu / sidebar-footer avatars accepted, generic capped', () => {
  // ChatGPT accounts-profile button, Gemini Google-account image, Copilot.
  const chatgpt = scoreAvatarCandidate({
    source: 'user-menu', src: 'https://cdn.example.com/avatar/u1.png',
    alt: 'Profile image', className: 'avatar', width: 32, height: 32,
    naturalWidth: 96, naturalHeight: 96, circular: true, inChrome: true,
  });
  assert.equal(chatgpt.accepted, true);
  assert.ok(chatgpt.confidence >= 90);

  const gemini = scoreAvatarCandidate({
    source: 'user-menu', src: 'https://lh3.googleusercontent.com/a/abc=s64',
    alt: 'Google Account: 张三', width: 32, height: 32,
    naturalWidth: 64, naturalHeight: 64, circular: true, inChrome: true,
  });
  assert.equal(gemini.accepted, true);

  // DeepSeek/Kimi-style sidebar footer avatar with no alt text.
  const footer = scoreAvatarCandidate({
    source: 'sidebar-footer', src: 'https://cdn.example.com/u/avatar.webp',
    alt: '', width: 36, height: 36, naturalWidth: 72, naturalHeight: 72,
    circular: true, inSidebar: true,
  });
  assert.equal(footer.accepted, true);
  assert.ok(footer.confidence > LEGACY_CONFIDENCE, String(footer.confidence));

  // A generic circular header image may seed an empty cache but is capped
  // below the legacy-cache confidence so it can never clobber one.
  const generic = scoreAvatarCandidate({
    source: 'generic-chrome', src: 'https://cdn.example.com/img/9.jpg',
    alt: '', width: 40, height: 40, naturalWidth: 80, naturalHeight: 80,
    circular: true, inChrome: true,
  });
  assert.equal(generic.accepted, true);
  assert.ok(generic.confidence < LEGACY_CONFIDENCE, String(generic.confidence));

  // Size-variant filename "avatar-md.png" is a real avatar, not an MD glyph.
  const sizeVariant = scoreAvatarCandidate({
    source: 'header', src: 'https://cdn.example.com/avatar-md.png',
    alt: 'avatar', width: 40, height: 40, naturalWidth: 80, naturalHeight: 80,
    circular: true, inChrome: true,
  });
  assert.equal(sizeVariant.accepted, true);
});

test('name sanity: long / sentence / UI label / email / filename rejected', () => {
  for (const [name, source] of [
    ['这是一个非常非常长的聊天对话标题啊', 'profile-card'],
    ['帮我总结一下这篇文档，谢谢', 'near-avatar'],
    ['New chat', 'near-avatar'],
    ['设置', 'user-menu-label'],
    ['user@example.com', 'api-display-name'],
    ['notes.md', 'profile-card'],
    ['13800138000', 'api-display-name'],
    ['https://example.com/me', 'api-display-name'],
    ['Pro', 'near-avatar'],
    ['', 'profile-card'],
  ]) {
    assert.equal(validateDisplayName(name, source).accepted, false, name);
  }
});

test('weak candidate never overwrites a good cache (avatar and name)', () => {
  const existing = {
    name: '5', nameConfidence: 88,
    avatarUrl: 'data:image/jpeg;base64,GOOD', avatarConfidence: 92,
  };
  const weak = decideProfileUpdate(existing, {
    name: '聊天页加载反馈', nameConfidence: 66,
    avatarUrl: 'data:image/jpeg;base64,MDICON', avatarConfidence: 66,
  });
  assert.equal(weak.applyName, false);
  assert.equal(weak.applyAvatar, false);
  assert.equal(weak.uncertain, true);

  // Legacy cache without persisted confidence is still protected from a
  // generic candidate, but a real profile candidate can replace it (this
  // is how an already-corrupted cache heals).
  const legacy = { name: '5', avatarUrl: 'data:image/jpeg;base64,OLD' };
  assert.equal(decideProfileUpdate(legacy, {
    avatarUrl: 'data:image/jpeg;base64,GENERIC', avatarConfidence: 69,
  }).applyAvatar, false);
  const healed = decideProfileUpdate(legacy, {
    name: '5', nameConfidence: 88,
    avatarUrl: 'data:image/jpeg;base64,REAL', avatarConfidence: 92,
  });
  assert.equal(healed.applyAvatar, true);
  assert.equal(healed.applyName, true);
  assert.equal(healed.avatarConfidence, 92);

  // Equal confidence may refresh (avatar changed on the platform).
  assert.equal(decideProfileUpdate(existing, {
    avatarUrl: 'data:image/jpeg;base64,NEW', avatarConfidence: 92,
  }).applyAvatar, true);

  // Placeholder name / empty avatar: accepted candidate applies.
  const fresh = decideProfileUpdate(
    { name: 'Muse 1', nameIsPlaceholder: true },
    { name: '张三', nameConfidence: 66, avatarUrl: 'data:x', avatarConfidence: 66 }
  );
  assert.equal(fresh.applyName, true);
  assert.equal(fresh.applyAvatar, true);

  // Below-minimum candidate does not even seed an empty cache.
  const tooWeak = decideProfileUpdate({}, {
    name: '张三', nameConfidence: 44, avatarUrl: 'data:x', avatarConfidence: 50,
  });
  assert.equal(tooWeak.applyName, false);
  assert.equal(tooWeak.applyAvatar, false);
  assert.equal(tooWeak.uncertain, true);
});

test('custom name/avatar protected; force discards custom but not validation', () => {
  const existing = {
    name: '我的备注名', customName: true,
    avatarUrl: 'data:custom', customAvatar: true,
  };
  const candidate = {
    name: '张三', nameConfidence: 88,
    avatarUrl: 'data:real', avatarConfidence: 92,
  };
  const normal = decideProfileUpdate(existing, candidate);
  assert.equal(normal.applyName, false);
  assert.equal(normal.applyAvatar, false);
  assert.equal(normal.uncertain, false); // user choice, not uncertainty

  const forced = decideProfileUpdate(existing, candidate, { force: true });
  assert.equal(forced.applyName, true);
  assert.equal(forced.applyAvatar, true);

  // Force never installs a below-minimum (unvalidated) candidate.
  const forcedWeak = decideProfileUpdate(
    { name: '5', nameConfidence: 88, avatarUrl: 'data:good', avatarConfidence: 92 },
    { name: 'x', nameConfidence: 10, avatarUrl: 'data:md', avatarConfidence: 10 },
    { force: true }
  );
  assert.equal(forcedWeak.applyName, false);
  assert.equal(forcedWeak.applyAvatar, false);
});

test('sync_uncertain state: reachable, labelled, re-checkable', () => {
  let s = 'unknown';
  s = nextProfileSyncState(s, 'check_started'); assert.equal(s, 'checking');
  s = nextProfileSyncState(s, 'login_detected'); assert.equal(s, 'logged_in_syncing');
  s = nextProfileSyncState(s, 'sync_uncertain'); assert.equal(s, 'sync_uncertain');
  assert.match(profileSyncStateLabel('sync_uncertain'), /保留原形象/);
  s = nextProfileSyncState(s, 'check_started'); assert.equal(s, 'checking');
  s = nextProfileSyncState(s, 'login_detected');
  s = nextProfileSyncState(s, 'sync_succeeded'); assert.equal(s, 'synced');
  assert.equal(nextProfileSyncState('sync_uncertain', 'not_logged_in'), 'not_logged_in');
});

test('extractor script: context guards present, no generic-label names', () => {
  // Message / attachment / conversation ancestry is collected as signals.
  for (const token of ['inMessageContent', 'inAttachment', 'inConversationList',
    'MESSAGE_SEL', 'ATTACHMENT_SEL', 'CONVERSATION_SEL']) {
    assert.ok(EXTRACT_PROFILE_SCRIPT.includes(token), token);
  }
  // Headings and links (chat titles) are excluded from name candidates.
  assert.ok(EXTRACT_PROFILE_SCRIPT.includes('[role="heading"]'));
  // The old bug: name from arbitrary chrome aria-label/title. The script
  // must never emit a generic-label name candidate.
  assert.ok(!EXTRACT_PROFILE_SCRIPT.includes('generic-label'));
  assert.ok(!EXTRACT_PROFILE_SCRIPT.includes('conversation-title'));
  // Page title is only used to EXCLUDE matching text.
  assert.ok(EXTRACT_PROFILE_SCRIPT.includes('looksLikePageTitle'));
});

test('identity hook only collects from identity endpoints', () => {
  const hook = readFileSync(
    new URL('../electron/profileHookPreload.ts', import.meta.url), 'utf8'
  );
  assert.ok(hook.includes('IDENTITY_URL'));
  assert.ok(hook.includes('BAD_AVATAR'));
  assert.ok(hook.includes('isIdentityUrl'));
});
