import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');

test('glass tokens exist in both themes, alpha keeps text AA', () => {
  const glass = [...css.matchAll(/--wf-glass:\s*rgba\(([^)]+)\)/g)];
  assert.equal(glass.length, 2); // light + dark
  for (const [, rgba] of glass) {
    const alpha = Number(rgba.split(',').at(-1));
    assert.ok(alpha >= 0.86, `glass alpha ${alpha} too clear for AA text`);
  }
  assert.match(css, /--wf-glass-border:/);
  assert.match(css, /--wf-glass-shadow:[\s\S]*?inset 0 1px 0/); // specular rim
});

test('floating panels are glass; in-flow surfaces stay opaque', () => {
  assert.match(css, /div\.wf-modal-pop, div\.wf-menu-pop \{[^}]*backdrop-filter: blur\(18px\) saturate\(1\.4\)/);
  assert.match(css, /\.wf-glass \{[^}]*backdrop-filter: blur\(16px\) saturate\(1\.4\)/);
  // No glass on the list/rail/canvas surfaces themselves.
  assert.doesNotMatch(css, /--wf-list:\s*rgba/);
  assert.doesNotMatch(css, /--wf-canvas:\s*rgba\(255/);
});

test('glass degrades: no backdrop-filter and reduced transparency', () => {
  assert.match(css, /@supports not \(\(backdrop-filter: blur\(1px\)\)/);
  assert.match(css, /@media \(prefers-reduced-transparency: reduce\)/);
});
