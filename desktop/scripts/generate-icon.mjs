import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

// Pure-Node PNG generator producing crisp anti-aliased app icons (256x256 and 32x32)
function makeCrcTable() {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
}

const CRC_TABLE = makeCrcTable();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  const crcVal = crc32(Buffer.concat([typeBuf, data]));
  crcBuf.writeUInt32BE(crcVal, 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    const rowStart = y * (1 + width * 4);
    raw[rowStart] = 0; // filter type 0
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function roundedBoxSdf(px, py, cx, cy, halfW, halfH, radius) {
  const qx = Math.abs(px - cx) - (halfW - radius);
  const qy = Math.abs(py - cy) - (halfH - radius);
  const outDist = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  const inDist = Math.min(Math.max(qx, qy), 0);
  return outDist + inDist - radius;
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  const t = lenSq === 0 ? 0 : clamp01(((px - x1) * dx + (py - y1) * dy) / lenSq);
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function blendOver(dst, srcR, srcG, srcB, srcA) {
  const a = clamp01(srcA);
  if (a <= 0) return;
  const inv = 1 - a;
  dst[0] = srcR * a + dst[0] * inv;
  dst[1] = srcG * a + dst[1] * inv;
  dst[2] = srcB * a + dst[2] * inv;
  dst[3] = a + dst[3] * inv;
}

function renderIcon(size) {
  const buf = Buffer.alloc(size * size * 4);
  const scale = size / 256;
  const aa = 1.2 / scale;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = (x + 0.5) / scale;
      const py = (y + 0.5) / scale;
      const pixel = [0, 0, 0, 0];

      // Base rounded squircle
      const bgSdf = roundedBoxSdf(px, py, 128, 128, 112, 112, 56);
      const bgAlpha = clamp01(0.5 - bgSdf / aa);
      if (bgAlpha > 0) {
        const t = clamp01(((px - 20) + (py - 20)) / 420);
        const r = 107 * (1 - t) + 72 * t;
        const g = 114 * (1 - t) + 69 * t;
        const b = 247 * (1 - t) + 199 * t;
        blendOver(pixel, r, g, b, bgAlpha);
      }

      // Back translucent layer (represents secondary account)
      const backSdf = roundedBoxSdf(px, py, 134, 118, 64, 64, 28);
      const backAlpha = clamp01(0.5 - backSdf / aa) * bgAlpha;
      if (backAlpha > 0) {
        blendOver(pixel, 255, 255, 255, backAlpha * 0.28);
      }

      // Front porcelain card (represents primary active account)
      const frontSdf = roundedBoxSdf(px, py, 122, 138, 64, 64, 28);
      const frontAlpha = clamp01(0.5 - frontSdf / aa) * bgAlpha;
      if (frontAlpha > 0) {
        const ft = clamp01((py - 74) / 128);
        blendOver(pixel, 255 - ft * 12, 255 - ft * 10, 255, frontAlpha * 0.96);
      }

      // Crisp Indigo "M" monogram inside front card
      const strokeHalf = 7.2;
      const d1 = distToSegment(px, py, 88, 164, 88, 114);
      const d2 = distToSegment(px, py, 88, 114, 122, 144);
      const d3 = distToSegment(px, py, 122, 144, 156, 114);
      const d4 = distToSegment(px, py, 156, 114, 156, 164);
      const mSdf = Math.min(d1, d2, d3, d4) - strokeHalf;
      const mAlpha = clamp01(0.5 - mSdf / aa) * frontAlpha;
      if (mAlpha > 0) {
        blendOver(pixel, 79, 76, 224, mAlpha);
      }

      const idx = (y * size + x) * 4;
      buf[idx] = Math.round(pixel[0]);
      buf[idx + 1] = Math.round(pixel[1]);
      buf[idx + 2] = Math.round(pixel[2]);
      buf[idx + 3] = Math.round(clamp01(pixel[3]) * 255);
    }
  }

  return encodePng(size, size, buf);
}

const assetsDir = path.resolve('assets');
fs.mkdirSync(assetsDir, { recursive: true });
fs.writeFileSync(path.join(assetsDir, 'icon.png'), renderIcon(256));
fs.writeFileSync(path.join(assetsDir, 'tray-icon.png'), renderIcon(32));
console.log('Generated assets/icon.png (256x256) and assets/tray-icon.png (32x32)');
