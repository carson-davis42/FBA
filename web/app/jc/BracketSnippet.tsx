import { roundName } from '../../engine/jc/bracket';
import type { JcState } from '../../engine/jc/state';
import type { Bracket, BracketGame, GameResult, Team } from '../../engine/shared/types';
import { BroadcastBracket, feederText, feederWaits, type BkCard } from '../components/BroadcastBracket';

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

/** A small bracket for a tournament game's page, in the broadcast style: this game, the game feeding the same slot, and the slot the winners meet in. */
export function BracketSnippet({ bracket, gameId, teams, season }: { bracket: Bracket; gameId: string; teams: Team[]; season: number }) {
  const around = bracketAround(bracket, gameId);
  if (!around) return null;
  const byId = new Map(teams.map(t => [t.teamId, t]));
  const abbr = (id: string) => byId.get(id)?.abbr ?? id;
  const { pair, target } = around;
  const prefix = bracket.kind === 'conf' ? `${bracket.id} tournament · ` : '';
  const winnerOf = (g: BracketGame): string | null => (g.result ? (g.result.homePts > g.result.awayPts ? g.result.home : g.result.away) : null);
  const card = (g: BracketGame, feeders?: BracketGame[]): BkCard => {
    const waits = feeders
      ? (['home', 'away'] as const).map(w => { const f = feeders.find(x => x.next?.side === w); return f && !g[w] ? feederText(f.home, f.away, abbr, f.id) : undefined; })
      : undefined;
    return {
      id: g.id, head: head(!!g.result, g.home, g.away, g.result?.ot), foot: `${prefix}${roundName(bracket.kind, g.round)}`, here: g.id === gameId, link: gameLink(g.result),
      sides: (['home', 'away'] as const).map((which, i) => {
        const id = g[which];
        return { teamId: id, seed: `${(which === 'home' ? g.homeSeed : g.awaySeed) ?? ''}`, score: g.result ? g.result[which === 'home' ? 'homePts' : 'awayPts'] : null, won: !!id && winnerOf(g) === id, wait: waits?.[i] };
      }) as BkCard['sides'],
    };
  };
  return <BroadcastBracket pair={pair.map(g => card(g))} target={card(target, pair)} teams={byId} season={season} league="fbajc" />;
}

/**
 * A preseason tournament game: round 1's four games feed round 2 (winners play winners, losers play losers), whose games feed the
 * placement games. Shows the game, the one it pairs with, and the slot its winner goes to; a placement game shows the two games feeding it.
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
        return { teamId: id, score: sc, won: sc !== null && opp !== null && sc > opp, wait: waits?.[k] };
      }) as BkCard['sides'],
    };
  };
  const winner = (r: number, i: number): { id: string; home: string | null; away: string | null; winner: string | null } => {
    const g = pick(r, i);
    const res = g?.gameNo != null ? done.get(g.gameNo) : undefined;
    return { id: `${LABELS[r]} ${i + 1}`, home: g?.home ?? null, away: g?.away ?? null, winner: res ? (res.homePts > res.awayPts ? res.home : res.away) : null };
  };
  if (ri === 0) {
    const first = gi - (gi % 2);
    const target = Math.floor(gi / 2);
    const tg = pick(1, target);
    const waits = feederWaits([tg?.home ?? null, tg?.away ?? null], [winner(0, first), winner(0, first + 1)], abbr);
    return <BroadcastBracket pair={[card(0, first, gi === first), card(0, first + 1, gi !== first)]} target={card(1, target, false, waits)} teams={byId} season={state.season} league="fbajc" />;
  }
  if (ri === 1) {
    const first = gi - (gi % 2);
    const target = gi < 2 ? 0 : 2;
    const tg = pick(2, target);
    const waits = feederWaits([tg?.home ?? null, tg?.away ?? null], [winner(1, first), winner(1, first + 1)], abbr);
    return <BroadcastBracket pair={[card(1, first, gi === first), card(1, first + 1, gi !== first)]} target={card(2, target, false, waits)} teams={byId} season={state.season} league="fbajc" />;
  }
  // A placement game: the two round 2 games feeding it.
  const feeders = gi < 2 ? [0, 1] : [2, 3];
  return <BroadcastBracket pair={feeders.map(i => card(1, i, false))} target={card(2, gi, true)} teams={byId} season={state.season} league="fbajc" />;
}
