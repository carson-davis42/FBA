import { describe, expect, it } from 'vitest';
import type { DraftPick, RosterEntry } from '../shared/types';
import { tradeSuitors } from './tradeInterest';

const held = (position: RosterEntry['position'], contractEnd: number): RosterEntry => ({ playerId: `${position}${contractEnd}`, position, rating: 70, age: 25, points: 0, contractEnd } as RosterEntry);
/** A team with every position under contract except the ones listed. */
const team = (open: RosterEntry['position'][]) => (['PG', 'SG', 'SF', 'PF', 'C'] as const).filter(p => !open.includes(p)).map(p => held(p, 82));
const pick = (slot: number, owner: string, playerId: string | null = null): DraftPick => ({ slot, owner, originalTeam: owner, playerId });
const board = [{ playerId: 'a', position: 'PG' as const }, { playerId: 'b', position: 'C' as const }, { playerId: 'c', position: 'SG' as const }];

describe('tradeSuitors', () => {
  const picks = [pick(1, 'T1'), pick(2, 'T2'), pick(3, 'T3'), pick(4, 'T4'), pick(5, 'T5', 'done')];
  const rosters = { T1: team(['PG']), T2: team(['PG', 'C']), T3: team(['PG', 'C']), T4: team(['SF']), T5: team(['PG']) };

  it('lists later-picking teams whose needs a top prospect fills, keenest first, then earliest pick', () => {
    const s = tradeSuitors(picks, 1, board, rosters, 81);
    expect(s.map(x => [x.teamId, x.slot, x.wants.map(w => w.position)])).toEqual([['T2', 2, ['PG', 'C']], ['T3', 3, ['PG', 'C']]]);
    expect(s[0].wants[0].prospectId).toBe('a');
  });

  it('leaves out the team on the clock, teams with no pick left and teams whose need nobody on the board plays', () => {
    const ids = tradeSuitors(picks, 1, board, rosters, 81).map(x => x.teamId);
    expect(ids).not.toContain('T1');
    expect(ids).not.toContain('T4');
    expect(ids).not.toContain('T5');
  });

  it('is empty when no prospects are left', () => {
    expect(tradeSuitors(picks, 1, [], rosters, 81)).toEqual([]);
  });
});
