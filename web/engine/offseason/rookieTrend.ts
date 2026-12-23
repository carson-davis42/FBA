import type { DraftFile, DraftHistoryDraft, RostersFile } from '../shared/types';
import { ROOKIE_MIN_RATING } from './rookieRatings';

/** One past class: what its players were rated, by the slot each was drafted at. */
export interface RookieClass {
  season: number;
  points: { slot: number; rating: number }[];
}

/** Each season back counts this much less than the one after it, so the latest classes lead without the older ones being ignored. */
export const TREND_DECAY = 0.75;
/** The seasons back the suggestion looks at. */
export const TREND_SEASONS = 4;

/**
 * A past class's slot-and-rating pairs. A season whose draft document holds typed rookie ratings uses them (those are the commissioner's own
 * ratings, undrafted players included, kept by the slot a player went at); an older season uses the rating the drafted player carries on that
 * season's FBA roster, found through the imported draft history.
 */
export function rookieClass(season: number, draft: DraftFile | null, history: DraftHistoryDraft | null, roster: RostersFile | null): RookieClass | null {
  const points: { slot: number; rating: number }[] = [];
  if (draft?.rookieRatings && Object.keys(draft.rookieRatings).length > 0) {
    for (const p of draft.picks) {
      const rating = p.playerId ? draft.rookieRatings[p.playerId] : undefined;
      if (rating !== undefined) points.push({ slot: p.slot, rating });
    }
  } else if (history && roster) {
    const rated = new Map(Object.values(roster.teams).flat().flatMap(e => (e.playerId && e.rating !== null ? [[e.playerId, e.rating] as const] : [])));
    for (const p of history.picks) {
      const rating = p.pick !== null && p.playerId ? rated.get(p.playerId) : undefined;
      if (rating !== undefined) points.push({ slot: p.pick!, rating });
    }
  }
  return points.length >= 3 ? { season, points: points.sort((a, b) => a.slot - b.slot) } : null;
}

/** A class's rating at a rank: the line between its neighbouring points, held level above the first, and null once the class ran out of rated players. */
function valueAt(points: { slot: number; rating: number }[], rank: number): number | null {
  // Ratings never rise down the order, whatever the raw numbers did.
  let floor = Infinity;
  const level = points.map(p => ({ slot: p.slot, rating: (floor = Math.min(floor, p.rating)) }));
  if (rank < level[0].slot) return level[0].rating;
  const last = level[level.length - 1];
  if (rank > last.slot) return null;
  const below = level.findIndex(p => p.slot >= rank);
  const lo = level[below - 1], hi = level[below];
  if (!lo || hi.slot === rank) return hi.rating;
  return lo.rating + ((hi.rating - lo.rating) * (rank - lo.slot)) / (hi.slot - lo.slot);
}

/**
 * Suggested rookie ratings for ranks 1..count, from the recent classes (newest first). Each class's rating at a rank is weighted by how recent it
 * is. A rank is suggested while any class rated a player there (older classes only keep the players still on a roster, so one that stops early
 * does not end the list); past the last rated rank the talent has run out and the rest go to the D2 pool.
 * The suggestion never rises down the order and stays within 55 to 99.
 */
export function suggestRookieRatings(classes: RookieClass[], count: number, currentSeason: number): (number | null)[] {
  const weighted = classes.map(c => ({ c, w: Math.pow(TREND_DECAY, Math.max(0, currentSeason - c.season - 1)) }));
  const total = weighted.reduce((sum, x) => sum + x.w, 0);
  const out: (number | null)[] = [];
  let cap = 99;
  for (let rank = 1; rank <= count; rank++) {
    let sum = 0, weight = 0;
    for (const { c, w } of weighted) {
      const v = valueAt(c.points, rank);
      if (v !== null) { sum += v * w; weight += w; }
    }
    if (!total || weight === 0) { out.push(null); continue; }
    cap = Math.min(cap, Math.max(ROOKIE_MIN_RATING, Math.min(99, Math.round(sum / weight))));
    out.push(cap);
  }
  // Once one rank has none, no later rank is suggested either.
  const stop = out.indexOf(null);
  return stop === -1 ? out : out.map((v, i) => (i < stop ? v : null));
}
