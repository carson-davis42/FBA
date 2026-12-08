import { describe, expect, it } from 'vitest';
import { trophyCase, type TrophyInput } from './trophies';
import type { FranchisesFile, HallOfFameFile, SummaryFile, Team } from '../shared/types';

const team = (teamId: string, name: string, abbr: string): Team => ({ teamId, name, abbr, group: null, logoFolder: null, badge: { bg: '#000', fg: '#fff' } });
const teams = [team('SAS', 'San Antonio Spirits', 'SAS'), team('MON', 'Montreal Chevaliers', 'MON')];
const franchises: FranchisesFile = {
  franchises: [
    { teamId: 'SAS', eras: [
      { name: 'San Antonio Spirits', abbr: 'SAS', city: 'San Antonio, Texas', from: 57, to: null },
      { name: 'San Antonio', abbr: 'USA', city: 'San Antonio, Texas', from: 1, to: 56 },
    ] },
    { teamId: 'MON', eras: [{ name: 'Montreal', abbr: 'MON', city: 'Montreal, Quebec, Canada', from: 1, to: null }] },
  ],
};
const base = { league: 'fba', locked: true, host: null } as const;
const s20 = {
  ...base, season: 20,
  champions: [{ title: 'FBA Champion', champion: 'San Antonio', runnerUp: 'Montreal', score: '1–0' }],
  confChampions: { E: 'Montreal', W: 'San Antonio' },
  awards: [{ award: 'MVP', playerId: 'p00001', teamId: 'USA' }, { award: 'MVP-PL', playerId: 'p00002', teamId: 'USA' }],
} as SummaryFile;
const s60 = {
  ...base, season: 60, champions: [],
  pastBracket: { rounds: 1, series: [{ id: 'R1-1', round: 1, home: { name: 'San Antonio Spirits', record: null, seed: null }, away: { name: 'Montreal', record: null, seed: null }, homeWins: 1, awayWins: 0, winner: 'home' }] },
} as SummaryFile;
const s79 = {
  ...base, season: 79,
  champions: [{ title: 'FBA Champion', champion: 'San Antonio Spirits', runnerUp: 'Montreal Chevaliers', score: '4–0', teamId: 'SAS', runnerUpId: 'MON' }],
  standings: [
    { teamId: 'SAS', name: 'San Antonio Spirits', group: 'West', rank: 1, w: 60, l: 22, confW: null, confL: null, diff: null, marker: null, seed: 1, playoff: { round: 4, champion: true } },
    { teamId: 'MON', name: 'Montreal Chevaliers', group: 'East', rank: 2, w: 40, l: 42, confW: null, confL: null, diff: null, marker: null, seed: null, playoff: null },
  ],
} as SummaryFile;
const hallOfFame: HallOfFameFile = {
  league: 'fba', nominees: [], removed: [],
  classes: [{ season: 'S30', inductees: [{ name: 'Old Timer', playerId: null, retiredSeason: 'S29', lines: ['MON: S8-S23', 'USA/OAK: S24-S26', '3x Conference Champion'] }] }],
};
const input: TrophyInput = { summaries: [s79, s20, s60], teams, franchises, hallOfFame };

describe('trophyCase', () => {
  it('derives the San Antonio case', () => {
    expect(trophyCase('SAS', input)).toEqual({
      championships: [20, 79], finals: [20, 79], confTitles: [20, 79], tournaments: [60, 79], divisionTitles: [],
      awards: [{ award: 'MVP', playerId: 'p00001', season: 20 }],
      hallOfFamers: [{ name: 'Old Timer', playerId: null, season: 'S30' }],
    });
  });
  it('derives the Montreal case', () => {
    const c = trophyCase('MON', input);
    expect(c.finals).toEqual([20, 79]);
    expect(c.championships).toEqual([]);
    expect(c.confTitles).toEqual([20]);
    expect(c.tournaments).toEqual([60]);
    expect(c.hallOfFamers).toHaveLength(1);
  });
  it('counts an award whose team id is a current id with no era match', () => {
    const s = { ...s20, awards: [{ award: 'MVP', playerId: 'p00003', teamId: 'MON' }] } as SummaryFile;
    expect(trophyCase('MON', { ...input, summaries: [s] }).awards).toEqual([{ award: 'MVP', playerId: 'p00003', season: 20 }]);
  });

  it('counts a tournament from bracket seeds when there are no standings or past bracket', () => {
    const s = { ...base, season: 70, champions: [], bracket: { seeds: [{ seed: 1, teams: ['MON'] }], series: [] } } as unknown as SummaryFile;
    expect(trophyCase('MON', { ...input, summaries: [s] }).tournaments).toEqual([70]);
    expect(trophyCase('SAS', { ...input, summaries: [s] }).tournaments).toEqual([]);
  });

  it('lists the regular-season division titles from the division places the summaries record', () => {
    const row = (teamId: string, name: string, division: string, divisionRank: number, w: number) =>
      ({ teamId, name, group: 'W', rank: divisionRank, w, l: 84 - w, confW: null, confL: null, diff: null, marker: null, division, divisionRank, seed: null, playoff: null });
    const s80 = { ...base, season: 80, champions: [], standings: [row('SAS', 'San Antonio Spirits', 'GU', 1, 60), row('MON', 'Montreal Chevaliers', 'AT', 2, 50)] } as SummaryFile;
    const s81 = { ...base, season: 81, champions: [], standings: [row('SAS', 'San Antonio Spirits', 'GU', 1, 58)] } as SummaryFile;
    expect(trophyCase('SAS', { ...input, summaries: [s81, s80, s79] }).divisionTitles).toEqual([
      { season: 80, division: 'GU', w: 60, l: 24 }, { season: 81, division: 'GU', w: 58, l: 26 },
    ]);
    expect(trophyCase('MON', { ...input, summaries: [s80] }).divisionTitles).toEqual([]);
    expect(trophyCase('SAS', input).divisionTitles).toEqual([]);
  });

  it('ignores a rank-1 standing when conference champions are recorded', () => {
    const s = {
      ...s79, season: 71, confChampions: { E: 'Montreal Chevaliers', W: 'Montreal Chevaliers' },
    } as SummaryFile;
    expect(trophyCase('SAS', { ...input, summaries: [s] }).confTitles).toEqual([]);
    expect(trophyCase('MON', { ...input, summaries: [s] }).confTitles).toEqual([71]);
  });

  it('reads an FFL stint from season 1 and does not match a college line', () => {
    const fr: FranchisesFile = { franchises: [{ teamId: 'MON', eras: [
      { name: 'Montreal', abbr: 'MON', city: 'Montreal', from: 4, to: null },
      { name: 'Montreal Old', abbr: 'CT', city: 'Montreal', from: 1, to: 3 },
    ] }] };
    const hof: HallOfFameFile = {
      league: 'fba', nominees: [], removed: [],
      classes: [{ season: 'S40', inductees: [
        { name: 'Ffl Guy', playerId: null, retiredSeason: 'S39', lines: ['CT: FFL-S6'] },
        { name: 'College Guy', playerId: null, retiredSeason: 'S39', lines: ['San Diego State: S1-S2'] },
      ] }],
    };
    const c = trophyCase('MON', { summaries: [], teams, franchises: fr, hallOfFame: hof });
    expect(c.hallOfFamers.map(h => h.name)).toEqual(['Ffl Guy']);
  });
});
