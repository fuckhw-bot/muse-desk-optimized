import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

// AI Pro icon (chosen #1): flat blue squircle, ONE white oval speech bubble
// with a blue four-point spark. Pure-Node PNG generator (no dependencies),
// supersampled point-in-shape rendering. Geometry mirrors assets/icon.svg.
// Run from desktop/:  node scripts/generate-icon.mjs
// Produces assets/icon.png (1024) and assets/tray-icon.png (64).

const BLUE = [6, 96, 186]; // #0660BA
const WHITE = [255, 255, 255];

function quad(p0, p1, p2, n = 24) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    pts.push([u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0],
              u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1]]);
  }
  return pts;
}

const TAIL = [...quad([428, 706], [428, 792], [400, 850]),
              ...quad([400, 850], [505, 822], [572, 726])];
const SPARK = [...quad([512, 334], [532, 452], [652, 472]),
               ...quad([652, 472], [532, 492], [512, 610]),
               ...quad([512, 610], [492, 492], [372, 472]),
               ...quad([372, 472], [492, 452], [512, 334])];

function inPolygon(pts, x, y) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// Color at design-space point (1024x1024), or null for transparent.
function sample(x, y) {
  // squircle: inset 32, radius 224
  const qx = Math.abs(x - 512) - (480 - 224);
  const qy = Math.abs(y - 512) - (480 - 224);
  const sdf = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - 224;
  if (sdf > 0) return null;
  if (x > 360 && x < 664 && y > 322 && y < 622 && inPolygon(SPARK, x, y)) return BLUE;
  const ex = (x - 512) / 320, ey = (y - 472) / 262;
  if (ex * ex + ey * ey <= 1) return WHITE;
  if (x > 388 && x < 584 && y > 694 && y < 862 && inPolygon(TAIL, x, y)) return WHITE;
  return BLUE;
}

function renderIcon(size) {
  const buf = Buffer.alloc(size * size * 4);
  const SS = 3; // supersamples per axis
  const scale = 1024 / size;
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const c = sample((px + (sx + 0.5) / SS) * scale, (py + (sy + 0.5) / SS) * scale);
          if (c) { r += c[0]; g += c[1]; b += c[2]; a++; }
        }
      }
      const idx = (py * size + px) * 4;
      if (a > 0) {
        buf[idx] = Math.round(r / a);
        buf[idx + 1] = Math.round(g / a);
        buf[idx + 2] = Math.round(b / a);
      }
      buf[idx + 3] = Math.round((a / (SS * SS)) * 255);
    }
  }
  return encodePng(size, size, buf);
}

// --- minimal PNG encoder ---
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function encodePng(width, height, rgba) {
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    raw[y * (1 + width * 4)] = 0;
    rgba.copy(raw, y * (1 + width * 4) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

const assetsDir = path.resolve('assets');
fs.mkdirSync(assetsDir, { recursive: true });
fs.writeFileSync(path.join(assetsDir, 'icon.png'), renderIcon(1024));
fs.writeFileSync(path.join(assetsDir, 'tray-icon.png'), renderIcon(64));
console.log('Generated assets/icon.png (1024x1024) and assets/tray-icon.png (64x64)');
