import { extendPlayer, releasePlayer } from './moves';
import { capProblem, payroll, TRADE_CAP } from './rules';
import { fail, type DocKey, type MoveContext, type MoveResult, type RosterState } from './state';

/** One roster move waiting in a batch: an extension, or a release or cut. */
export type BatchAction =
  | { kind: 'extend'; teamId: string; playerId: string; amount: number; seasons: number }
  | { kind: 'release' | 'cut'; league: 'fba' | 'fbad2'; teamId: string; playerId: string };

/**
 * Applies the moves in the order queued, then checks the payroll ceiling ($27, as for trades) once, on the finished roster, for each team that has
 * an extension. A move may be over the ceiling on its own and still belong to a batch: two $1 pay cuts that each leave a team at $28 together
 * bring it to $27, so the ceiling is not checked between them. Everything else (who is on the team, contract length and pay limits) is checked move by move.
 * All of them are valid or none is applied.
 */
export function applyBatch(state: RosterState, actions: BatchAction[], ctx: MoveContext): MoveResult {
  if (actions.length === 0) return fail(['Nothing is queued']);
  const step: MoveContext = { ...ctx, ignoreCap: true };
  let current = state;
  const changed = new Set<DocKey>();
  const warnings: string[] = [];
  const labels: string[] = [];
  const problems: string[] = [];
  for (const [i, a] of actions.entries()) {
    const r = a.kind === 'extend'
      ? extendPlayer(current, { teamId: a.teamId, playerId: a.playerId, amount: a.amount, seasons: a.seasons }, step)
      : releasePlayer(current, { league: a.league, teamId: a.teamId, playerId: a.playerId, kind: a.kind === 'cut' ? 'cut' : 'released' }, step);
    if (!r.ok) { problems.push(...r.problems.map(p => `Move ${i + 1}: ${p}`)); continue; }
    current = r.state;
    r.changed.forEach(k => changed.add(k));
    warnings.push(...r.warnings);
    labels.push(r.label);
  }
  if (problems.length) return fail(problems);
  for (const teamId of new Set(actions.filter(a => a.kind === 'extend').map(a => a.teamId))) {
    const cap = capProblem(payroll(current.fba.teams[teamId] ?? [], current.season), TRADE_CAP);
    if (cap) return fail([`${teamId}: ${cap}`]);
  }
  return {
    ok: true,
    state: current,
    changed: [...changed],
    label: actions.length === 1 ? labels[0] : `${actions.length} roster moves: ${labels.join('; ')}`,
    warnings: [...new Set(warnings)],
  };
}
