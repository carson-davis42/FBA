import { extendPlayer, releasePlayer } from './moves';
import { fail, type DocKey, type MoveContext, type MoveResult, type RosterState } from './state';

/** One roster move waiting in a batch: an extension, or a release or cut. */
export type BatchAction =
  | { kind: 'extend'; teamId: string; playerId: string; amount: number; seasons: number }
  | { kind: 'release' | 'cut'; league: 'fba' | 'fbad2'; teamId: string; playerId: string };

/**
 * Applies the moves in order, each on the state the one before left, so the cap, the contract limits and who is still on the team are checked
 * against everything already queued (two extensions that together pass the cap fail on the second). All of them are valid or none is applied.
 */
export function applyBatch(state: RosterState, actions: BatchAction[], ctx: MoveContext): MoveResult {
  if (actions.length === 0) return fail(['Nothing is queued']);
  let current = state;
  const changed = new Set<DocKey>();
  const warnings: string[] = [];
  const labels: string[] = [];
  for (const [i, a] of actions.entries()) {
    const r = a.kind === 'extend'
      ? extendPlayer(current, { teamId: a.teamId, playerId: a.playerId, amount: a.amount, seasons: a.seasons }, ctx)
      : releasePlayer(current, { league: a.league, teamId: a.teamId, playerId: a.playerId, kind: a.kind === 'cut' ? 'cut' : 'released' }, ctx);
    if (!r.ok) return fail(r.problems.map(p => `Move ${i + 1}: ${p}`));
    current = r.state;
    r.changed.forEach(k => changed.add(k));
    warnings.push(...r.warnings);
    labels.push(r.label);
  }
  return {
    ok: true,
    state: current,
    changed: [...changed],
    label: actions.length === 1 ? labels[0] : `${actions.length} roster moves: ${labels.join('; ')}`,
    warnings: [...new Set(warnings)],
  };
}
