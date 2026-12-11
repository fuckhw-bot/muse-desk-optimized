import { nativeImage } from 'electron';

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;

  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  switch (max) {
    case rn:
      h = (gn - bn) / d + (gn < bn ? 6 : 0);
      break;
    case gn:
      h = (bn - rn) / d + 2;
      break;
    default:
      h = (rn - gn) / d + 4;
      break;
  }
  return [h / 6, s, l];
}

function hslToHex(h: number, s: number, l: number): string {
  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };

  let r: number;
  let g: number;
  let b: number;
  if (s === 0) {
    r = g = b = l;
  } else {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, h + 1 / 3);
    g = hue2rgb(p, q, h);
    b = hue2rgb(p, q, h - 1 / 3);
  }
  const toHex = (v: number) =>
    Math.round(Math.max(0, Math.min(255, v * 255)))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function extractAccentFromDataUrl(
  dataUrl: string
): { lightHex: string; darkHex: string } | null {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) return null;
  try {
    const img = nativeImage.createFromDataURL(dataUrl);
    if (img.isEmpty()) return null;
    const thumb = img.resize({ width: 24, height: 24 });
    const bitmap = thumb.toBitmap(); // BGRA on Windows/Electron
    if (!bitmap || bitmap.length < 4) return null;

    const BINS = 24;
    const weights = new Float64Array(BINS);
    const hueSin = new Float64Array(BINS);
    const hueCos = new Float64Array(BINS);
    const satSum = new Float64Array(BINS);

    for (let i = 0; i + 3 < bitmap.length; i += 4) {
      const b = bitmap[i];
      const g = bitmap[i + 1];
      const r = bitmap[i + 2];
      const a = bitmap[i + 3];
      if (a < 180) continue;

      const [h, s, l] = rgbToHsl(r, g, b);
      // Skip near-white/black/grey backgrounds so hair/outfit/theme hues win
      if (l > 0.88 || l < 0.14 || s < 0.18) continue;

      const bin = Math.min(BINS - 1, Math.floor(h * BINS));
      const weight = s * (1 - Math.abs(l - 0.5) * 0.6);
      const rad = h * Math.PI * 2;
      weights[bin] += weight;
      hueSin[bin] += Math.sin(rad) * weight;
      hueCos[bin] += Math.cos(rad) * weight;
      satSum[bin] += s * weight;
    }

    let bestBin = -1;
    let bestWeight = 0;
    for (let i = 0; i < BINS; i++) {
      if (weights[i] > bestWeight) {
        bestWeight = weights[i];
        bestBin = i;
      }
    }
    if (bestBin === -1 || bestWeight <= 0) return null;

    let avgAngle = Math.atan2(hueSin[bestBin], hueCos[bestBin]);
    if (avgAngle < 0) avgAngle += Math.PI * 2;
    const avgHue = avgAngle / (Math.PI * 2);
    const avgSat = satSum[bestBin] / bestWeight;

    const lightHex = hslToHex(avgHue, clamp(avgSat, 0.36, 0.56), 0.37);
    const darkHex = hslToHex(avgHue, clamp(avgSat, 0.36, 0.52), 0.70);
    return { lightHex, darkHex };
  } catch {
    return null;
  }
}
