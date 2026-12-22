import { describe, expect, it } from 'vitest';
import type { JcRecruitingHistoryFile, RostersFile, SummaryFile, Team } from '../shared/types';
import { collegeCareer, type CollegeSeasonData } from './collegeCareer';

const team = (teamId: string) => ({ teamId, name: teamId, abbr: teamId, group: 'SEC' }) as Team;
const rosters = (season: number, teamId: string, classYear: string, points: number) =>
  ({ league: 'fbajc', season, locked: false, teams: { [teamId]: [{ playerId: 'p1', position: 'PG', rating: 80, points, classYear }] } }) as unknown as RostersFile;
const none = (season: number): CollegeSeasonData => ({ season, rosters: null, summary: null, games: [], schools: null });
const game = (pts: number) => ({ box: { home: [{ playerId: 'p1', pts }], away: [] } }) as unknown as CollegeSeasonData['games'][number];

describe('collegeCareer', () => {
  it('gives each school he played for, his scoring and his awards', () => {
    const summary = { season: 80, champions: [], jc: { confChampions: [], national: [], conference: [{ conf: 'SEC', playerId: 'p1', teamId: 'B' }], mvp: { mm: null, nit: null } } } as unknown as SummaryFile;
    const data = [
      { ...none(80), rosters: rosters(80, 'B', 'So', 40), summary, games: [game(10), game(20)] },
      { ...none(79), rosters: rosters(79, 'A', 'Fr', 500) },
    ];
    const years = collegeCareer('p1', data, [team('A'), team('B')], { schools: null, recruiting: null });
    expect(years.map(y => [y.season, y.teamId, y.classYear, y.games, y.points, y.ppg])).toEqual([[79, 'A', 'Fr', 0, 500, null], [80, 'B', 'So', 2, 30, 15]]);
    expect(years[1].awards).toEqual(['SEC Player of the Year']);
    expect(years[0].awards).toEqual([]);
  });

  it('works back to a season before the rosters, at the school a portal move says he left', () => {
    const recruiting = { classes: [{ season: 78, recruits: [], portal: [{ playerId: 'p1', fromTeamId: 'A' }] }] } as unknown as JcRecruitingHistoryFile;
    const years = collegeCareer('p1', [none(76), none(77), { ...none(78), rosters: rosters(78, 'B', 'So', 300) }], [team('A'), team('B')], { schools: null, recruiting });
    expect(years.map(y => [y.season, y.teamId, y.classYear, y.points])).toEqual([[77, 'A', 'Fr', null], [78, 'B', 'So', 300]]);
  });

  it('is empty for a player on no college roster', () => {
    expect(collegeCareer('p2', [{ ...none(80), rosters: rosters(80, 'B', 'So', 40) }], [], { schools: null, recruiting: null })).toEqual([]);
  });
});
