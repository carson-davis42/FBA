import { beforeAll, describe, expect, it } from 'vitest';
import { mulberry32 } from '../d2/random';
import { playPostToEnd, tournamentProblem } from './postseason';
import { namesNeeded } from './start';
import type { JcState } from './state';
import { jcReadyForNit } from './testFixtures';

let ready: JcState;
beforeAll(() => { ready = jcReadyForNit(); }, 300000);

/** The state with these players stripped of their names. */
function unname(s: JcState, ids: string[]): JcState {
  const players = { ...s.players.players };
  for (const id of ids) players[id] = { ...players[id], name: null };
  return { ...s, players: { ...s.players, players } };
}

describe('names before the tournaments', () => {
  it('asks for a name for a winner of any award, whatever his rating', () => {
    const someone = Object.values(ready.rosters.teams).flat().find(e => e.playerId && e.rating !== null && e.rating < 76 && !namesNeeded(ready).some(n => n.playerId === e.playerId))!;
    const id = someone.playerId!;
    const bare = unname(ready, [id]);
    expect(namesNeeded(bare).some(n => n.playerId === id)).toBe(false);
    const awards = bare.awards!;
    const withAward = (patch: Partial<typeof awards>) => namesNeeded({ ...bare, awards: { ...awards, ...patch } }).find(n => n.playerId === id);
    expect(withAward({ national: awards.national.map((a, i) => (i === 0 ? { ...a, playerId: id } : a)) })?.reason).toBe('award');
    expect(withAward({ allAmerican: [{ team: 1, slots: [{ slot: 'ANY', playerId: id }] }] as NonNullable<typeof awards.allAmerican> })?.reason).toBe('award');
    expect(withAward({ mvp: { mm: null, nit: id } })?.reason).toBe('award');
  });

  it('holds the NIT until every such player is named', () => {
    expect(tournamentProblem(ready, 'nit')).toBeNull();
    const winner = ready.awards!.national[0].playerId!;
    const bare = unname(ready, [winner]);
    expect(tournamentProblem(bare, 'nit')).toBe('Name the 1 player who has earned a name before the NIT starts');
    const played = playPostToEnd(bare, 'nit', mulberry32(1));
    expect(played.ok).toBe(false);
  });
});
