import { beforeAll, describe, expect, it } from 'vitest';
import { mulberry32 } from '../d2/random';
import { confTables, playAllConf, startConfTournaments } from './confTourney';
import { ordinal, schoolSeasons } from './schoolSeason';
import { jcPlayedFixture } from './testFixtures';
import type { JcState } from './state';

let played: JcState;
beforeAll(() => { played = jcPlayedFixture(); }, 120000);

describe('ordinal', () => {
  it('writes 1st, 2nd, 3rd, 4th, 11th, 12th, 13th, 21st and 112th', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 112].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '112th']);
  });
});

describe('schoolSeasons', () => {
  it('gives every team a record and its place in the conference, best conference record first', () => {
    const seasons = schoolSeasons(played);
    expect(seasons.size).toBe(played.teams.teams.length);
    for (const table of confTables(played)) {
      const first = seasons.get(table.order[0])!;
      expect(first.place).toBe(1);
      expect(first.confSize).toBe(12);
      const places = table.order.map(id => seasons.get(id)!.place);
      expect(places).toEqual([...places].sort((a, b) => a - b));
    }
    for (const s of seasons.values()) expect(s.record).toMatch(/^\d+-\d+$/);
  });

  it('marks a shared place as tied', () => {
    const seasons = schoolSeasons(played);
    for (const s of seasons.values()) {
      const same = [...seasons.values()].filter(o => o.conference === s.conference && o.confRecord === s.confRecord).length;
      expect(s.tied).toBe(same > 1);
    }
  });

  it('lists a conference tournament title and counts the postseason games in the record', () => {
    const r = startConfTournaments(played);
    if (!r.ok) throw new Error(r.problems.join());
    const done = playAllConf(r.state, mulberry32(9));
    if (!done.ok) throw new Error(done.problems.join());
    const before = schoolSeasons(played);
    const after = schoolSeasons(done.state);
    const champions = done.state.postseason!.conf.map(b => b.champion).filter((c): c is string => c !== null);
    expect(champions).toHaveLength(18);
    for (const id of champions) {
      expect(after.get(id)!.honors.some(h => h.endsWith('tournament champions'))).toBe(true);
      expect(after.get(id)!.record).not.toBe(before.get(id)!.record);
      expect(after.get(id)!.confRecord).toBe(before.get(id)!.confRecord);
    }
    expect(before.get(champions[0])!.honors.some(h => h.endsWith('tournament champions'))).toBe(false);
  });
});
