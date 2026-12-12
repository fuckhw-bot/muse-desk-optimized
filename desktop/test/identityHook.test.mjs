import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync, readdirSync } from 'node:fs';
import { IDENTITY_HOOK_SCRIPT } from '../src/lib/identityHook.ts';
import { PASSKEY_GUARD_SCRIPT } from '../src/lib/passkeyGuard.ts';
import { QUOTA_PROBE_SCRIPT } from '../src/lib/quota.ts';

/**
 * Regression: IDENTITY_HOOK_SCRIPT once contained TypeScript syntax
 * (`(globalThis as any).location`) inside the template string, so the
 * page threw SyntaxError and the identity hook never installed.
 * Every injected page script must parse as plain JavaScript.
 */
test('identity hook script parses as plain JS (no TS syntax)', () => {
  assert.doesNotMatch(IDENTITY_HOOK_SCRIPT, /\bas\s+(any|unknown|string|number|boolean)\b/);
  new vm.Script(IDENTITY_HOOK_SCRIPT); // throws SyntaxError if invalid
  new vm.Script(PASSKEY_GUARD_SCRIPT);
  new vm.Script(QUOTA_PROBE_SCRIPT);
});

function makePage(hostname = 'claude.ai') {
  const sandbox = {
    console,
    location: { hostname },
    fetch: () => Promise.resolve({ clone: () => ({ text: () => Promise.resolve('') }) }),
    XMLHttpRequest: function XMLHttpRequest() {},
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.XMLHttpRequest.prototype.open = function () {};
  sandbox.XMLHttpRequest.prototype.send = function () {};
  sandbox.XMLHttpRequest.prototype.addEventListener = function () {};
  vm.createContext(sandbox);
  vm.runInContext(IDENTITY_HOOK_SCRIPT, sandbox);
  return sandbox;
}

test('identity hook installs and collects from identity endpoints only', async () => {
  const page = makePage();
  assert.equal(page.__aiproHooked, true);

  const payload = JSON.stringify({
    avatar_url: 'https://cdn.example.com/u/1.png',
    display_name: 'Alice',
  });
  // Wrapped fetch collects from an identity endpoint:
  const sandbox = {
    console,
    location: { hostname: 'claude.ai' },
    fetch: () =>
      Promise.resolve({ clone: () => ({ text: () => Promise.resolve(payload) }) }),
    XMLHttpRequest: function XMLHttpRequest() {},
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.XMLHttpRequest.prototype.open = function () {};
  sandbox.XMLHttpRequest.prototype.send = function () {};
  sandbox.XMLHttpRequest.prototype.addEventListener = function () {};
  vm.createContext(sandbox);
  vm.runInContext(IDENTITY_HOOK_SCRIPT, sandbox);
  await sandbox.fetch('https://claude.ai/api/account/profile');
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(sandbox.__aiproAvatar, 'https://cdn.example.com/u/1.png');
  assert.equal(sandbox.__aiproName, 'Alice');
  assert.equal(typeof sandbox.__aiproIdentityAt, 'number');

  // Non-identity endpoint: nothing collected.
  const sandbox2 = { ...sandbox, __aiproAvatar: undefined, __aiproName: undefined };
  sandbox2.window = sandbox2;
  sandbox2.globalThis = sandbox2;
  sandbox2.__aiproHooked = false;
  vm.createContext(sandbox2);
  vm.runInContext(IDENTITY_HOOK_SCRIPT, sandbox2);
  await sandbox2.fetch('https://claude.ai/api/conversations/123/messages');
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(sandbox2.__aiproAvatar, undefined);
});

test('identity hook does not install on verification hosts', () => {
  const page = makePage('challenges.cloudflare.com');
  assert.equal(page.__aiproHooked, undefined);
});

/**
 * Guard rail for every page-injected script literal in electron/ and
 * src/lib/: template literals that look like page scripts must not
 * contain TS-only syntax. (Full parse is only possible for exported
 * constants; this scan catches the `as any` class anywhere.)
 */
test('no TS syntax inside injected page-script template literals', () => {
  const dirs = ['electron', 'src/lib'];
  const offenders = [];
  for (const dir of dirs) {
    for (const name of readdirSync(new URL(`../${dir}`, import.meta.url))) {
      if (!name.endsWith('.ts')) continue;
      const src = readFileSync(new URL(`../${dir}/${name}`, import.meta.url), 'utf8');
      for (const m of src.matchAll(/`(?:\\.|[^`\\])*`/gs)) {
        const body = m[0];
        const looksLikePageScript =
          /\(\(\)\s*=>|\(function|executeJavaScript|_SCRIPT\s*=/.test(body) ||
          /document\.|window\.|navigator\./.test(body);
        if (!looksLikePageScript) continue;
        if (/\bas\s+(any|unknown)\b/.test(body)) {
          offenders.push(`${dir}/${name}: ${body.slice(0, 80)}…`);
        }
      }
    }
  }
  assert.deepEqual(offenders, []);
});
