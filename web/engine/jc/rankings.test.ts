import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../d2/random';
import type { GameResult, RosterEntry } from '../shared/types';
import { blendRankings, dropped, expectedWalkOn, footballRank, frWeight, projectedRankings, projectedRating, rankChanges, pollRanks, receivingVotes, teamRating } from './rankings';

const g = (gameNo: number, home: string, away: string, homePts: number, awayPts: number): GameResult => ({ gameNo, home, away, homePts, awayPts });
const entry = (rating: number | null): RosterEntry => ({ playerId: 'p', position: 'PG', rating, age: 20, points: 0 });

describe('projected rankings before the season', () => {
  const slot = (playerId: string | null, rating: number | null): RosterEntry => ({ playerId, position: 'PG', rating, age: null, points: 0 });
  const full = (r: number) => [slot('a', r), slot('b', r), slot('c', r), slot('d', r), slot('e', r)];

  it('counts each open spot as an average walk-on of the conference', () => {
    expect(expectedWalkOn(60)).toBe(66);
    expect(projectedRating([slot('a', 80), slot('b', 80), slot('c', 80), slot(null, null), slot(null, null)], 60)).toBeCloseTo((240 + 132) / 5);
    expect(projectedRating(full(70), 60)).toBe(70);
  });

  it('orders teams by that rating, and moves as players join and leave', () => {
    const teams = [{ teamId: 'AAA', base: 60 }, { teamId: 'BBB', base: 55 }];
    const rosters = { AAA: [...full(70).slice(0, 4), slot(null, null)], BBB: full(71) };
    expect(projectedRankings(teams, rosters).map(r => [r.teamId, r.open])).toEqual([['BBB', 0], ['AAA', 1]]);
    // A 90 commits to AAA's open spot: AAA moves up.
    const joined = { ...rosters, AAA: [...full(70).slice(0, 4), slot('z', 90)] };
    expect(projectedRankings(teams, joined).map(r => r.teamId)).toEqual(['AAA', 'BBB']);
    // A BBB player leaves: his spot counts as a 61 walk-on.
    const left = { ...rosters, BBB: [...full(71).slice(0, 4), slot(null, null)] };
    expect(projectedRankings(teams, left).find(r => r.teamId === 'BBB')!.rating).toBeCloseTo((71 * 4 + 61) / 5);
  });
});

describe('teamRating', () => {
  it('averages the five starters, null as 0', () => {
    expect(teamRating([entry(80), entry(70), entry(60), entry(50), entry(null), entry(99)])).toBe(52);
  });
});

describe('frWeight', () => {
  it('is 0 at 5%, 1 at 65%, smoothstep between', () => {
    expect(frWeight(0)).toBe(0);
    expect(frWeight(0.05)).toBe(0);
    expect(frWeight(0.65)).toBe(1);
    expect(frWeight(0.9)).toBe(1);
    expect(frWeight(0.35)).toBeCloseTo(0.5, 10);
  });
});

describe('footballRank', () => {
  it('puts the head of a chain first', () => {
    expect(footballRank(['C', 'B', 'A'], [g(1, 'A', 'B', 80, 70), g(2, 'B', 'C', 80, 70)])).toEqual(['A', 'B', 'C']);
  });
  it('ignores ties and appends unconnected teams', () => {
    expect(footballRank(['X', 'A', 'B'], [g(1, 'A', 'B', 80, 80)])).toEqual(['X', 'A', 'B']);
  });
});

describe('blendRankings', () => {
  const teams = ['A', 'B', 'C', 'D'];
  const ratings = { A: 90, B: 80, C: 70, D: 60 };
  it('orders by team rating with zero games', () => {
    expect(blendRankings({ teams, ratings, games: [], totalGames: 3132 }, mulberry32(1))).toEqual(['A', 'B', 'C', 'D']);
  });
  it('shuffles rating ties deterministically', () => {
    const r = { A: 50, B: 50, C: 50, D: 50 };
    const a = blendRankings({ teams, ratings: r, games: [], totalGames: 3132 }, mulberry32(3));
    const b = blendRankings({ teams, ratings: r, games: [], totalGames: 3132 }, mulberry32(3));
    expect(a).toEqual(b);
    expect([...a].sort()).toEqual(teams);
  });
  it('drops a top-rated team that lost to everyone once the ranker dominates', () => {
    // A (rated best) loses to all; D (rated worst) beats all.
    const games: GameResult[] = [];
    let n = 1;
    for (let k = 0; k < 800; k++) {
      games.push(g(n++, 'B', 'A', 90, 60), g(n++, 'C', 'A', 90, 60), g(n++, 'D', 'A', 90, 60));
      games.push(g(n++, 'D', 'B', 90, 60), g(n++, 'D', 'C', 90, 60), g(n++, 'B', 'C', 80, 70));
    }
    const out = blendRankings({ teams, ratings, games, totalGames: 3132 }, mulberry32(1));
    expect(out[0]).toBe('D');
    expect(out[3]).toBe('A');
  });
});

describe('rankChanges and dropped', () => {
  const ids = Array.from({ length: 30 }, (_, i) => `T${i}`);
  const prev = ids;
  const cur = ['T1', 'T0', 'T2', ...ids.slice(4, 25), 'T3', 'T25'].slice(0, 25);
  it('labels moves', () => {
    const r = rankChanges(prev, cur);
    expect(r).toHaveLength(25);
    expect(r[0]).toEqual({ teamId: 'T1', rank: 1, change: '+1' });
    expect(r[1]).toEqual({ teamId: 'T0', rank: 2, change: '-1' });
    expect(r[2]).toEqual({ teamId: 'T2', rank: 3, change: '--' });
  });
  it('marks newcomers NR and handles no previous poll', () => {
    expect(rankChanges(prev, ['T29', ...ids.slice(0, 24)])[0].change).toBe('NR');
    expect(rankChanges(null, ids)[0].change).toBe('NR');
  });
  it('lists teams that left the top 25', () => {
    expect(dropped(prev, ['T25', ...ids.slice(1, 25)])).toEqual(['T0']);
    expect(dropped(null, cur)).toEqual([]);
  });
});

describe('receivingVotes', () => {
  const order = Array.from({ length: 40 }, (_, i) => `T${i + 1}`);
  it('takes the ten teams below the Top 25, with a standing from 10 down to 1', () => {
    const v = receivingVotes(order);
    expect(v).toHaveLength(10);
    expect(v[0]).toEqual({ teamId: 'T26', rank: 26, votes: 10 });
    expect(v[9]).toEqual({ teamId: 'T35', rank: 35, votes: 1 });
  });
  it('shortens with the field and is empty when nobody is below the Top 25', () => {
    expect(receivingVotes(order.slice(0, 28)).map(v => v.teamId)).toEqual(['T26', 'T27', 'T28']);
    expect(receivingVotes(order.slice(0, 25))).toEqual([]);
  });
});

describe('pollRanks', () => {
  it('maps the latest snapshot\'s Top 25 to their ranks, and is empty before a poll', () => {
    const order = Array.from({ length: 30 }, (_, i) => `T${i + 1}`);
    const ranks = pollRanks([{ order: ['X'] }, { order }]);
    expect(ranks.get('T1')).toBe(1);
    expect(ranks.get('T25')).toBe(25);
    expect(ranks.has('T26')).toBe(false);
    expect(pollRanks([]).size).toBe(0);
    expect(pollRanks(null).size).toBe(0);
  });
});
