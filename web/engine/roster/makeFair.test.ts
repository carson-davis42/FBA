import { describe, expect, it } from 'vitest';
import type { PickObligation } from '../shared/types';
import { FAIR_CONDITIONS, fairProposals } from './makeFair';
import { baseState } from './testFixtures';
import { makeTrade, type TradeAsset } from './trade';
import { assessTrade } from './tradeValue';

const ctx = { batchId: 'b1' };
/** BOS sends Gabriel Greenwood (95) to MON for nothing: lopsided toward MON. */
const gift = (from = 'BOS', to = 'MON'): { teams: string[]; assets: TradeAsset[] } => ({ teams: [from, to], assets: [{ kind: 'player', playerId: 'p00001', from, to }] });
const owed = (over: Partial<PickObligation>): PickObligation => ({
  id: 'o1', season: 81, originalTeam: 'CAR', owner: 'MON', condition: { kind: 'none' }, originalCondition: { kind: 'none' }, originSeason: 81, priority: 1, rolls: [], note: '', ...over,
});

describe('fairProposals', () => {
  it('has nothing to add to a trade that is already fair, or one with no assets', () => {
    const s = baseState();
    expect(fairProposals(s, { teams: ['BOS', 'MON'], assets: [] }).proposals).toEqual([]);
    s.fba.teams.CAR[1] = { playerId: 'p00007', position: 'SG', rating: 67, age: 25, points: 0, contractEnd: 78, contractAmount: 1 };
    const even = { teams: ['BOS', 'CAR'], assets: [
      { kind: 'player', playerId: 'p00003', from: 'BOS', to: 'CAR' }, { kind: 'player', playerId: 'p00007', from: 'CAR', to: 'BOS' },
    ] as TradeAsset[] };
    expect(assessTrade(s, even)!.verdict).toBe('fair');
    expect(fairProposals(s, even)).toEqual({ proposals: [], reachesFair: false, needed: false });
  });

  it('has the team that comes out ahead send picks to the other, found with the fairness meter', () => {
    const s = baseState();
    const input = gift();
    expect(assessTrade(s, input)!.favoured).toBe('MON');
    const r = fairProposals(s, input);
    expect(r.needed).toBe(true);
    expect(r.proposals.length).toBeGreaterThan(1);
    for (const p of r.proposals) {
      expect(p.picks.length).toBeGreaterThanOrEqual(1);
      expect(p.picks.length).toBeLessThanOrEqual(3);
      expect(p.picks.every(a => a.from === 'MON' && a.to === 'BOS')).toBe(true);
      expect(assessTrade(s, { teams: input.teams, assets: [...input.assets, ...p.picks] })!.imbalance).toBeCloseTo(p.imbalance, 9);
    }
    if (r.reachesFair) expect(r.proposals.every(p => p.imbalance <= 0.1)).toBe(true);
  });

  it('offers different picks and protections one after another, fewest picks and closest to even first, with no repeats', () => {
    const s = baseState();
    const { proposals } = fairProposals(s, gift());
    const key = (p: (typeof proposals)[number]) => JSON.stringify(p.picks);
    expect(new Set(proposals.map(key)).size).toBe(proposals.length);
    const sizes = proposals.map(p => p.picks.length);
    expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
    const conditions = new Set(proposals.flatMap(p => p.picks.map(a => (a.kind === 'ownPick' ? a.condition.kind : 'held'))));
    expect(conditions.size).toBeGreaterThan(1);
  });

  it('moves different picks on the next click, not just a new protection', () => {
    const { proposals } = fairProposals(baseState(), gift());
    const picks = (i: number) => proposals[i].picks.map(a => (a.kind === 'ownPick' ? a.season : a.kind)).join('+');
    expect(picks(1)).not.toBe(picks(0));
  });

  it('is the same every time for the same trade', () => {
    const s = baseState();
    expect(fairProposals(s, gift())).toEqual(fairProposals(s, gift()));
  });

  it("never offers a pick the team has already traded away, nor one already in the trade", () => {
    const s = baseState();
    s.picks = { ...s.picks, obligations: [owed({ originalTeam: 'MON', owner: 'CAR', season: 80 })] };
    const input = { ...gift(), assets: [...gift().assets, { kind: 'ownPick', season: 81, from: 'MON', to: 'BOS', condition: { kind: 'none' } } as TradeAsset] };
    const { proposals } = fairProposals(s, input);
    const seasons = new Set(proposals.flatMap(p => p.picks.flatMap(a => (a.kind === 'ownPick' ? [a.season] : []))));
    expect(seasons.has(80)).toBe(false);
    expect(seasons.has(81)).toBe(false);
    expect([...seasons].every(x => [82, 83].includes(x))).toBe(true);
  });

  it('can include a pick the team holds from another team', () => {
    const s = baseState();
    s.picks = { ...s.picks, obligations: [owed({ id: 'held-1', originalTeam: 'CAR', owner: 'MON', season: 80 })] };
    const { proposals } = fairProposals(s, gift());
    expect(proposals.some(p => p.picks.some(a => a.kind === 'pick' && a.obligationId === 'held-1'))).toBe(true);
  });

  it('gives the closest approximations when no picks can make it fair', () => {
    const s = baseState();
    // MON has traded every season of its own picks away, so nothing is left to send.
    s.picks = { ...s.picks, obligations: [80, 81, 82, 83].map(season => owed({ id: `x${season}`, season, originalTeam: 'MON', owner: 'CAR' })) };
    expect(fairProposals(s, gift()).proposals).toEqual([]);
  });

  it('works for three teams: the teams ahead send picks to the teams behind', () => {
    const s = baseState();
    // BOS sends its star to MON, CAR sends nothing: MON is ahead, BOS is behind, CAR is even.
    const input = { teams: ['BOS', 'CAR', 'MON'], assets: gift().assets };
    const r = fairProposals(s, input);
    expect(r.needed).toBe(true);
    expect(r.proposals.length).toBeGreaterThan(1);
    for (const p of r.proposals) expect(p.picks.every(a => a.from === 'MON' && a.to === 'BOS')).toBe(true);
    // Two teams ahead: each can give.
    const two = { teams: ['BOS', 'CAR', 'MON'], assets: [
      { kind: 'player', playerId: 'p00001', from: 'BOS', to: 'MON' }, { kind: 'player', playerId: 'p00005', from: 'BOS', to: 'CAR' },
    ] as TradeAsset[] };
    const r2 = fairProposals(s, two);
    expect(r2.needed).toBe(true);
    expect(r2.proposals.every(p => p.picks.every(a => a.from !== 'BOS' && a.to === 'BOS' || a.to === 'CAR' || a.to === 'MON'))).toBe(true);
    const m = makeTrade(s, { league: 'fba', teams: input.teams, assets: [...input.assets, ...r.proposals[0].picks] }, ctx);
    expect(m.ok).toBe(true);
  });

  it('adds picks the trade accepts', () => {
    const s = baseState();
    const input = gift();
    const [first] = fairProposals(s, input).proposals;
    const r = makeTrade(s, { league: 'fba', teams: input.teams, assets: [...input.assets, ...first.picks] }, ctx);
    expect(r.ok).toBe(true);
  });

  it('has picks go both ways, or swaps them, when the gap is smaller than the picks of the team ahead', () => {
    let bothWays = false, swapped = false;
    for (let rating = 68; rating <= 78; rating++) {
      const s = baseState();
      s.fba.teams.CAR[1] = { playerId: 'p00007', position: 'SG', rating, age: 25, points: 0, contractEnd: 78, contractAmount: 1 };
      const input = { teams: ['BOS', 'CAR'], assets: [
        { kind: 'player', playerId: 'p00003', from: 'BOS', to: 'CAR' }, { kind: 'player', playerId: 'p00007', from: 'CAR', to: 'BOS' },
      ] as TradeAsset[] };
      const r = fairProposals(s, input);
      for (const p of r.proposals) {
        if (r.reachesFair) expect(assessTrade(s, { teams: input.teams, assets: [...input.assets, ...p.picks] })!.verdict).toBe('fair');
        if (new Set(p.picks.map(a => a.from)).size === 2) bothWays = true;
        if (p.picks.some(a => a.kind === 'ownPick' && a.condition.kind === 'swap')) swapped = true;
      }
    }
    expect({ bothWays, swapped }).toEqual({ bothWays: true, swapped: true });
  });

  it('never offers anything further from even than the trade as it stands', () => {
    const s = baseState();
    // Only MON has a pick left, and it is far bigger than the small gap between these two players.
    s.picks = { ...s.picks, obligations: [
      ...[80, 81, 82, 83].map(season => owed({ id: `m${season}`, season, originalTeam: 'MON', owner: 'AMS' })),
      ...[80, 81, 82, 83].map(season => owed({ id: `b${season}`, season, originalTeam: 'BOS', owner: 'AMS' })),
    ] };
    const input = { teams: ['BOS', 'MON'], assets: [{ kind: 'player', playerId: 'p00001', from: 'BOS', to: 'MON' }] as TradeAsset[] };
    const now = assessTrade(s, input)!;
    for (const p of fairProposals(s, input).proposals) expect(p.imbalance).toBeLessThan(now.imbalance);
    expect(fairProposals(s, input).proposals).toEqual([]);
  });

  it('tries every protection', () => {
    expect(FAIR_CONDITIONS.map(c => c.kind)).toEqual(['none', 'top', 'top', 'top', 'top', 'lottery']);
    // Pick swaps are tried too, the receiver getting the better pick.
    const swaps = fairProposals(baseState(), gift()).proposals.flatMap(p => p.picks).filter(a => a.kind === 'ownPick' && a.condition.kind === 'swap');
    for (const a of swaps) expect(a.kind === 'ownPick' && a.condition.kind === 'swap' && a.condition.betterTo).toBe(a.to);
  });
});
