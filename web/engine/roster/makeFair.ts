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
  /** The picks to add to the trade, each sent by a team that comes out ahead to a team that comes out behind. */
  picks: TradeAsset[];
  /** How far from even the trade is with them added (0 to 1; at most 0.1 is "fair"). */
  imbalance: number;
}

export interface FairResult {
  /** Fair proposals first (fewest picks, then closest to even); only the closest approximations when no set of picks makes it fair. */
  proposals: FairProposal[];
  /** False when none of the proposals reaches "fair". */
  reachesFair: boolean;
  /** The teams that come out ahead and so give the picks; empty when the trade is already fair or has no assets. */
  givers: string[];
}

const NONE: FairResult = { proposals: [], reachesFair: false, givers: [] };

/** One pick a team that is ahead could add: its own pick of a season (with its protection to be chosen), or a pick it holds from another team. */
type Slot = { giver: string; kind: 'own'; season: number } | { giver: string; kind: 'held'; obligationId: string };

/**
 * Picks that even out a trade of two or more teams. Each team coming out ahead sends the teams coming out behind one to three picks in all (its own, in any
 * season it hasn't already traded away, with or without a protection, or picks it holds), found by scoring each set with the fairness meter.
 * `assets` is the trade as it stands (own picks carry their conditions). Deterministic: the same trade always gives the same list.
 */
export function fairProposals(state: RosterState, input: { teams: string[]; assets: TradeAsset[] }): FairResult {
  const now = assessTrade(state, input);
  if (!now || now.verdict === 'fair' || now.sides.length < 2) return NONE;
  const givers = now.sides.filter(s => s.net > 0).map(s => s.teamId);
  const takers = now.sides.filter(s => s.net < 0).map(s => s.teamId);
  if (givers.length === 0 || takers.length === 0) return NONE;

  const used = new Set(input.assets.flatMap(a => (a.kind === 'ownPick' ? [`${a.from}-own-${a.season}`] : a.kind === 'pick' ? [`held-${a.obligationId}`] : [])));
  const slots: Slot[] = givers.flatMap(giver => [
    ...futureSeasons(state.season).filter(s => !used.has(`${giver}-own-${s}`) && owedFrom(state.picks.obligations, s, giver).length === 0).map(season => ({ giver, kind: 'own', season }) as Slot),
    ...state.picks.obligations.filter(o => o.owner === giver && !used.has(`held-${o.id}`)).map(o => ({ giver, kind: 'held', obligationId: o.id }) as Slot),
  ]);
  const options = (slot: Slot): TradeAsset[] => takers.flatMap(to => (slot.kind === 'own'
    ? FAIR_CONDITIONS.map(condition => ({ kind: 'ownPick', season: slot.season, from: slot.giver, to, condition }) as TradeAsset)
    : [{ kind: 'pick', obligationId: slot.obligationId, from: slot.giver, to } as TradeAsset]));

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
  if (fair.length > 0) return { proposals: fair.slice(0, MAX_PROPOSALS), reachesFair: true, givers };
  const closest = [...found].sort((a, b) => a.imbalance - b.imbalance || a.picks.length - b.picks.length);
  return { proposals: closest.slice(0, MAX_PROPOSALS), reachesFair: false, givers };
}
