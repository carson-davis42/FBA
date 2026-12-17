import { describe, expect, it } from 'vitest';
import { recruitProfiles } from './recruitProfile';
import type { JcRecruitingClass } from './jcLiveClasses';

const rec = (rank: number, playerId: string | null, pos: string, extra: Partial<JcRecruitingClass['recruits'][number]> = {}): JcRecruitingClass['recruits'][number] =>
  ({ rank, stars: 4, pos, name: `N${rank}`, playerId, rating: 80, consensus: 88.5, school: 'Duke', teamId: 'DUKE', ...extra });
const portal = (rank: number, playerId: string | null): JcRecruitingClass['portal'][number] =>
  ({ rank, pos: 'PG', name: `T${rank}`, playerId, rating: 75, fromSchool: 'Kansas', fromTeamId: 'KU', toSchool: 'Duke', toTeamId: 'DUKE' });

const classes: JcRecruitingClass[] = [
  { season: 60, recruits: [rec(1, 'p1', 'IN', { stars: null, rating: null, consensus: null }), rec(2, 'p2', 'OUT')], portal: [] },
  { season: 79, recruits: [rec(1, 'p3', 'PG'), rec(2, 'p4', 'C'), rec(3, 'p5', 'PG'), rec(4, 'p6', 'PG')], portal: [portal(1, 'p5'), portal(2, 'p9')] },
];

describe('recruitProfiles', () => {
  it('finds a recruit with his class rank, class size and rank at his position', () => {
    const { recruit, portal: moves } = recruitProfiles('p6', classes);
    expect(recruit).toEqual([{
      season: 79, rank: 4, classSize: 4, positionRank: 3, pos: 'PG', stars: 4, rating: 80, consensus: 88.5, school: 'Duke', teamId: 'DUKE',
    }]);
    expect(moves).toEqual([]);
  });
  it('gives no position rank for the early classes\' IN/MID/OUT positions and keeps their missing ratings', () => {
    const r = recruitProfiles('p1', classes).recruit[0];
    expect(r).toMatchObject({ season: 60, rank: 1, positionRank: null, stars: null, rating: null, consensus: null });
  });
  it('lists a recruit who later transferred in both lists, oldest first', () => {
    const r = recruitProfiles('p5', classes);
    expect(r.recruit.map(x => x.season)).toEqual([79]);
    expect(r.portal).toEqual([{ season: 79, rank: 1, portalSize: 2, pos: 'PG', rating: 75, fromSchool: 'Kansas', fromTeamId: 'KU', toSchool: 'Duke', toTeamId: 'DUKE' }]);
  });
  it('gives nothing for a player who was in no class', () => {
    expect(recruitProfiles('p99', classes)).toEqual({ recruit: [], portal: [] });
  });
});
