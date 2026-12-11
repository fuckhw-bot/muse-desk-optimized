import test from 'node:test';
import assert from 'node:assert/strict';
import { encryptConfigJson, decryptConfigJson } from '../electron/configCrypto.ts';

test('encrypted config roundtrip', () => {
  const plain = JSON.stringify({ accounts: [{ name: 'Muse 1' }] });
  const env = encryptConfigJson(plain, 'correct horse battery');
  assert.notEqual(env, plain);
  assert.equal(decryptConfigJson(env, 'correct horse battery'), plain);
});
test('wrong password rejected', () => {
  const env = encryptConfigJson('{}', 'correct horse battery');
  assert.throws(() => decryptConfigJson(env, 'wrong password!!'));
});
test('short password rejected', () => {
  assert.throws(() => encryptConfigJson('{}', 'short'));
});
test('tampered envelope rejected', () => {
  const env = JSON.parse(encryptConfigJson('{"a":1}', 'correct horse battery'));
  env.data = Buffer.from('tampered').toString('base64');
  assert.throws(() => decryptConfigJson(JSON.stringify(env), 'correct horse battery'));
});
