import { inflateSync } from 'node:zlib';
import type { LogoManifest } from '../engine/shared/types';

export interface ColorPair { primary: string; secondary: string }

/** Decodes an 8-bit RGB or RGBA PNG (not interlaced) to RGBA bytes; anything else returns null. */
function decodePng(buf: Buffer): { w: number; h: number; rgba: Uint8Array } | null {
  if (buf.length < 33 || buf.readUInt32BE(0) !== 0x89504e47) return null;
  let w = 0, h = 0, depth = 0, type = 0, interlace = 0;
  const idat: Buffer[] = [];
  for (let p = 8; p + 8 <= buf.length;) {
    const len = buf.readUInt32BE(p);
    const kind = buf.toString('latin1', p + 4, p + 8);
    const body = buf.subarray(p + 8, p + 8 + len);
    if (kind === 'IHDR') { w = body.readUInt32BE(0); h = body.readUInt32BE(4); depth = body[8]; type = body[9]; interlace = body[12]; }
    else if (kind === 'IDAT') idat.push(body);
    else if (kind === 'IEND') break;
    p += 12 + len;
  }
  if (depth !== 8 || interlace !== 0 || (type !== 2 && type !== 6) || !w || !h) return null;
  const bpp = type === 6 ? 4 : 3;
  const stride = w * bpp;
  const raw = inflateSync(Buffer.concat(idat));
  if (raw.length < (stride + 1) * h) return null;
  const px = new Uint8Array(stride * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)];
    for (let i = 0; i < stride; i++) {
      const x = raw[y * (stride + 1) + 1 + i];
      const a = i >= bpp ? px[y * stride + i - bpp] : 0;
      const b = y > 0 ? px[(y - 1) * stride + i] : 0;
      const c = y > 0 && i >= bpp ? px[(y - 1) * stride + i - bpp] : 0;
      let v: number;
      if (f === 0) v = x;
      else if (f === 1) v = x + a;
      else if (f === 2) v = x + b;
      else if (f === 3) v = x + ((a + b) >> 1);
      else {
        const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c);
        v = x + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
      }
      px[y * stride + i] = v & 255;
    }
  }
  if (bpp === 4) return { w, h, rgba: px };
  const rgba = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) { rgba.set(px.subarray(i * 3, i * 3 + 3), i * 4); rgba[i * 4 + 3] = 255; }
  return { w, h, rgba };
}

const hex = (n: number) => '#' + [n >> 16, (n >> 8) & 255, n & 255].map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase();

/**
 * A starting pair of team colours for a logo: the two most common distinct colours among its opaque pixels, ignoring near-white and
 * near-black outlines unless nothing else is there. Colours are quantised to 5 bits a channel, so shading and anti-aliasing merge.
 * The primary is the darker of the two (it is the page's banner colour). A suggestion only: the colours are hand-picked in the end.
 */
export function suggestLogoColors(png: Buffer): ColorPair | null {
  const img = decodePng(png);
  if (!img) return null;
  const counts = new Map<number, { n: number; r: number; g: number; b: number }>();
  for (let i = 0; i < img.w * img.h; i++) {
    const [r, g, b, a] = [img.rgba[i * 4], img.rgba[i * 4 + 1], img.rgba[i * 4 + 2], img.rgba[i * 4 + 3]];
    if (a < 200) continue;
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    const e = counts.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    e.n++; e.r += r; e.g += g; e.b += b;
    counts.set(key, e);
  }
  const all = [...counts.values()].map(e => ({ n: e.n, r: Math.round(e.r / e.n), g: Math.round(e.g / e.n), b: Math.round(e.b / e.n) }));
  const lum = (c: { r: number; g: number; b: number }) => (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) / 255;
  const dist = (p: { r: number; g: number; b: number }, q: { r: number; g: number; b: number }) => Math.hypot(p.r - q.r, p.g - q.g, p.b - q.b);
  const usable = all.filter(c => lum(c) > 0.12 && lum(c) < 0.88);
  const pool = (usable.length >= 2 ? usable : all).sort((a, b) => b.n - a.n);
  if (!pool.length) return null;
  const first = pool[0];
  const second = pool.find(c => dist(c, first) > 70) ?? pool[1] ?? first;
  const [dark, light] = lum(first) <= lum(second) ? [first, second] : [second, first];
  const to = (c: { r: number; g: number; b: number }) => hex((c.r << 16) | (c.g << 8) | c.b);
  return { primary: to(dark), secondary: to(light) };
}

/** The "TEAM S<from>" names of logo eras a team has worn that have no colour entry (a team with one logo needs none). */
export function missingColorEras(
  manifest: LogoManifest,
  teams: { teamId: string; logoFolder: string | null }[],
  colorEras: Record<string, { from: number }[]>,
): { teamId: string; folder: string; file: string; from: number }[] {
  const out: { teamId: string; folder: string; file: string; from: number }[] = [];
  for (const t of teams) {
    if (!t.logoFolder) continue;
    const entries = (manifest.folders[t.logoFolder] ?? []).filter(e => e.variant === 0 && e.from !== null);
    if (entries.length < 2) continue;
    for (const e of entries) {
      if (!(colorEras[t.teamId] ?? []).some(c => c.from === e.from)) out.push({ teamId: t.teamId, folder: t.logoFolder, file: e.file, from: e.from! });
    }
  }
  return out;
}
