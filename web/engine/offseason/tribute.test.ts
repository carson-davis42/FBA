import { describe, expect, it } from 'vitest';
import type { Career } from '../history/career';
import { AWARD_KEYS, type AwardKey } from '../shared/types';
import { callUpsOf, careerScore, tributeStages, wcSeasonsAfterBios, withCallUps, type TributeContext } from './tribute';

const totals = (o: Partial<Record<AwardKey, number>> = {}) => Object.fromEntries(AWARD_KEYS.map(k => [k, o[k] ?? 0])) as Record<AwardKey, number>;
const who = { playerId: 'p00001', name: 'Test Player', position: 'PG', age: 33, league: 'FBA', place: 'BOS' };
const small: Career = { stints: [{ kind: 'fba', team: 'BOS', range: 'S70-S72', from: 70, to: 72, honours: [] }], nationalTeams: [], hof: null, other: [] };
const star: Career = {
  stints: [
    { kind: 'college', team: 'Duke', range: 'S60-S63', from: 60, to: 63, honours: [{ label: 'National Champion', count: 1, seasons: [62] }] },
    { kind: 'fba', team: 'BOS', range: 'S64-S78', from: 64, to: 78, honours: [{ label: 'MVP', count: 3, seasons: [70, 71, 72] }, { label: 'All-Star', count: 8, seasons: [] }] },
  ],
  nationalTeams: [{ kind: 'wc', team: 'WC(USA)', range: 'S66', from: 66, to: 66, honours: [] }], hof: 'S85', other: [],
};

describe('tribute', () => {
  it('scores a decorated career far above a short one', () => {
    expect(careerScore(star, totals({ MVP: 3, CHAMPION: 4 }), 80)).toBeGreaterThan(careerScore(small, totals(), 80) * 10);
    expect(careerScore(small, totals(), 80)).toBe(3);
  });
  const ctx = (o: Partial<TributeContext> = {}): TributeContext => ({ stats: [], fbaDraft: null, d2Draft: null, ...o });

  it('gives a short career few stages and a decorated one many', () => {
    const a = tributeStages(small, totals(), 80, ctx());
    const b = tributeStages(star, totals({ MVP: 3, CHAMPION: 4 }), 80, ctx());
    expect(a.map(s => s.kind)).toEqual(['stage', 'close']);
    expect(b.map(s => s.kind)).toEqual(['stage', 'stage', 'stage', 'close']);
    expect(b[3].lines).toContain('3\u00d7 MVP');
    expect(b[3].lines[0]).toBe('Hall of Fame, elected S85');
  });

  it('tells the story: where he started, what he did, how each stage ended', () => {
    const rows = [{ season: 70, teamId: 'BOS', gp: 80, pts: 1600, ppg: 20, po: null }, { season: 71, teamId: 'BOS', gp: 80, pts: 1700, ppg: 21.3, po: null }];
    const [college, pro, nat] = tributeStages(star, totals(), 80, ctx({ stats: rows, fbaDraft: 'Drafted S64, #12 by BOS' }));
    expect(college.headline).toBe('Started at Duke');
    expect(college.years).toBe('S60\u2013S63 \u00b7 4 seasons');
    expect(college.honours).toEqual(['National Champion: S62']);
    expect(college.ending).toBe('Drafted S64, #12 by BOS');
    expect(pro.headline).toBe('Played for BOS');
    expect(pro.stats).toBe('160 games \u00b7 20.6 ppg');
    expect(pro.ending).toBe('Retired');
    expect(nat.headline).toBe('Called up by USA');
  });

  it('extends a national team stint with later World Cup rosters, and starts one for a new country', () => {
    const c: Career = { ...star, nationalTeams: [{ kind: 'wc', team: 'WC(Nigeria)', range: 'S70-S78', from: 70, to: 78, honours: [] }] };
    const a = withCallUps(c, [{ season: 79, country: 'Nigeria' }, { season: 80, country: 'Nigeria' }, { season: 80, country: 'Ghana' }]);
    expect(a.nationalTeams.map(s => [s.team, s.from, s.to, s.range])).toEqual([['WC(Nigeria)', 70, 80, 'S70-S80'], ['WC(Ghana)', 80, 80, 'S80']]);
    expect(c.nationalTeams[0].to).toBe(78);
  });

  it('picks up later World Cups by itself: every season after the bios up to the current one, and each player\'s call-ups in them', () => {
    expect(wcSeasonsAfterBios(78)).toEqual([]);
    expect(wcSeasonsAfterBios(81)).toEqual([79, 80, 81]);
    const roster = (ids: string[]) => ({ teams: { RUS: ids.map(playerId => ({ playerId })), ITA: [{ playerId: null }] } });
    const calls = callUpsOf([{ season: 79, doc: roster(['p1']) }, { season: 84, doc: roster(['p1', 'p2']) }], [{ teamId: 'RUS', name: 'Russia' }], 'p1');
    expect(calls).toEqual([{ season: 79, country: 'Russia' }, { season: 84, country: 'Russia' }]);
    const bio: Career = { ...small, nationalTeams: [{ kind: 'wc', team: 'WC(Russia)', range: 'S78', from: 78, to: 78, honours: [] }] };
    expect(withCallUps(bio, calls).nationalTeams.map(s => [s.team, s.range])).toEqual([['WC(Russia)', 'S78-S84']]);
  });

  it('says went undrafted without a draft record, and transferred between schools', () => {
    const c: Career = { stints: [
      { kind: 'college', team: 'Duke', range: 'S60-S61', from: 60, to: 61, honours: [] },
      { kind: 'college', team: 'Kansas', range: 'S62-S63', from: 62, to: 63, honours: [] },
      { kind: 'd2', team: 'D2(Berlin)', range: 'S64-S66', from: 64, to: 66, honours: [] },
    ], nationalTeams: [], hof: null, other: [] };
    const st = tributeStages(c, totals(), 80, ctx());
    expect(st[0].ending).toBe('Transferred to Kansas');
    expect(st[1].headline).toBe('Transferred to Kansas');
    expect(st[1].ending).toBe('Went undrafted');
    expect(st[2].headline).toBe('Played for Berlin in D2');
    expect(tributeStages(c, totals(), 80, ctx({ d2Draft: 'Drafted S64, #3 by Berlin' }))[1].ending).toBe('Drafted S64, #3 by Berlin');
  });
});
