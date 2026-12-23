import { deflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { missingColorEras, suggestLogoColors } from './logoColors';

function png(w: number, h: number, pixel: (x: number, y: number) => [number, number, number, number]): Buffer {
  const rows: number[] = [];
  for (let y = 0; y < h; y++) { rows.push(0); for (let x = 0; x < w; x++) rows.push(...pixel(x, y)); }
  const chunk = (kind: string, body: Buffer) => {
    const head = Buffer.alloc(8); head.writeUInt32BE(body.length, 0); head.write(kind, 4, 'latin1');
    return Buffer.concat([head, body, Buffer.alloc(4)]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(Buffer.from(rows))), chunk('IEND', Buffer.alloc(0))]);
}

describe('suggestLogoColors', () => {
  it('takes the two commonest colours, the darker as primary, skipping the transparent background and a white outline', () => {
    const img = png(20, 10, (x, y) => (x < 2 ? [0, 0, 0, 0] : x < 4 ? [255, 255, 255, 255] : x < 12 ? [122, 15, 46, 255] : [120, 190, 235, 255]));
    expect(suggestLogoColors(img)).toEqual({ primary: '#7A0F2E', secondary: '#78BEEB' });
  });
  it('returns null for something that is not a PNG', () => {
    expect(suggestLogoColors(Buffer.from('x'))).toBeNull();
  });
});

describe('missingColorEras', () => {
  const manifest = { folders: { 'Ohio Valley Sharks': [
    { file: 'a.png', from: 41, to: 69, variant: 0 }, { file: 'b.png', from: 70, to: 80, variant: 0 }, { file: 'c.png', from: 81, to: null, variant: 0 },
  ], 'Solo': [{ file: 's.png', from: 1, to: null, variant: 0 }] } };
  const teams = [{ teamId: 'OV', logoFolder: 'Ohio Valley Sharks' }, { teamId: 'SO', logoFolder: 'Solo' }];
  it('lists the eras with no colour entry, and ignores a one-logo team', () => {
    expect(missingColorEras(manifest, teams, { OV: [{ from: 41 }, { from: 70 }] })).toEqual([{ teamId: 'OV', folder: 'Ohio Valley Sharks', file: 'c.png', from: 81 }]);
    expect(missingColorEras(manifest, teams, { OV: [{ from: 41 }, { from: 70 }, { from: 81 }] })).toEqual([]);
  });
});
