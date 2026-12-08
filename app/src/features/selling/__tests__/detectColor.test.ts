import { zlibSync } from 'fflate';

import { colorName, decodePng, pickColor } from '../detectColor';

/** Builds an 8-bit RGB PNG (filter 0 on every row). */
function png(w: number, h: number, px: (x: number, y: number) => [number, number, number]): Uint8Array {
  const raw = new Uint8Array(h * (w * 3 + 1));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw.set(px(x, y), y * (w * 3 + 1) + 1 + x * 3);
  const chunk = (type: string, data: Uint8Array) => {
    const out = new Uint8Array(12 + data.length); const dv = new DataView(out.buffer);
    dv.setUint32(0, data.length); out.set([...type].map((c) => c.charCodeAt(0)), 4); out.set(data, 8);
    return out; // CRC not checked by the decoder
  };
  const ihdr = new Uint8Array(13); const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, w); dv.setUint32(4, h); ihdr.set([8, 2, 0, 0, 0], 8);
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlibSync(raw)), chunk('IEND', new Uint8Array())];
  const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0;
  for (const p of parts) { all.set(p, o); o += p.length; }
  return all;
}

describe('detectColor', () => {
  it('decodes a PNG', () => {
    const d = decodePng(png(2, 2, (x) => (x ? [0, 0, 255] : [255, 0, 0])));
    expect(d.width).toBe(2);
    expect(d.pixels).toEqual([[255, 0, 0], [0, 0, 255], [255, 0, 0], [0, 0, 255]]);
  });
  it('names colours', () => {
    expect(colorName([20, 20, 22])).toBe('Noir');
    expect(colorName([245, 245, 245])).toBe('Blanc');
    expect(colorName([30, 90, 200])).toBe('Bleu');
    expect(colorName([120, 70, 35])).toBe('Marron');
    expect(colorName([240, 110, 20])).toBe('Orange');
  });
  it('lets a garment colour win over a white background, and spots prints', () => {
    const blueOnWhite = [...Array(60).fill([30, 90, 200]), ...Array(40).fill([245, 245, 245])];
    expect(pickColor(blueOnWhite)).toBe('Bleu');
    const wax = [...Array(30).fill([220, 40, 40]), ...Array(30).fill([240, 200, 30]), ...Array(30).fill([40, 140, 60]), ...Array(10).fill([250, 250, 250])];
    expect(pickColor(wax)).toBe('Multicolore');
  });
});
