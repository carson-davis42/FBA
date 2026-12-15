import { pollRanks } from './rankings';
import { dayPlayed, type JcState } from './state';

/** How far down the poll the games worth watching go. */
export const TOP_RANKS = 25;

export interface WatchGame { gameNo: number; rank: number }

/**
 * The games of a day worth watching: the ranked teams' games, one slot each. When two ranked teams meet, their game takes the better
 * ranked team's slot, so the day has one game per slot and at most 25 of them. They are ordered from #25's game down to #1's, so the
 * day builds towards the best team in the country.
 *
 * The poll is the one taken before the day began, so the list stays the same while the day is played.
 */
export function watchList(state: JcState, day: number): WatchGame[] {
  const sched = state.schedule?.days.find(d => d.day === day);
  if (!sched) return [];
  const ranks = pollRanks(state.rankings?.snapshots.filter(s => s.afterDay < day), TOP_RANKS);
  const out: WatchGame[] = [];
  for (const g of sched.games) {
    const best = Math.min(ranks.get(g.home) ?? Infinity, ranks.get(g.away) ?? Infinity);
    if (best !== Infinity) out.push({ gameNo: g.gameNo, rank: best });
  }
  return out.sort((a, b) => b.rank - a.rank);
}

/**
 * Where a game sits in its day's watch list: which one of them it is, and how many there are. Null for a game that is not on the list.
 * A game still to play counts as the one after every list game already finished, so watching them in any order counts up.
 */
export function watchSpot(state: JcState, gameNo: number): { at: number; of: number } | null {
  const day = state.schedule?.days.find(d => d.games.some(g => g.gameNo === gameNo));
  if (!day) return null;
  const list = watchList(state, day.day);
  if (!list.some(g => g.gameNo === gameNo)) return null;
  const done = new Set((state.results?.games ?? []).map(g => g.gameNo));
  const finished = list.filter(g => done.has(g.gameNo)).map(g => g.gameNo);
  return { at: done.has(gameNo) ? finished.indexOf(gameNo) + 1 : finished.length + 1, of: list.length };
}

/** The next watch-list game of the open day, or null when none is left to play. */
export function nextWatched(state: JcState): number | null {
  const done = new Set((state.results?.games ?? []).map(g => g.gameNo));
  return watchList(state, dayPlayed(state) + 1).find(g => !done.has(g.gameNo))?.gameNo ?? null;
}
