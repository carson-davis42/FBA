import type { PickCondition, PickObligation } from '../shared/types';
import { lockProblem } from '../season/locks';
import { futureSeasons, nextPriority, owedFrom, pickLabel } from './picks';
import { capProblem, normalizeRoster, payroll, slotProblems, TRADE_CAP } from './rules';
import { appendTx, type DocKey, fail, type MoveContext, type MoveResult, nameOf, type RosterState, withLeague, withTeam } from './state';

export type TradeAsset =
  | { kind: 'player'; playerId: string; from: string; to: string }
  | { kind: 'pick'; obligationId: string; from: string; to: string }
  | { kind: 'ownPick'; season: number; from: string; to: string; condition: PickCondition }
  /** A pick of the draft under way that is not made yet, by its slot. */
  | { kind: 'draftSlot'; slot: number; from: string; to: string };

export interface TradeInput {
  league: 'fba' | 'fbad2';
  teams: string[];
  assets: TradeAsset[];
}

export function makeTrade(state: RosterState, input: TradeInput, ctx: MoveContext): MoveResult {
  // Only the FBA trades.
  if (input.league !== 'fba') return fail(['D2 teams do not trade']);
  const locked = lockProblem(ctx.phase, input.league, 'trade');
  if (locked) return fail([locked]);
  const key = input.league === 'fba' ? 'fba' : 'd2';
  const txKey = input.league === 'fba' ? 'fbaTx' : 'd2Tx';
  const problems: string[] = [];
  const teams = [...new Set(input.teams)];
  if (teams.length < 2) problems.push('A trade needs at least two teams');
  for (const t of teams) if (!state[key].teams[t]) problems.push(`Unknown team ${t}`);
  if (!input.assets.length) problems.push('Add at least one player or pick');
  if (problems.length) return fail(problems);

  let rosters = state[key];
  let obligations: PickObligation[] = state.picks.obligations;
  let draft = state.draft ?? null;
  const lines: string[] = [];
  const seasons = futureSeasons(state.season);
  let created = 0;

  for (const a of input.assets) {
    if (!teams.includes(a.from) || !teams.includes(a.to) || a.from === a.to) {
      problems.push('Every asset must move between two different teams in the trade');
      continue;
    }
    if (a.kind === 'player') {
      const entry = rosters.teams[a.from].find(e => e.playerId === a.playerId);
      if (!entry) {
        problems.push(`${nameOf(state, a.playerId)} is not on ${a.from}`);
        continue;
      }
      rosters = withTeam(rosters, a.from, normalizeRoster(rosters.teams[a.from].filter(e => e !== entry), input.league));
      rosters = withTeam(rosters, a.to, normalizeRoster([...rosters.teams[a.to], entry], input.league));
      lines.push(`->${a.to} ${entry.position}-${nameOf(state, a.playerId)}`);
      continue;
    }
    if (input.league !== 'fba') {
      problems.push('Only FBA trades can include draft picks');
      continue;
    }
    if (a.kind === 'pick') {
      const ob = obligations.find(o => o.id === a.obligationId);
      if (!ob || ob.owner !== a.from) {
        problems.push(`${a.from} does not own pick ${a.obligationId}`);
        continue;
      }
      const moved = { ...ob, owner: a.to };
      obligations = obligations.map(o => (o === ob ? moved : o));
      lines.push(`->${a.to} ${pickLabel(moved)}`);
      continue;
    }
    if (a.kind === 'draftSlot') {
      const pick = draft?.picks.find(p => p.slot === a.slot);
      if (!draft || !draft.started || draft.locked || !pick) {
        problems.push(`The S${state.season} draft has no pick #${a.slot} to trade`);
        continue;
      }
      if (pick.playerId) {
        problems.push(`S${state.season} pick #${a.slot} has already been made`);
        continue;
      }
      if (pick.owner !== a.from) {
        problems.push(`${a.from} does not own S${state.season} pick #${a.slot}`);
        continue;
      }
      draft = { ...draft, picks: draft.picks.map(p => (p === pick ? { ...p, owner: a.to } : p)) };
      lines.push(`->${a.to} S${state.season} Draft Pick #${a.slot}${pick.originalTeam !== a.from ? `(via ${pick.originalTeam})` : ''}`);
      continue;
    }
    if (!seasons.includes(a.season)) {
      problems.push(`Picks can be traded for S${seasons[0]}–S${seasons.at(-1)}`);
      continue;
    }
    // A pick already traded away (owed to another team, protected or not) is gone: it can't be traded again.
    const owed = owedFrom(obligations, a.season, a.from)[0];
    if (owed) {
      problems.push(`${a.from}'s S${a.season} pick is already owed to ${owed.owner}`);
      continue;
    }
    const c = a.condition;
    if (c.kind === 'swap' && (!state.fba.teams[c.otherTeam] || ![a.from, c.otherTeam].includes(c.betterTo))) {
      problems.push('A pick swap needs another team and must name which of the two gets the better pick');
      continue;
    }
    created += 1;
    const ob: PickObligation = {
      id: `${ctx.batchId}-${created}`,
      season: a.season,
      originalTeam: a.from,
      owner: a.to,
      condition: c,
      originalCondition: c,
      originSeason: a.season,
      priority: nextPriority(obligations, a.season, a.from),
      rolls: [],
      note: '',
    };
    obligations = [...obligations, ob];
    lines.push(`->${a.to} ${pickLabel(ob)}`);
  }
  if (problems.length) return fail(problems);

  const slotIssues = teams.flatMap(t => slotProblems(t, rosters.teams[t]));
  if (input.league === 'fba') {
    for (const t of teams) {
      const cap = capProblem(payroll(rosters.teams[t], state.season), TRADE_CAP);
      if (cap) problems.push(`${t}: ${cap}`);
    }
    if (state.freeAgents.locked) problems.push(...slotIssues);
  }
  if (problems.length) return fail(problems);

  const changed: DocKey[] = [key, txKey];
  if (obligations !== state.picks.obligations) changed.push('picks');
  if (draft !== (state.draft ?? null)) changed.push('draft');
  return {
    ok: true,
    state: { ...withLeague(state, input.league, rosters, appendTx(state[txKey], ctx, 'trade', teams, lines)), picks: { ...state.picks, obligations }, ...(draft ? { draft } : {}) },
    changed,
    label: `Trade ${teams.join('/')}`,
    warnings: input.league === 'fba' && state.freeAgents.locked ? [] : slotIssues,
  };
}
