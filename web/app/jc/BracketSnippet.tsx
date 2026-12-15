import { roundName } from '../../engine/jc/bracket';
import { pollRanks } from '../../engine/jc/rankings';
import type { JcState } from '../../engine/jc/state';
import { records } from '../../engine/season/standings';
import type { Bracket, BracketGame, GameResult, Team } from '../../engine/shared/types';
import { BroadcastBracket, feederText, feederWaits, type BkCard } from '../components/BroadcastBracket';

/** A postseason bracket's name as a heading. */
export const bracketTitle = (b: Bracket): string => (b.kind === 'conf' ? `${b.id} tournament` : b.name);

/** Each team's poll rank (top 25) and season record, for the snippet rows. */
export function teamInfo(state: JcState): Map<string, { rank?: number; record?: string }> {
  const ranks = pollRanks(state.rankings?.snapshots);
  const recs = records(state.teams.teams, state.results?.games ?? []);
  return new Map(state.teams.teams.map(t => {
    const r = recs.get(t.teamId);
    return [t.teamId, { rank: ranks.get(t.teamId), record: r ? `${r.w}-${r.l}` : undefined }];
  }));
}

const gameLink = (r: GameResult | null | undefined) => (r ? { label: 'Box score', to: `/league/fbajc/game/${r.gameNo}` } : undefined);
const head = (played: boolean, home: string | null, away: string | null, ot?: number): string => (played ? (ot ? 'Final · OT' : 'Final') : home && away ? 'To play' : 'To be decided');

/** The games around one game of a bracket (conference tournament, NIT or March Madness): it and the other game feeding the same next slot, plus that slot. For the final, the two games feeding it. */
export function bracketAround(b: Bracket, gameId: string): { pair: BracketGame[]; target: BracketGame } | null {
  const g = b.games.find(x => x.id === gameId);
  if (!g) return null;
  const side = (x: BracketGame) => (x.next?.side === 'home' ? 0 : 1);
  if (g.next) {
    const target = b.games.find(x => x.id === g.next!.id);
    return target ? { pair: b.games.filter(x => x.next?.id === g.next!.id).sort((x, y) => side(x) - side(y)), target } : null;
  }
  const pair = b.games.filter(x => x.next?.id === g.id).sort((x, y) => side(x) - side(y));
  return pair.length ? { pair, target: g } : null;
}

/**
 * The groups to draw for a conference tournament, so four games lead into two: the slot this game feeds and the slot beside it, each
 * with the games feeding it. A semifinal (its slot is the final) steps back a round, showing the quarterfinals into both semifinals.
 */
export function bracketGroups(b: Bracket, gameId: string): { pair: BracketGame[]; target: BracketGame }[] {
  const first = bracketAround(b, gameId);
  if (!first) return [];
  const feedersOf = (id: string) => b.games.filter(x => x.next?.id === id).sort((x, y) => (x.next!.side === 'home' ? 0 : 1) - (y.next!.side === 'home' ? 0 : 1));
  const groupOf = (t: BracketGame) => ({ pair: feedersOf(t.id), target: t });
  const next = first.target.next;
  if (next) {
    const groups = feedersOf(next.id).map(groupOf).filter(g => g.pair.length > 0);
    return groups.length > 1 ? groups : [first];
  }
  // The final is the slot: for one of its feeders, show the games into both of them.
  const game = b.games.find(x => x.id === gameId)!;
  if (game.id !== first.target.id) {
    const groups = first.pair.map(groupOf).filter(g => g.pair.length > 0);
    if (groups.length > 1) return groups;
  }
  return [first];
}

/**
 * A small bracket for a tournament game's page, in the broadcast style. NIT and March Madness show this game, the game feeding the
 * same slot and that slot; conference tournaments show four games leading into two.
 */
export function BracketSnippet({ bracket, gameId, teams, season, info }: { bracket: Bracket; gameId: string; teams: Team[]; season: number; info?: ReturnType<typeof teamInfo> }) {
  const around = bracketAround(bracket, gameId);
  if (!around) return null;
  const byId = new Map(teams.map(t => [t.teamId, t]));
  const abbr = (id: string) => byId.get(id)?.abbr ?? id;
  const groups = bracket.kind === 'conf' ? bracketGroups(bracket, gameId) : [around];
  const winnerOf = (g: BracketGame): string | null => (g.result ? (g.result.homePts > g.result.awayPts ? g.result.home : g.result.away) : null);
  const card = (g: BracketGame, feeders?: BracketGame[]): BkCard => {
    const waits = feeders
      ? (['home', 'away'] as const).map(w => { const f = feeders.find(x => x.next?.side === w); return f && !g[w] ? feederText(f.home, f.away, abbr, f.id) : undefined; })
      : undefined;
    return {
      id: g.id, head: head(!!g.result, g.home, g.away, g.result?.ot), foot: roundName(bracket.kind, g.round), here: g.id === gameId, link: gameLink(g.result),
      sides: (['home', 'away'] as const).map((which, i) => {
        const id = g[which];
        return { teamId: id, ...(id ? info?.get(id) : {}), seed: `${(which === 'home' ? g.homeSeed : g.awaySeed) ?? ''}`, score: g.result ? g.result[which === 'home' ? 'homePts' : 'awayPts'] : null, won: !!id && winnerOf(g) === id, wait: waits?.[i] };
      }) as BkCard['sides'],
    };
  };
  const [main, ...more] = groups.map(g => ({ pair: g.pair.map(x => card(x)), target: card(g.target, g.pair) }));
  return <BroadcastBracket title={bracketTitle(bracket)} pair={main.pair} target={main.target} more={more} teams={byId} season={season} league="fbajc" />;
}

/**
 * A preseason tournament game: round 1's four games feed round 2 (winners play winners, losers play losers), whose games feed the
 * placement games. Shows four games leading into two, with this game highlighted.
 */
export function TournamentSnippet({ state, fieldId, gameNo, rounds }: {
  state: JcState; fieldId: string; gameNo: number; rounds: { gameNo: number | null; home: string | null; away: string | null }[][];
}) {
  const field = state.schedule?.tournaments.find(f => f.id === fieldId);
  if (!field) return null;
  const sched = state.schedule!.days.flatMap(d => d.games).filter(g => g.tournament === fieldId).sort((a, b) => a.gameNo - b.gameNo);
  const idx = sched.findIndex(g => g.gameNo === gameNo);
  if (idx < 0) return null;
  const ri = Math.floor(idx / 4);
  const gi = idx % 4;
  const done = new Map((state.results?.games ?? []).map(r => [r.gameNo, r]));
  const byId = new Map(state.teams.teams.map(t => [t.teamId, t]));
  const abbr = (id: string) => byId.get(id)?.abbr ?? id;
  const info = teamInfo(state);
  const LABELS = ['Round 1', 'Round 2', 'Placement'];
  const pick = (r: number, i: number) => rounds[r]?.[i];
  const card = (r: number, i: number, here: boolean, waits?: (string | undefined)[]): BkCard => {
    const g = pick(r, i);
    const res = g?.gameNo != null ? done.get(g.gameNo) : undefined;
    const home = g?.home ?? null;
    const away = g?.away ?? null;
    return {
      id: `${LABELS[r]} ${i + 1}`, head: head(!!res, home, away, res?.ot), foot: LABELS[r], here, link: gameLink(res),
      sides: [home, away].map((id, k) => {
        const sc = res ? (k === 0 ? res.homePts : res.awayPts) : null;
        const opp = res ? (k === 0 ? res.awayPts : res.homePts) : null;
        return { teamId: id, ...(id ? info.get(id) : {}), score: sc, won: sc !== null && opp !== null && sc > opp, wait: waits?.[k] };
      }) as BkCard['sides'],
    };
  };
  const outcome = (r: number, i: number, lose: boolean): { id: string; home: string | null; away: string | null; winner: string | null } => {
    const g = pick(r, i);
    const res = g?.gameNo != null ? done.get(g.gameNo) : undefined;
    const won = res ? (res.homePts > res.awayPts ? res.home : res.away) : null;
    const lost = res ? (won === res.home ? res.away : res.home) : null;
    return { id: `${LABELS[r]} ${i + 1}`, home: g?.home ?? null, away: g?.away ?? null, winner: lose ? lost : won };
  };
  // Four games into two: round 1 leads into the two winners' games of round 2; round 2 leads into the two placement games (the ones
  // the winners play, or, for a losers' placement game, the ones the losers play).
  const from = ri === 0 ? 0 : 1;
  const losers = ri === 2 && gi % 2 === 1;
  const group = (k: 0 | 1) => {
    const feeders = [2 * k, 2 * k + 1];
    const target = from === 0 ? k : 2 * k + (losers ? 1 : 0);
    const tg = pick(from + 1, target);
    let waits = feederWaits([tg?.home ?? null, tg?.away ?? null], feeders.map(i => outcome(from, i, losers)), abbr);
    if (losers) waits = waits.map(w => w?.replace('Winner of', 'Loser of'));
    return {
      pair: feeders.map(i => card(from, i, ri === from && gi === i)),
      target: card(from + 1, target, ri === from + 1 && gi === target, waits),
    };
  };
  const [main, other] = [group(0), group(1)];
  return <BroadcastBracket title={field.name} pair={main.pair} target={main.target} more={[other]} teams={byId} season={state.season} league="fbajc" />;
}
