import type { PickCondition } from '../shared/types';
import { futureSeasons, owedFrom } from './picks';
import type { RosterState } from './state';
import type { TradeAsset } from './trade';
import { assessTrade } from './tradeValue';

/** The protections a made-fair pick is tried with: none, top-N protected for a few N, and lottery protected. */
export const FAIR_CONDITIONS: PickCondition[] = [
  { kind: 'none' }, { kind: 'top', n: 3 }, { kind: 'top', n: 5 }, { kind: 'top', n: 8 }, { kind: 'top', n: 12 }, { kind: 'lottery' },
];

/** The most picks one proposal adds. */
const MAX_PICKS = 3;
/** The most proposals kept (the button cycles through them). */
const MAX_PROPOSALS = 200;

export interface FairProposal {
  /** The picks to add to the trade, from the team that comes out ahead to the team that comes out furthest behind. */
  picks: TradeAsset[];
  /** How far from even the trade is with them added (0 to 1; at most 0.1 is "fair"). */
  imbalance: number;
}

export interface FairResult {
  /** Fair proposals first (fewest picks, then closest to even); only the closest approximations when no set of picks makes it fair. */
  proposals: FairProposal[];
  /** False when none of the proposals reaches "fair". */
  reachesFair: boolean;
  /** Who gives the picks and who gets them; null when the trade is already fair or has no two sides. */
  from: string | null;
  to: string | null;
}

const NONE: FairResult = { proposals: [], reachesFair: false, from: null, to: null };

/** One pick the favoured team could add: an own pick of a season (with its protection to be chosen), or a pick it holds from another team. */
type Slot = { kind: 'own'; season: number } | { kind: 'held'; obligationId: string };

/**
 * Picks that even out a trade. The team coming out ahead sends the team coming out furthest behind one to three of its picks (its own, in any
 * season it hasn't already traded away, with or without a protection, or picks it holds), found by scoring each set with the fairness meter.
 * `assets` is the trade as it stands (own picks carry their conditions). Deterministic: the same trade always gives the same list.
 */
export function fairProposals(state: RosterState, input: { teams: string[]; assets: TradeAsset[] }): FairResult {
  const now = assessTrade(state, input);
  if (!now || now.verdict === 'fair' || now.sides.length < 2) return NONE;
  const ahead = now.sides.reduce((m, s) => (s.net > m.net ? s : m), now.sides[0]);
  const behind = now.sides.reduce((m, s) => (s.net < m.net ? s : m), now.sides[0]);
  if (ahead.teamId === behind.teamId) return NONE;
  const from = ahead.teamId;
  const to = behind.teamId;

  const used = new Set(input.assets.flatMap(a => (a.kind === 'ownPick' && a.from === from ? [`own-${a.season}`] : a.kind === 'pick' ? [`held-${a.obligationId}`] : [])));
  const slots: Slot[] = [
    ...futureSeasons(state.season).filter(s => !used.has(`own-${s}`) && owedFrom(state.picks.obligations, s, from).length === 0).map(season => ({ kind: 'own', season }) as Slot),
    ...state.picks.obligations.filter(o => o.owner === from && !used.has(`held-${o.id}`)).map(o => ({ kind: 'held', obligationId: o.id }) as Slot),
  ];
  const options = (slot: Slot): TradeAsset[] => (slot.kind === 'own'
    ? FAIR_CONDITIONS.map(condition => ({ kind: 'ownPick', season: slot.season, from, to, condition }) as TradeAsset)
    : [{ kind: 'pick', obligationId: slot.obligationId, from, to }]);

  const found: FairProposal[] = [];
  const grow = (start: number, chosen: TradeAsset[]): void => {
    if (chosen.length > 0) {
      const a = assessTrade(state, { teams: input.teams, assets: [...input.assets, ...chosen] });
      if (a) found.push({ picks: chosen, imbalance: a.imbalance });
    }
    if (chosen.length === MAX_PICKS) return;
    for (let i = start; i < slots.length; i++) for (const option of options(slots[i])) grow(i + 1, [...chosen, option]);
  };
  grow(0, []);

  const order = (a: FairProposal, b: FairProposal) => a.picks.length - b.picks.length || a.imbalance - b.imbalance;
  const fair = found.filter(p => p.imbalance <= 0.1).sort(order);
  if (fair.length > 0) return { proposals: fair.slice(0, MAX_PROPOSALS), reachesFair: true, from, to };
  const closest = [...found].sort((a, b) => a.imbalance - b.imbalance || a.picks.length - b.picks.length);
  return { proposals: closest.slice(0, MAX_PROPOSALS), reachesFair: false, from, to };
}
