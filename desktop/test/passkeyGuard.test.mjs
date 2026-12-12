import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { PASSKEY_GUARD_SCRIPT } from '../src/lib/passkeyGuard.ts';

/** Run the guard in a fake page world; returns handles + call log. */
function makePage({ withCredentials = true, withCaps = true } = {}) {
  const calls = [];
  const credentials = withCredentials
    ? {
        get(options) {
          calls.push(['get', options]);
          return Promise.resolve({ type: 'public-key', explicit: true });
        },
        create(options) {
          calls.push(['create', options]);
          return Promise.resolve({ type: 'public-key', created: true });
        },
      }
    : undefined;
  const PublicKeyCredential = function PublicKeyCredential() {};
  PublicKeyCredential.isConditionalMediationAvailable = () =>
    Promise.resolve(true);
  PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable = () =>
    Promise.resolve(true);
  if (withCaps) {
    PublicKeyCredential.getClientCapabilities = () =>
      Promise.resolve({ conditionalGet: true, conditionalCreate: true, hybridTransport: true });
  }
  const sandbox = {
    console,
    DOMException,
    navigator: { credentials },
    PublicKeyCredential,
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(PASSKEY_GUARD_SCRIPT, sandbox);
  return { sandbox, credentials, PublicKeyCredential, calls };
}

const CONDITIONAL_GET = { mediation: 'conditional', publicKey: { challenge: new Uint8Array(4) } };

test('conditional-mediation get is rejected without reaching the OS', async () => {
  const { credentials, calls } = makePage();
  await assert.rejects(credentials.get(CONDITIONAL_GET), (err) => {
    assert.equal(err.name, 'NotAllowedError');
    return true;
  });
  assert.deepEqual(calls, []); // native get never invoked => no dialog
});

test('conditional create (automatic passkey upgrade) is rejected too', async () => {
  const { credentials, calls } = makePage();
  await assert.rejects(
    credentials.create({ mediation: 'conditional', publicKey: {} }),
    (err) => err.name === 'NotAllowedError'
  );
  assert.deepEqual(calls, []);
});

test('explicit user-initiated passkey get/create pass through untouched', async () => {
  const { credentials, calls } = makePage();
  for (const mediation of [undefined, 'optional', 'required', 'silent']) {
    const opts = { mediation, publicKey: { challenge: new Uint8Array(4) } };
    const res = await credentials.get(opts);
    assert.equal(res.explicit, true);
    assert.equal(calls.at(-1)[1], opts); // same options object, unmodified
  }
  const created = await credentials.create({ publicKey: {} });
  assert.equal(created.created, true);
});

test('non-publicKey conditional requests (password/federated) pass through', async () => {
  const { credentials, calls } = makePage();
  const res = await credentials.get({ mediation: 'conditional', password: true });
  assert.equal(res.explicit, true);
  assert.equal(calls.length, 1);
});

test('conditional mediation reports unavailable; explicit capability kept', async () => {
  const { PublicKeyCredential } = makePage();
  assert.equal(await PublicKeyCredential.isConditionalMediationAvailable(), false);
  // Sites must still offer the explicit "sign in with a passkey" button.
  assert.equal(
    await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(),
    true
  );
  const caps = await PublicKeyCredential.getClientCapabilities();
  assert.equal(caps.conditionalGet, false);
  assert.equal(caps.conditionalCreate, false);
  assert.equal(caps.hybridTransport, true); // other capabilities untouched
});

test('guard is idempotent and tolerates missing APIs', async () => {
  const { sandbox, credentials } = makePage({ withCaps: false });
  vm.runInContext(PASSKEY_GUARD_SCRIPT, sandbox); // second injection: no-op
  await assert.rejects(credentials.get(CONDITIONAL_GET), (e) => e.name === 'NotAllowedError');
  assert.equal((await credentials.get({ publicKey: {} })).explicit, true);

  const bare = makePage({ withCredentials: false });
  assert.equal(bare.sandbox.__aiproPasskeyGuarded, true); // ran, did not throw
});
