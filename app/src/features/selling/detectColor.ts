// Guesses the item's colour from its main photo: the photo is shrunk to 32×32 pixels and decoded;
// the colour of the photo's edges is taken as the background (floor, bed, wall) and left out, then
// every pixel of the centre votes for one of the sell-flow colours.
// Works the same on iOS, Android and the web (expo-image-manipulator + a tiny PNG decoder).
import { unzlibSync } from 'fflate';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import type { LocalPhoto } from '@/api/types';

const N = 32;

type RGB = [number, number, number];

function b64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/^data:[^,]+,/, '');
  const bin = typeof atob === 'function' ? atob(clean) : '';
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Minimal PNG decoder: 8-bit RGB or RGBA, non-interlaced (what the manipulator writes). */
export function decodePng(bytes: Uint8Array): { width: number; height: number; pixels: RGB[] } {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let p = 8;
  let width = 0; let height = 0; let channels = 3;
  const idat: Uint8Array[] = [];
  while (p < bytes.length) {
    const len = dv.getUint32(p); const type = String.fromCharCode(...bytes.subarray(p + 4, p + 8));
    const data = bytes.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') {
      width = dv.getUint32(p + 8); height = dv.getUint32(p + 12);
      const colorType = data[9];
      if (data[8] !== 8 || (colorType !== 2 && colorType !== 6)) throw new Error('png format');
      channels = colorType === 6 ? 4 : 3;
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    p += 12 + len;
  }
  const total = idat.reduce((n, a) => n + a.length, 0);
  const joined = new Uint8Array(total); let o = 0;
  for (const a of idat) { joined.set(a, o); o += a.length; }
  const raw = unzlibSync(joined);
  const stride = width * channels;
  const img = new Uint8Array(height * stride);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)];
    const src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? img[y * stride + x - channels] : 0;
      const b = y > 0 ? img[(y - 1) * stride + x] : 0;
      const c = x >= channels && y > 0 ? img[(y - 1) * stride + x - channels] : 0;
      let v = src[x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const pa = Math.abs(b - c); const pb = Math.abs(a - c); const pc = Math.abs(a + b - 2 * c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      img[y * stride + x] = v & 255;
    }
  }
  const pixels: RGB[] = [];
  for (let i = 0; i < width * height; i++) {
    if (channels === 4 && img[i * 4 + 3] < 128) continue;
    pixels.push([img[i * channels], img[i * channels + 1], img[i * channels + 2]]);
  }
  return { width, height, pixels };
}

function hsv([r, g, b]: RGB): [number, number, number] {
  const R = r / 255; const G = g / 255; const B = b / 255;
  const max = Math.max(R, G, B); const min = Math.min(R, G, B); const d = max - min;
  let h = 0;
  if (d) h = max === R ? ((G - B) / d) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return [(h * 60 + 360) % 360, max ? d / max : 0, max];
}

/** One sell-flow colour name per pixel. */
export function colorName(px: RGB): string {
  const [h, s, v] = hsv(px);
  if (v < 0.18) return 'Noir';
  if (s < 0.14) return v > 0.7 ? 'Blanc' : v < 0.3 ? 'Noir' : 'Gris';
  if (h >= 18 && h < 44 && s < 0.4 && v > 0.62) return 'Beige';
  if (h >= 8 && h < 45 && (v < 0.5 || (s < 0.78 && v < 0.75))) return 'Marron';
  if (h < 12 || h >= 340) return s < 0.5 && v > 0.75 ? 'Rose' : 'Rouge';
  if (h < 40) return 'Orange';
  if (h < 68) return 'Jaune';
  if (h < 170) return 'Vert';
  if (h < 255) return 'Bleu';
  if (h < 290) return 'Violet';
  return 'Rose';
}

const NEUTRAL = new Set(['Noir', 'Blanc', 'Gris', 'Beige']);

/** Picks the colour from the pixels' votes; « Multicolore » when several strong colours share the photo. */
export function pickColor(pixels: RGB[]): string | null {
  if (!pixels.length) return null;
  const votes = new Map<string, number>();
  for (const p of pixels) { const n = colorName(p); votes.set(n, (votes.get(n) ?? 0) + 1); }
  const ranked = [...votes.entries()].map(([n, k]) => [n, k / pixels.length] as const).sort((a, b) => b[1] - a[1]);
  const chroma = ranked.filter(([n]) => !NEUTRAL.has(n));
  const chromaTotal = chroma.reduce((t, [, sh]) => t + sh, 0);
  // Prints (wax…): several colours, none clearly ahead.
  if (chromaTotal >= 0.35 && chroma.filter(([, sh]) => sh / chromaTotal >= 0.12).length >= 3 && chroma[0][1] / chromaTotal < 0.6) return 'Multicolore';
  // A strong colour wins over the neutral background around the garment.
  if (chroma[0] && chroma[0][1] >= 0.3) return chroma[0][0];
  return ranked[0][1] >= 0.3 ? ranked[0][0] : null;
}

const dist = (a: RGB, b: RGB) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Background = median colour of the image's outer ring; returns the centre pixels that differ from it. */
export function garmentPixels(pixels: RGB[], w: number, h: number): RGB[] {
  const ring: RGB[] = [];
  const centre: RGB[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = pixels[y * w + x];
    if (x < 2 || y < 2 || x >= w - 2 || y >= h - 2) ring.push(p);
    else if (x >= w * 0.15 && x < w * 0.85 && y >= h * 0.15 && y < h * 0.85) centre.push(p);
  }
  const med = (k: 0 | 1 | 2) => ring.map((p) => p[k]).sort((a, b) => a - b)[ring.length >> 1];
  const bg: RGB = [med(0), med(1), med(2)];
  const kept = centre.filter((p) => dist(p, bg) > 45);
  // Garment the same colour as the background: keep everything.
  return kept.length >= centre.length * 0.15 ? kept : centre;
}

/** Colour name for a photo, or null when unsure or when the photo can't be read. */
export async function detectColor(photo: LocalPhoto): Promise<string | null> {
  try {
    const ctx = ImageManipulator.manipulate(photo.uri).resize({ width: N, height: N });
    const ref = await ctx.renderAsync();
    const out = await ref.saveAsync({ format: SaveFormat.PNG, base64: true });
    try { ref.release(); ctx.release(); } catch { /* already released */ }
    if (!out.base64) return null;
    const img = decodePng(b64ToBytes(out.base64));
    return pickColor(garmentPixels(img.pixels, img.width, img.height));
  } catch {
    return null;
  }
}
