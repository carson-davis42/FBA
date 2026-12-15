import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../d2/random';
import { playDay, playOthers } from './play';
import { dayPlayed, type JcState } from './state';
import { jcStateFixture } from './testFixtures';
import { nextWatched, watchList, watchSpot, TOP_RANKS } from './watchList';

/** The fixture with a preseason poll in the given order. */
const withPoll = (s: JcState, order: string[]): JcState =>
  ({ ...s, rankings: { league: 'fbajc', season: s.season, locked: false, snapshots: [{ afterDay: 0, order }] } });

/** A poll that ranks the given teams 1, 2, 3... and leaves everyone else unranked. */
const ranked = (s: JcState, top: string[]): JcState => withPoll(s, top);

const through = (days: number) => {
  let s = jcStateFixture();
  const rng = mulberry32(11);
  while (dayPlayed(s) < days) {
    const r = playDay(s, rng);
    if (!r.ok) throw new Error(r.problems.join('; '));
    s = r.state;
  }
  return s;
};

describe('watchList', () => {
  it("takes a ranked team's game for each slot, #25's game first down to #1's", () => {
    const base = jcStateFixture();
    const [g1, g2, g3] = base.schedule!.days[0].games;
    const s = ranked(base, [g1.home, g2.away, g3.home]);
    expect(watchList(s, 1).map(g => [g.gameNo, g.rank])).toEqual([[g3.gameNo, 3], [g2.gameNo, 2], [g1.gameNo, 1]]);
    expect(nextWatched(s)).toBe(g3.gameNo);
  });

  it('gives a game between two ranked teams the better team\'s slot, and leaves the other slot out', () => {
    const base = jcStateFixture();
    const [g1, g2] = base.schedule!.days[0].games;
    // #1 and #3 meet in g1; #2 plays an unranked team in g2.
    const s = ranked(base, [g1.home, g2.home, g1.away]);
    expect(watchList(s, 1).map(g => [g.gameNo, g.rank])).toEqual([[g2.gameNo, 2], [g1.gameNo, 1]]);
  });

  it('holds at most one game per poll slot', () => {
    const s = through(1);
    const list = watchList(s, 2);
    expect(list.length).toBeGreaterThan(0);
    expect(list.length).toBeLessThanOrEqual(TOP_RANKS);
    expect(new Set(list.map(g => g.rank)).size).toBe(list.length);
    // Ordered from the lowest-ranked team's game down to the best team's.
    expect(list.map(g => g.rank)).toEqual([...list.map(g => g.rank)].sort((a, b) => b - a));
  });

  it('ignores a poll taken after the day began', () => {
    expect(watchList(through(1), 1)).toEqual([]);
  });
});

describe('watchSpot', () => {
  it("counts a game within its day's list, and counts up as they are played", () => {
    const base = jcStateFixture();
    const [g1, g2, g3, g4] = base.schedule!.days[0].games;
    const s = ranked(base, [g1.home, g2.away, g3.home]);
    const list = watchList(s, 1);
    expect(watchSpot(s, list[0].gameNo)).toEqual({ at: 1, of: 3 });
    expect(watchSpot(s, list[2].gameNo)).toEqual({ at: 1, of: 3 });
    expect(watchSpot(s, g4.gameNo)).toBeNull();
    // Play everything but the rest of the list, so one list game is finished.
    const r = playOthers(s, new Set(list.slice(1).map(g => g.gameNo)), mulberry32(5));
    if (!r.ok) throw new Error(r.problems.join('; '));
    expect(watchSpot(r.state, list[0].gameNo)).toEqual({ at: 1, of: 3 });
    expect(watchSpot(r.state, list[1].gameNo)).toEqual({ at: 2, of: 3 });
  });
});

describe('playOthers', () => {
  it('sims everything but the watch list, leaving the day open', () => {
    const base = jcStateFixture();
    const [g1, g2, g3] = base.schedule!.days[0].games;
    const s = ranked(base, [g1.home, g2.away, g3.home]);
    const keep = new Set(watchList(s, 1).map(g => g.gameNo));
    const r = playOthers(s, keep, mulberry32(3));
    if (!r.ok) throw new Error(r.problems.join('; '));
    expect(r.state.results!.games).toHaveLength(108 - keep.size);
    expect(r.state.results!.games.some(g => keep.has(g.gameNo))).toBe(false);
    expect(dayPlayed(r.state)).toBe(0);
    expect(keep.has(nextWatched(r.state)!)).toBe(true);
    expect(playOthers(r.state, keep, mulberry32(3)).ok).toBe(false);
  });

  it('finishes the day when the watched games are already played: a poll is taken and day 2 is drawn', () => {
    const s = jcStateFixture();
    const rest = playOthers(s, new Set(), mulberry32(3));
    if (!rest.ok) throw new Error(rest.problems.join('; '));
    expect(dayPlayed(rest.state)).toBe(1);
    expect(rest.state.rankings!.snapshots.map(x => x.afterDay)).toEqual([1]);
    expect(rest.state.schedule!.days[1].games).toHaveLength(108);
    expect(rest.changed).toContain('schedule');
  });
});
