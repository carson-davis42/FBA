import { describe, expect, it } from 'vitest';
import { applyBatch } from './batch';
import { payroll } from './rules';
import { baseState } from './testFixtures';
import type { RosterEntry } from '../shared/types';

const ctx = { batchId: 'b1' };
const player = (playerId: string, position: RosterEntry['position'], amount: number): RosterEntry =>
  ({ playerId, position, rating: 70, age: 25, points: 0, contractEnd: 81, contractAmount: amount });

/** BOS with four players on $5 each (payroll $20 of the $25 cap); the C is vacant. */
function state() {
  const s = baseState();
  const bos = [player('p00001', 'PG', 5), player('p00002', 'SG', 5), player('p00003', 'SF', 5), player('p00004', 'PF', 5)];
  return { ...s, fba: { ...s.fba, teams: { ...s.fba.teams, BOS: bos } } };
}
const raise = (playerId: string, by: number) => ({ kind: 'extend' as const, teamId: 'BOS', playerId, amount: 5 + by, seasons: 1 });

describe('applyBatch', () => {
  it('applies each move on the result of the one before and writes every document they changed', () => {
    const s = state();
    const r = applyBatch(s, [raise('p00001', 2), raise('p00002', 2)], ctx);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const bos = r.state.fba.teams.BOS;
    expect(bos.find(e => e.playerId === 'p00001')).toMatchObject({ contractEnd: 82, contractAmount: 7 });
    expect(bos.find(e => e.playerId === 'p00002')).toMatchObject({ contractEnd: 82, contractAmount: 7 });
    expect(payroll(bos, s.season)).toBe(24);
    expect(r.changed).toEqual(expect.arrayContaining(['fba', 'fbaTx']));
    expect(r.state.fbaTx.entries.filter(e => e.batchId === 'b1')).toHaveLength(2);
    expect(r.label).toMatch(/^2 roster moves/);
  });

  it('checks the cap on the finished roster: each raise is fine alone, all three together pass it', () => {
    const s = state();
    for (const id of ['p00001', 'p00002', 'p00003']) expect(applyBatch(s, [raise(id, 2)], ctx).ok).toBe(true);
    const all = applyBatch(s, [raise('p00001', 2), raise('p00002', 2), raise('p00003', 2)], ctx);
    expect(all.ok).toBe(false);
    if (!all.ok) expect(all.problems).toEqual(['BOS: Payroll would be $26 (cap $25)']);
  });

  it('a release earlier in the batch makes room for the raises after it', () => {
    const s = state();
    const raises = [raise('p00001', 3), raise('p00002', 3), raise('p00003', 3)];
    expect(applyBatch(s, raises, ctx).ok).toBe(false);
    const r = applyBatch(s, [{ kind: 'release', league: 'fba', teamId: 'BOS', playerId: 'p00004' }, ...raises], ctx);
    expect(r.ok).toBe(true);
    if (r.ok) expect(payroll(r.state.fba.teams.BOS, s.season)).toBe(24);
  });

  it('a release queued after the raises still makes room for them', () => {
    const s = state();
    const raises = [raise('p00001', 3), raise('p00002', 3), raise('p00003', 3)];
    const release = { kind: 'release' as const, league: 'fba' as const, teamId: 'BOS', playerId: 'p00004' };
    const r = applyBatch(s, [...raises, release], ctx);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(payroll(r.state.fba.teams.BOS, s.season)).toBe(24);
    }
  });

  it('lets two moves that are each over the cap alone be valid together', () => {
    // Payroll $27 (over the cap, as after trades): each $1 pay cut leaves $26, both leave $25.
    const base = state();
    const s = { ...base, fba: { ...base.fba, teams: { ...base.fba.teams, BOS: [...base.fba.teams.BOS, player('p00005', 'C', 7)] } } };
    expect(payroll(s.fba.teams.BOS, s.season)).toBe(27);
    const cut = (id: string) => ({ kind: 'extend' as const, teamId: 'BOS', playerId: id, amount: 4, seasons: 1 });
    expect(applyBatch(s, [cut('p00001')], ctx).ok).toBe(false);
    expect(applyBatch(s, [cut('p00002')], ctx).ok).toBe(false);
    const both = applyBatch(s, [cut('p00001'), cut('p00002')], ctx);
    expect(both.ok).toBe(true);
    if (both.ok) expect(payroll(both.state.fba.teams.BOS, s.season)).toBe(25);
  });

  it('refuses a batch that still ends over the cap, naming the team', () => {
    const base = state();
    const s = { ...base, fba: { ...base.fba, teams: { ...base.fba.teams, BOS: [...base.fba.teams.BOS, player('p00005', 'C', 7)] } } };
    const r = applyBatch(s, [{ kind: 'extend', teamId: 'BOS', playerId: 'p00001', amount: 4, seasons: 1 }], ctx);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.problems).toEqual(['BOS: Payroll would be $26 (cap $25)']);
  });

  it('still checks everything else move by move', () => {
    const r = applyBatch(state(), [{ kind: 'extend', teamId: 'BOS', playerId: 'p00001', amount: 1, seasons: 1 }], ctx);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.problems[0]).toMatch(/^Move 1: Pay can decrease by at most \$1/);
  });

  it('refuses an empty batch and a move on someone already released', () => {
    const s = state();
    expect(applyBatch(s, [], ctx).ok).toBe(false);
    const twice = applyBatch(s, [
      { kind: 'release', league: 'fba', teamId: 'BOS', playerId: 'p00001' },
      { kind: 'cut', league: 'fba', teamId: 'BOS', playerId: 'p00001' },
    ], ctx);
    expect(twice.ok).toBe(false);
  });
});
