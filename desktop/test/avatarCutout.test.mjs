import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  cutoutDarkBackdropPixels,
  processAvatarCutout,
} from '../src/lib/avatarCutout.ts';

const SIZE = 72;

/** Build a square RGBA buffer; painter(x, y) -> [r, g, b, a]. */
function makeImage(painter, size = SIZE) {
  const data = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const [r, g, b, a] = painter(x, y);
      const i = (y * size + x) * 4;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = a;
    }
  }
  return data;
}

const alphaAt = (data, x, y, size = SIZE) => data[(y * size + x) * 4 + 3];
const inCircle = (x, y, r, size = SIZE) => {
  const c = (size - 1) / 2;
  return (x - c) ** 2 + (y - c) ** 2 <= r * r;
};

test('black backdrop with white disc is cut out, disc kept', () => {
  const data = makeImage((x, y) =>
    inCircle(x, y, 21) ? [255, 255, 255, 255] : [0, 0, 0, 255]
  );
  const result = cutoutDarkBackdropPixels(data, SIZE);
  assert.equal(result.changed, true);
  // Corners (backdrop) fully transparent, center (mark) untouched.
  assert.equal(alphaAt(data, 0, 0), 0);
  assert.equal(alphaAt(data, SIZE - 1, 0), 0);
  assert.equal(alphaAt(data, 0, SIZE - 1), 0);
  assert.equal(alphaAt(data, SIZE - 1, SIZE - 1), 0);
  assert.equal(alphaAt(data, 36, 36), 255);
  const center = (36 * SIZE + 36) * 4;
  assert.deepEqual([...data.slice(center, center + 3)], [255, 255, 255]);
  assert.ok(result.removedPixels > SIZE * SIZE * 0.4);
});

test('content bounds hug the mark with padding, centered', () => {
  const data = makeImage((x, y) =>
    inCircle(x, y, 21) ? [255, 255, 255, 255] : [0, 0, 0, 255]
  );
  const { bounds } = cutoutDarkBackdropPixels(data, SIZE);
  // Disc diameter ~43px, span = 43 * 1.12 ≈ 49, origin ≈ (72-49)/2 ≈ 11.
  assert.equal(bounds.width, bounds.height);
  assert.ok(bounds.width >= 44 && bounds.width <= 54, `span ${bounds.width}`);
  assert.ok(Math.abs(bounds.x - (SIZE - bounds.width) / 2) <= 1);
  assert.ok(Math.abs(bounds.y - (SIZE - bounds.height) / 2) <= 1);
  assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= SIZE);
  assert.ok(bounds.y >= 0 && bounds.y + bounds.height <= SIZE);
});

test('tiny mark does not over-zoom: span at least 40% of edge', () => {
  const data = makeImage((x, y) =>
    inCircle(x, y, 3) ? [255, 255, 255, 255] : [0, 0, 0, 255]
  );
  const result = cutoutDarkBackdropPixels(data, SIZE);
  assert.equal(result.changed, true);
  assert.ok(result.bounds.width >= Math.ceil(SIZE * 0.4));
  assert.equal(alphaAt(data, 36, 36), 255);
});

test('non-black backdrop is left byte-identical', () => {
  const data = makeImage((x, y) =>
    inCircle(x, y, 21) ? [10, 10, 10, 255] : [245, 245, 245, 255]
  );
  const before = Uint8ClampedArray.from(data);
  const result = cutoutDarkBackdropPixels(data, SIZE);
  assert.equal(result.changed, false);
  assert.equal(result.bounds, undefined);
  assert.deepEqual(data, before);
});

test('colored backdrop is left alone even when dark', () => {
  // Deep blue backdrop: dark, but border is not near-black.
  const data = makeImage((x, y) =>
    inCircle(x, y, 21) ? [255, 255, 255, 255] : [8, 16, 120, 255]
  );
  const before = Uint8ClampedArray.from(data);
  assert.equal(cutoutDarkBackdropPixels(data, SIZE).changed, false);
  assert.deepEqual(data, before);
});

test('all-black image is unchanged (never cut away to nothing)', () => {
  const data = makeImage(() => [0, 0, 0, 255]);
  const before = Uint8ClampedArray.from(data);
  const result = cutoutDarkBackdropPixels(data, SIZE);
  assert.equal(result.changed, false);
  assert.deepEqual(data, before);
});

test('lifted low-saturation backdrop is eaten, saturated dark mark kept', () => {
  const data = makeImage((x, y) =>
    inCircle(x, y, 20) ? [16, 24, 96, 255] : [14, 14, 16, 255]
  );
  const result = cutoutDarkBackdropPixels(data, SIZE);
  assert.equal(result.changed, true);
  assert.equal(alphaAt(data, 0, 0), 0);
  assert.equal(alphaAt(data, 36, 36), 255);
});

test('dark detail enclosed by the mark survives (border-connected only)', () => {
  // Black backdrop, white ring, black core: the core is not connected to
  // the border, so flood-fill must not reach it.
  const data = makeImage((x, y) => {
    if (inCircle(x, y, 12)) return [0, 0, 0, 255];
    if (inCircle(x, y, 24)) return [255, 255, 255, 255];
    return [0, 0, 0, 255];
  });
  const result = cutoutDarkBackdropPixels(data, SIZE);
  assert.equal(result.changed, true);
  assert.equal(alphaAt(data, 0, 0), 0);
  assert.equal(alphaAt(data, 36, 36), 255);
});

test('malformed input is a no-op', () => {
  assert.equal(cutoutDarkBackdropPixels(new Uint8ClampedArray(16), SIZE).changed, false);
  assert.equal(cutoutDarkBackdropPixels(new Uint8ClampedArray(0), 0).changed, false);
});

test('processAvatarCutout passes remote and non-image URLs through', async () => {
  assert.equal(
    await processAvatarCutout('https://example.com/avatar.png'),
    'https://example.com/avatar.png'
  );
  assert.equal(
    await processAvatarCutout('data:text/plain;base64,aGk='),
    'data:text/plain;base64,aGk='
  );
});
