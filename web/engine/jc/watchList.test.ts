import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../d2/random';
import { playDay, playOthers } from './play';
import { dayPlayed } from './state';
import { jcStateFixture } from './testFixtures';
import { nextWatched, watchList, WATCH_SIZE } from './watchList';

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
const withPoll = (order: string[]) => {
  const s = jcStateFixture();
  return { ...s, rankings: { league: 'fbajc' as const, season: s.season, locked: false, snapshots: [{ afterDay: 0, order }] } };
};

describe('watchList', () => {
  it('takes the best 30, putting a game of two top-50 teams first', () => {
    const base = jcStateFixture();
    const [g1, g2] = base.schedule!.days[0].games.slice(40, 42);
    const rest = base.teams.teams.map(t => t.teamId).filter(id => ![g1.home, g1.away, g2.home].includes(id));
    // g1 is #2 against #3; g2 has only the #1 team.
    const s = withPoll([g2.home, g1.home, g1.away, ...rest.filter(id => id !== g2.away), g2.away]);
    const list = watchList(s, 1);
    expect(list).toHaveLength(WATCH_SIZE);
    expect(list[0]).toMatchObject({ gameNo: g1.gameNo, reasons: ['#2 vs #3'] });
    expect(list.find(g => g.gameNo === g2.gameNo)!.reasons[0]).toMatch(/^#1 /);
  });

  it('ignores a poll taken after the day began', () => {
    const s = through(1);
    const before = watchList(s, 1);
    expect(before.every(g => g.reasons.length === 0)).toBe(true);
  });

  it('marks the tournament title games on day 3', () => {
    const s = through(2);
    const finals = watchList(s, 3, 108).filter(g => g.reasons.some(r => r.endsWith(' final')));
    expect(finals).toHaveLength(s.schedule!.tournaments.length);
  });

  it('counts conference title races late in the season, not early', () => {
    const s = through(19);
    const race = (day: number) => watchList(s, day, 108).filter(g => g.reasons.some(r => /first place|title race/.test(r)));
    expect(race(19)).toHaveLength(0);
    expect(race(20).length).toBeGreaterThan(0);
  });
});

describe('playOthers', () => {
  it('sims everything but the watch list, leaving the day open', () => {
    const s = jcStateFixture();
    const keep = new Set(watchList(s, 1).map(g => g.gameNo));
    const r = playOthers(s, keep, mulberry32(3));
    if (!r.ok) throw new Error(r.problems.join('; '));
    expect(r.state.results!.games).toHaveLength(108 - WATCH_SIZE);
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
