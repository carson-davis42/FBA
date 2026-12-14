import type { PickCondition } from '../shared/types';
import { futureSeasons, owedFrom } from './picks';
import type { RosterState } from './state';
import type { TradeAsset } from './trade';
import { assessTrade, FAIR_SHARE } from './tradeValue';

/** The protections a made-fair pick is tried with: none, top-N protected for a few N, and lottery protected. */
export const FAIR_CONDITIONS: PickCondition[] = [
  { kind: 'none' }, { kind: 'top', n: 3 }, { kind: 'top', n: 5 }, { kind: 'top', n: 8 }, { kind: 'top', n: 12 }, { kind: 'lottery' },
];

/** The least a pick must be worth to be offered. */
const MIN_VALUE = 0.5;
/** The most picks one proposal adds. */
const MAX_PICKS = 3;
/** The most proposals kept (the button cycles through them). */
const MAX_PROPOSALS = 200;

export interface FairProposal {
  /** The picks to add to the trade. */
  picks: TradeAsset[];
  /** How far from even the trade is with them added (0 to 1; at most 0.1 is "fair"). */
  imbalance: number;
}

export interface FairResult {
  /** Fair proposals (fewest picks, then closest to even); when no set of picks is fair, the closest ones that are still an improvement. */
  proposals: FairProposal[];
  /** False when none of the proposals reaches "fair". */
  reachesFair: boolean;
  /** False when the trade needs nothing: already fair, or with no two sides. */
  needed: boolean;
}

const NONE: FairResult = { proposals: [], reachesFair: false, needed: false };

/** One pick a team could add: its own pick of a season (with its protection and receiver to be chosen), or a pick it holds from another team. */
type Slot = { giver: string; kind: 'own'; season: number } | { giver: string; kind: 'held'; obligationId: string };

/** Which picks a proposal moves, ignoring protections. */
const picksOf = (p: FairProposal) => p.picks.map(a => (a.kind === 'ownPick' ? `${a.from}-${a.season}` : a.kind === 'pick' ? a.obligationId : '')).join('+');

/** Takes turns between the sets of picks (keeping each one's own order), so one click after another moves different picks, not just a new protection. */
function takeTurns(list: FairProposal[]): FairProposal[] {
  const groups = new Map<string, FairProposal[]>();
  for (const p of list) groups.set(picksOf(p), [...(groups.get(picksOf(p)) ?? []), p]);
  const out: FairProposal[] = [];
  for (let turn = 0; out.length < list.length; turn++) for (const g of groups.values()) if (turn < g.length) out.push(g[turn]);
  return out;
}

/** A slot filled in: who gets it, with what protection, and what the fairness meter says it is worth. */
interface Option { asset: TradeAsset & { to: string }; value: number; slot: number }

/**
 * Picks that even out a trade of two or more teams: up to three of them (own picks of any season not already traded away, with or without a protection,
 * a pick swap, or picks held from other teams), scored with the fairness meter. First only the teams ahead give picks; when that cannot be fair (the gap is smaller
 * than any pick), teams on both sides may, so a pick going back makes up the difference. A proposal is never further from even than the trade as it stands.
 * `assets` is the trade as it stands (own picks carry their conditions). Deterministic: the same trade always gives the same list.
 */
export function fairProposals(state: RosterState, input: { teams: string[]; assets: TradeAsset[] }): FairResult {
  const now = assessTrade(state, input);
  if (!now || now.verdict === 'fair' || now.sides.length < 2) return NONE;

  const used = new Set(input.assets.flatMap(a => (a.kind === 'ownPick' ? [`${a.from}-own-${a.season}`] : a.kind === 'pick' ? [`held-${a.obligationId}`] : [])));
  const slots: Slot[] = input.teams.flatMap(giver => [
    ...futureSeasons(state.season).filter(s => !used.has(`${giver}-own-${s}`) && owedFrom(state.picks.obligations, s, giver).length === 0).map(season => ({ giver, kind: 'own', season }) as Slot),
    ...state.picks.obligations.filter(o => o.owner === giver && !used.has(`held-${o.id}`)).map(o => ({ giver, kind: 'held', obligationId: o.id }) as Slot),
  ]);
  /** A swap needs the other team to still have its own pick that season. */
  const canSwapWith = (team: string, season: number) => !used.has(`${team}-own-${season}`) && owedFrom(state.picks.obligations, season, team).length === 0;
  // A pick's worth doesn't depend on what else is traded, so each option is scored once and sets of them are added up.
  const options: Option[][] = slots.map((slot, i) => input.teams.filter(to => to !== slot.giver).flatMap(to => {
    const assets = slot.kind === 'own'
      ? [...FAIR_CONDITIONS, ...(canSwapWith(to, slot.season) ? [{ kind: 'swap', otherTeam: to, betterTo: to } as PickCondition] : [])]
        .map(condition => ({ kind: 'ownPick', season: slot.season, from: slot.giver, to, condition }) as TradeAsset & { to: string })
      : [{ kind: 'pick', obligationId: slot.obligationId, from: slot.giver, to } as TradeAsset & { to: string }];
    // A swap the receiver gains nothing from (the other team's pick is no better) would be an empty gesture.
    return assets.map(asset => ({ asset, value: assessTrade(state, { teams: input.teams, assets: [asset] })!.moved, slot: i })).filter(o => o.value >= MIN_VALUE);
  }));

  const net = new Map(now.sides.map(s => [s.teamId, s.net]));
  let moved = now.moved;
  const imbalanceNow = () => {
    let most = 0;
    for (const n of net.values()) most = Math.max(most, Math.abs(n));
    return moved > 0 ? Math.min(1, most / moved) : 0;
  };
  const shift = (o: Option, sign: 1 | -1) => {
    net.set(o.asset.from, net.get(o.asset.from)! - sign * o.value);
    net.set(o.asset.to, net.get(o.asset.to)! + sign * o.value);
    moved += sign * o.value;
  };
  // Two picks of the same season that touch each other make no sense together: trading picks both ways (a roundabout protection), or swapping with a
  // team whose pick of that season is also being traded.
  const clashes = (chosen: Option[], o: Option) => chosen.some(c => {
    const a = c.asset, b = o.asset;
    if (a.kind !== 'ownPick' || b.kind !== 'ownPick' || a.season !== b.season) return false;
    const swap = a.condition.kind === 'swap' || b.condition.kind === 'swap';
    return swap ? [a.from, a.to].includes(b.from) || [b.from, b.to].includes(a.from) : a.from === b.to && a.to === b.from;
  });

  /** Every set of exactly `size` picks from these slots. */
  const eachSet = (allowed: Option[][], size: number, visit: (chosen: Option[], imbalance: number) => void) => {
    const chosen: Option[] = [];
    const grow = (start: number) => {
      for (let i = start; i < allowed.length; i++) {
        for (const o of allowed[i]) {
          if (clashes(chosen, o)) continue;
          chosen.push(o);
          shift(o, 1);
          if (chosen.length === size) visit(chosen, imbalanceNow());
          else grow(i + 1);
          shift(o, -1);
          chosen.pop();
        }
      }
    };
    grow(0);
  };
  const proposal = (chosen: Option[], imbalance: number): FairProposal => ({ picks: chosen.map(o => o.asset), imbalance });

  const fairFrom = (allowed: Option[][]): FairProposal[] => {
    const fair: FairProposal[] = [];
    for (let size = 1; size <= MAX_PICKS && fair.length < MAX_PROPOSALS; size++) {
      const ofSize: FairProposal[] = [];
      eachSet(allowed, size, (chosen, imbalance) => { if (imbalance <= FAIR_SHARE) ofSize.push(proposal(chosen, imbalance)); });
      fair.push(...takeTurns(ofSize.sort((a, b) => a.imbalance - b.imbalance)));
    }
    return fair.slice(0, MAX_PROPOSALS);
  };

  const oneWay = options.map(list => list.filter(o => net.get(o.asset.from)! > 0 && net.get(o.asset.to)! < 0)).filter(list => list.length > 0);
  for (const allowed of [oneWay, options]) {
    const fair = fairFrom(allowed);
    if (fair.length > 0) return { proposals: fair, reachesFair: true, needed: true };
  }

  const closest: FairProposal[] = [];
  const keep = () => closest.sort((a, b) => a.imbalance - b.imbalance || a.picks.length - b.picks.length).splice(MAX_PROPOSALS);
  for (let size = 1; size <= MAX_PICKS; size++) {
    eachSet(options, size, (chosen, imbalance) => {
      if (imbalance >= now.imbalance) return;
      closest.push(proposal(chosen, imbalance));
      if (closest.length > MAX_PROPOSALS * 10) keep();
    });
  }
  keep();
  return { proposals: closest, reachesFair: false, needed: true };
}
