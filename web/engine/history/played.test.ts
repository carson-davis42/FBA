import { describe, expect, it } from 'vitest';
import type { GameResult, JcPostseasonFile } from '../shared/types';
import { jcGameByNo, jcGameBySeries, teamTotals } from './played';

const result = (gameNo: number, home: string, away: string): GameResult => ({ gameNo, home, away, homePts: 60, awayPts: 50 });
const slot = (id: string, round: number, gameNo: number, home: string, away: string, next: { id: string; side: 'home' | 'away' } | null) =>
  ({ id, round, region: 0, home, away, homeSeed: 1, awaySeed: 2, next, result: result(gameNo, home, away) });
const mm = {
  id: 'mm', kind: 'mm' as const, name: 'March Madness', champion: 'A',
  games: [
    slot('final', 2, 3135, 'A', 'C', null),
    slot('low', 1, 3134, 'C', 'D', { id: 'final', side: 'away' }),
    slot('high', 1, 3133, 'A', 'B', { id: 'final', side: 'home' }),
  ],
};
const file = { conf: [], nit: null, mm } as unknown as JcPostseasonFile;

describe('played tournament games', () => {
  it('finds a game by its box in the season record, home feeder first, and by game number', () => {
    expect(jcGameBySeries(file, 'mm', 'R1-1')?.result.gameNo).toBe(3133);
    expect(jcGameBySeries(file, 'mm', 'R1-2')?.result.gameNo).toBe(3134);
    expect(jcGameBySeries(file, 'mm', 'R2-1')?.result.gameNo).toBe(3135);
    expect(jcGameBySeries(file, 'nit', 'R1-1')).toBeNull();
    expect(jcGameByNo(file, 3134)?.game.id).toBe('low');
    expect(jcGameByNo(file, 1)).toBeNull();
  });

  it('keeps shooting totals empty for games that recorded none', () => {
    const games = [{ ...result(1, 'A', 'B'), box: { home: [{ playerId: 'x', pts: 10 }], away: [] } }];
    expect(teamTotals(games, 'A')).toEqual([{ playerId: 'x', gp: 1, pts: 10, att: null, def: null, stops: null, allowed: null }]);
    expect(teamTotals(games, 'B')).toEqual([]);
  });
});
