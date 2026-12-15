import type { Bracket, JcPostseasonFile } from '../shared/types';
import { BOTTOM, TOP } from './regions';

type Field = NonNullable<JcPostseasonFile['field']>;

/** One reveal on Selection Sunday: a spot of a region (seed 1 down to 16), one of the bubble lists, or an NIT team. */
export type RevealStep =
  | { kind: 'spot'; region: number; id: string }
  | { kind: 'bubble'; section: 'in' | 'eight' | 'out' }
  | { kind: 'nit'; id: string };

/** Changes whenever the field does (a re-draw or a swap), so a saved reveal does not carry over to a different field. */
export const fieldFingerprint = (f: Field): string =>
  [...f.mm.teams, '|', ...f.mm.firstFour.flatMap(g => g.teams), '|', ...f.nit.teams].join(',');

/** The NIT field in bracket order (each first-round game's two teams, region by region) when its bracket is known, else as the field lists it. */
function nitOrder(f: Field, nit: Bracket | null): string[] {
  if (!nit) return f.nit.teams;
  const inField = new Set(f.nit.teams);
  const seen = new Set<string>();
  for (const g of nit.games.filter(x => x.round === 1)) for (const id of [g.home, g.away]) if (id && inField.has(id)) seen.add(id);
  return [...seen, ...f.nit.teams.filter(id => !seen.has(id))];
}

/** The reveal order: region 1 to 4, top to bottom of each; then First Four In, Last Eight In and First Four Out; then the NIT field (in bracket order when `nit` is given). */
export function revealPlan(f: Field, nit: Bracket | null = null): RevealStep[] {
  const steps: RevealStep[] = [];
  // Each region top to bottom of the bracket: game 1's two teams (1 and 16), then game 2's (8 and 9), and so on.
  f.mm.regions.forEach((reg, region) => {
    TOP.forEach((top, g) => {
      steps.push({ kind: 'spot', region, id: reg[top] });
      steps.push({ kind: 'spot', region, id: reg[BOTTOM[g]] });
    });
  });
  for (const section of ['in', 'eight', 'out'] as const) steps.push({ kind: 'bubble', section });
  nitOrder(f, nit).forEach(id => steps.push({ kind: 'nit', id }));
  return steps;
}
