import { describe, expect, it } from 'vitest';
import type { Career } from '../history/career';
import { AWARD_KEYS, type AwardKey } from '../shared/types';
import { careerScore, tributeSteps } from './tribute';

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
  it('gives a short career few steps and a decorated one many', () => {
    const a = tributeSteps(who, small, totals(), 80);
    const b = tributeSteps(who, star, totals({ MVP: 3, CHAMPION: 4 }), 80);
    expect(a.map(s => s.kind)).toEqual(['intro', 'stint', 'close']);
    expect(b.map(s => s.kind)).toEqual(['intro', 'stint', 'honours', 'stint', 'honours', 'stint', 'hof', 'close']);
    expect(b[b.length - 1].lines).toContain('3× MVP');
    expect(b[4].lines).toEqual(['MVP: S70, S71, S72', '8× All-Star']);
  });
});
