/**
 * Muse avatar black-backdrop cutout (叠号 v0.9.4 processMuseCutoutAvatarAsync,
 * adapted): Muse identity avatars often ship as a bright mark on a solid
 * black square, which reads as a black tile in the account list. When the
 * border is mostly near-black, flood-fill from the border removes the
 * connected dark backdrop (alpha -> 0) and the remaining mark is recentered
 * via its content bounding box. Non-black-backdrop avatars pass through
 * untouched, as does anything that would be cut away entirely.
 *
 * Split in two layers:
 *  - cutoutDarkBackdropPixels: pure pixel math, no DOM, unit-tested.
 *  - processAvatarCutout: browser layer (canvas decode/encode) with an
 *    LRU cache + in-flight dedupe; any failure returns the original URL.
 */

export interface CutoutBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CutoutResult {
  changed: boolean;
  /** Centered square crop around the surviving content; set iff changed. */
  bounds?: CutoutBounds;
  removedPixels?: number;
}

/** Working/output edge length (upstream v0.9.5 raised 72 -> 96). */
const CUTOUT_SIZE = 96;

/**
 * Stepped downscale sizes from `side` to `target` (upstream v0.9.5
 * drawSteppedSquare lesson): halving steps keep large avatars sharp
 * instead of one aliased jump. Pure, unit-tested.
 */
export function steppedDownscaleSizes(side: number, target: number): number[] {
  if (!Number.isFinite(side) || !Number.isFinite(target)
    || side <= target || target <= 0) return [Math.max(1, Math.round(target))];
  const sizes: number[] = [];
  let cur = Math.round(side);
  while (cur > target * 2) {
    cur = Math.max(Math.round(target), Math.round(cur / 2));
    sizes.push(cur);
  }
  sizes.push(Math.round(target));
  return sizes;
}
const CACHE_MAX = 64;
/** Border pixel counts as near-black at or below this max channel. */
const NEAR_BLACK_MAX = 20;
/** Flood-fill may also eat slightly lifted, low-saturation backdrop
 *  (JPEG lift / soft vignette) up to this max channel... */
const BACKDROP_MAX = 40;
/** ...provided it stays near-grey: max-min channel spread at most this. */
const BACKDROP_MAX_SPREAD = 18;
/** Anti-aliased edge pixels just outside the backdrop get feathered
 *  (alpha scaled down) up to this max channel when near-grey. */
const FEATHER_MAX = 80;
const FEATHER_MAX_SPREAD = 28;
/** Crop span never zooms tighter than this fraction of the edge... */
const MIN_SPAN_FRACTION = 0.4;
/** ...and keeps this much breathing room around the content. */
const SPAN_PAD = 1.12;

/**
 * Remove a connected near-black backdrop from a square RGBA buffer in
 * place. `data` is only mutated when the result is usable (changed=true);
 * non-black backdrops and would-be-empty results leave it byte-identical.
 */
export function cutoutDarkBackdropPixels(
  data: Uint8ClampedArray,
  size: number
): CutoutResult {
  if (!Number.isInteger(size) || size < 4 || data.length < size * size * 4) {
    return { changed: false };
  }
  const px = (x: number, y: number) => (y * size + x) * 4;
  const maxChannel = (i: number) => Math.max(data[i], data[i + 1], data[i + 2]);
  const spread = (i: number) =>
    maxChannel(i) - Math.min(data[i], data[i + 1], data[i + 2]);

  // Gate: a majority of border pixels must be opaque near-black. This is
  // what keeps ordinary photos / light or colored backdrops untouched.
  let borderTotal = 0;
  let borderNearBlack = 0;
  const visitBorder = (x: number, y: number) => {
    const i = px(x, y);
    borderTotal += 1;
    if (data[i + 3] > NEAR_BLACK_MAX && maxChannel(i) <= NEAR_BLACK_MAX) {
      borderNearBlack += 1;
    }
  };
  for (let k = 0; k < size; k += 1) {
    visitBorder(k, 0);
    visitBorder(k, size - 1);
    if (k > 0 && k < size - 1) {
      visitBorder(0, k);
      visitBorder(size - 1, k);
    }
  }
  if (borderNearBlack * 2 <= borderTotal) return { changed: false };

  // Flood-fill the backdrop from the border. Only border-connected pixels
  // go, so dark detail enclosed by the mark itself survives.
  const isBackdrop = (i: number) =>
    data[i + 3] <= NEAR_BLACK_MAX ||
    (maxChannel(i) <= BACKDROP_MAX && spread(i) <= BACKDROP_MAX_SPREAD);
  const removed = new Uint8Array(size * size);
  const stack: number[] = [];
  const seed = (x: number, y: number) => {
    const p = y * size + x;
    if (!removed[p] && isBackdrop(p * 4)) {
      removed[p] = 1;
      stack.push(p);
    }
  };
  for (let k = 0; k < size; k += 1) {
    seed(k, 0);
    seed(k, size - 1);
    seed(0, k);
    seed(size - 1, k);
  }
  let removedPixels = 0;
  while (stack.length > 0) {
    const p = stack.pop() as number;
    removedPixels += 1;
    const x = p % size;
    const y = (p / size) | 0;
    if (x > 0) seed(x - 1, y);
    if (x < size - 1) seed(x + 1, y);
    if (y > 0) seed(x, y - 1);
    if (y < size - 1) seed(x, y + 1);
  }
  if (removedPixels === 0) return { changed: false };

  // Surviving content + its bounding box. Nothing (or only a speck) left
  // means the "backdrop" was the whole image — leave it alone.
  let minX = size;
  let minY = size;
  let maxX = -1;
  let maxY = -1;
  let contentPixels = 0;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const p = y * size + x;
      if (removed[p] || data[p * 4 + 3] <= NEAR_BLACK_MAX) continue;
      contentPixels += 1;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  if (contentPixels < Math.max(4, size * size * 0.002)) {
    return { changed: false };
  }

  // Commit: clear the backdrop, then feather the anti-aliased rim where
  // surviving pixels touch it so no dark halo survives the cut.
  for (let p = 0; p < size * size; p += 1) {
    if (removed[p]) data[p * 4 + 3] = 0;
  }
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const p = y * size + x;
      if (removed[p]) continue;
      const touchesRemoved =
        (x > 0 && removed[p - 1]) ||
        (x < size - 1 && removed[p + 1]) ||
        (y > 0 && removed[p - size]) ||
        (y < size - 1 && removed[p + size]);
      if (!touchesRemoved) continue;
      const i = p * 4;
      const peak = maxChannel(i);
      if (peak > BACKDROP_MAX && peak <= FEATHER_MAX && spread(i) <= FEATHER_MAX_SPREAD) {
        const keep = Math.min(1, Math.max(0.25, (peak - BACKDROP_MAX) / (FEATHER_MAX - BACKDROP_MAX)));
        data[i + 3] = Math.round(data[i + 3] * keep);
      }
    }
  }

  // Centered square crop around the content: at least MIN_SPAN_FRACTION of
  // the edge (a tiny mark must not blow up to fill the tile), padded, and
  // clamped inside the image.
  const contentW = maxX - minX + 1;
  const contentH = maxY - minY + 1;
  const span = Math.min(
    size,
    Math.ceil(Math.max(contentW, contentH, size * MIN_SPAN_FRACTION) * SPAN_PAD)
  );
  const centerX = (minX + maxX + 1) / 2;
  const centerY = (minY + maxY + 1) / 2;
  const clampOrigin = (center: number) =>
    Math.max(0, Math.min(size - span, Math.round(center - span / 2)));
  return {
    changed: true,
    bounds: {
      x: clampOrigin(centerX),
      y: clampOrigin(centerY),
      width: span,
      height: span,
    },
    removedPixels,
  };
}

/* ---------------- browser layer ---------------- */

const cache = new Map<string, string>();
const pending = new Map<string, Promise<string>>();

function cachePut(key: string, value: string): void {
  cache.delete(key);
  cache.set(key, value);
  while (cache.size > CACHE_MAX) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

async function decodeImage(src: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = src;
  if (typeof img.decode === 'function') {
    await img.decode();
  } else {
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('avatar decode failed'));
    });
  }
  return img;
}

async function processUncached(rawUrl: string): Promise<string> {
  const img = await decodeImage(rawUrl);
  const naturalW = img.naturalWidth;
  const naturalH = img.naturalHeight;
  if (!naturalW || !naturalH) return rawUrl;

  const canvas = document.createElement('canvas');
  canvas.width = CUTOUT_SIZE;
  canvas.height = CUTOUT_SIZE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return rawUrl;
  // Cover-crop the center square, matching the object-cover tile
  // display; stepped halving downscale for large sources.
  const side = Math.min(naturalW, naturalH);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  let src: CanvasImageSource = img;
  let srcX = (naturalW - side) / 2;
  let srcY = (naturalH - side) / 2;
  let srcSide = side;
  for (const stepSize of steppedDownscaleSizes(side, CUTOUT_SIZE)) {
    if (stepSize === CUTOUT_SIZE) {
      ctx.drawImage(src, srcX, srcY, srcSide, srcSide,
        0, 0, CUTOUT_SIZE, CUTOUT_SIZE);
    } else {
      const step = document.createElement('canvas');
      step.width = stepSize;
      step.height = stepSize;
      const sctx = step.getContext('2d');
      if (!sctx) break;
      sctx.imageSmoothingEnabled = true;
      sctx.imageSmoothingQuality = 'high';
      sctx.drawImage(src, srcX, srcY, srcSide, srcSide,
        0, 0, stepSize, stepSize);
      src = step; srcX = 0; srcY = 0; srcSide = stepSize;
    }
  }
  const imageData = ctx.getImageData(0, 0, CUTOUT_SIZE, CUTOUT_SIZE);
  const result = cutoutDarkBackdropPixels(imageData.data, CUTOUT_SIZE);
  if (!result.changed || !result.bounds) return rawUrl;
  ctx.putImageData(imageData, 0, 0);

  const out = document.createElement('canvas');
  out.width = CUTOUT_SIZE;
  out.height = CUTOUT_SIZE;
  const outCtx = out.getContext('2d');
  if (!outCtx) return rawUrl;
  const b = result.bounds;
  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = 'high';
  outCtx.drawImage(canvas, b.x, b.y, b.width, b.height, 0, 0, CUTOUT_SIZE, CUTOUT_SIZE);
  const encoded = out.toDataURL('image/webp', 0.92);
  return encoded.startsWith('data:image/') ? encoded : rawUrl;
}

/**
 * Async cutout for display: resolves to a transparent webp data URL when
 * the avatar has a black backdrop, otherwise to `rawUrl` itself. Only
 * data:image/ URLs are processed — remote URLs can taint the canvas via
 * CORS and identity avatars are data URLs anyway. Results (including
 * "unchanged") are LRU-cached up to 64 entries and concurrent calls for
 * the same URL share one decode. Never rejects.
 */
export function processAvatarCutout(rawUrl: string): Promise<string> {
  if (!rawUrl.startsWith('data:image/')) return Promise.resolve(rawUrl);
  const hit = cache.get(rawUrl);
  if (hit !== undefined) {
    cachePut(rawUrl, hit); // refresh LRU position
    return Promise.resolve(hit);
  }
  const inflight = pending.get(rawUrl);
  if (inflight) return inflight;
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return Promise.resolve(rawUrl);
  }
  const task = processUncached(rawUrl)
    .catch(() => rawUrl)
    .then((processed) => {
      cachePut(rawUrl, processed);
      return processed;
    })
    .finally(() => {
      pending.delete(rawUrl);
    });
  pending.set(rawUrl, task);
  return task;
}
