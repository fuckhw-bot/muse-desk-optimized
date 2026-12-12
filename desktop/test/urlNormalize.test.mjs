import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeAccountUrl } from '../src/lib/urlNormalize.ts';

test('normalizeAccountUrl', () => {
  assert.equal(normalizeAccountUrl(''), 'https://muse.ai');
  assert.equal(normalizeAccountUrl('https://claude.ai/chat'), 'https://claude.ai/chat');
  assert.equal(normalizeAccountUrl('claude.ai'), 'https://claude.ai');
  assert.equal(normalizeAccountUrl('//example.com/x'), 'https://example.com/x');
  assert.equal(normalizeAccountUrl('localhost:3000/app'), 'http://localhost:3000/app');
  assert.equal(normalizeAccountUrl('127.0.0.1:8080'), 'http://127.0.0.1:8080');
  assert.equal(normalizeAccountUrl('192.168.1.10:5000'), 'http://192.168.1.10:5000');
  assert.equal(normalizeAccountUrl('nas.example.com:8443/ui'), 'https://nas.example.com:8443/ui');
  assert.equal(normalizeAccountUrl('file:///etc/passwd'), 'https://muse.ai');
  assert.equal(normalizeAccountUrl('javascript:alert(1)'), 'https://muse.ai');
  assert.match(normalizeAccountUrl('hello world'), /google\.com\/search/);
  assert.equal(normalizeAccountUrl('https://gemini.google.com'), 'https://gemini.google.com/app');
});
