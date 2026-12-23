import { describe, expect, it } from 'vitest';
import type { DraftFile, DraftHistoryDraft, RostersFile } from '../shared/types';
import { rookieClass, suggestRookieRatings, type RookieClass } from './rookieTrend';

const cls = (season: number, ratings: number[]): RookieClass => ({ season, points: ratings.map((rating, i) => ({ slot: i + 1, rating })) });

describe('suggestRookieRatings', () => {
  it('weights recent classes more but does not ignore older ones', () => {
    const last = cls(80, [90, 80, 70, 60]);
    const older = cls(79, [80, 70, 60, 55]);
    const s = suggestRookieRatings([last, older], 4, 81);
    // 90 and 80 weigh 1 and 0.75: (90 + 60) / 1.75 = 85.7
    expect(s[0]).toBe(86);
    expect(s[0]).toBeLessThan(90);
    expect(s[0]).toBeGreaterThan(80);
  });
  it('never rises down the order and stays between 55 and 99', () => {
    const s = suggestRookieRatings([cls(80, [99, 99, 50]), cls(79, [99, 60, 99])], 3, 81);
    expect(s.every((v, i) => v !== null && (i === 0 || v <= s[i - 1]!))).toBe(true);
    expect(Math.min(...(s as number[]))).toBeGreaterThanOrEqual(55);
  });
  it('goes on while any class rated a player there, and stops after the last rated rank', () => {
    const s = suggestRookieRatings([cls(80, [80, 75, 70, 65, 60]), cls(79, [78, 72])], 8, 81);
    expect(s.slice(0, 2).every(v => v !== null)).toBe(true);
    expect(s.slice(2, 5).every(v => v !== null)).toBe(true);
    expect(s.slice(5)).toEqual([null, null, null]);
    expect(s[4]).toBe(60);
  });
  it('is all empty with no past classes', () => {
    expect(suggestRookieRatings([], 3, 81)).toEqual([null, null, null]);
  });
});

describe('rookieClass', () => {
  const draft = { picks: [{ slot: 1, owner: 'A', originalTeam: 'A', playerId: 'p00001' }, { slot: 2, owner: 'B', originalTeam: 'B', playerId: 'p00002' }, { slot: 3, owner: 'C', originalTeam: 'C', playerId: 'p00003' }], rookieRatings: { p00001: 80, p00002: 75, p00003: 70 } } as unknown as DraftFile;
  it('reads typed rookie ratings by draft slot', () => {
    expect(rookieClass(80, draft, null, null)?.points).toEqual([{ slot: 1, rating: 80 }, { slot: 2, rating: 75 }, { slot: 3, rating: 70 }]);
  });
  it('falls back to the roster rating of each drafted player', () => {
    const history = { season: 79, kind: 'draft', picks: [1, 2, 3, 4].map(n => ({ pick: n, playerId: `p0000${n}`, name: 'x', pos: 'PG', teamId: null, teamName: null, viaTeamId: null, detail: null, college: null })) } as DraftHistoryDraft;
    const roster = { teams: { A: [{ playerId: 'p00001', rating: 83 }, { playerId: 'p00002', rating: null }, { playerId: 'p00003', rating: 77 }, { playerId: 'p00004', rating: 70 }] } } as unknown as RostersFile;
    expect(rookieClass(79, null, history, roster)?.points).toEqual([{ slot: 1, rating: 83 }, { slot: 3, rating: 77 }, { slot: 4, rating: 70 }]);
  });
  it('returns null when there are too few rated players to show a trend', () => {
    expect(rookieClass(79, null, null, null)).toBeNull();
  });
});
