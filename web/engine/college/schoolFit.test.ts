import { describe, expect, it } from 'vitest';
import type { JcSchoolHistoryFile, Prospect } from '../shared/types';
import { positionNeed, schoolFits, schoolSuccessScores } from './schoolFit';
import { collegeClassState, collegeCurrentClassState, collegeTeams } from './testFixtures';

const school = (teamId: string, mm: Partial<Record<'app' | 'sweet16' | 'elite8' | 'final4' | 'titleGame' | 'champion', number[]>>, rs: number[] = []): JcSchoolHistoryFile['schools'][number] => ({
  teamId, mm: { app: [], sweet16: [], elite8: [], final4: [], titleGame: [], champion: [], ...mm }, rsChampion: rs.map(season => ({ season, conf: null })), confTournament: [], mmWins: null,
});
const history = (schools: JcSchoolHistoryFile['schools']): JcSchoolHistoryFile => ({ league: 'fbajc', throughSeason: 78, schools });

describe('schoolSuccessScores', () => {
  const teams = collegeTeams().teams;
  const h = history([
    school('BAY', { app: [78], sweet16: [78], elite8: [78], final4: [78], titleGame: [78], champion: [78] }, [78]),
    school('TEX', { app: [60] }),
  ]);
  it('scales recent success out of 30 and historic out of 20 against the best school', () => {
    const s = schoolSuccessScores(teams, h, [], 79);
    expect(s.get('BAY')).toEqual({ teamId: 'BAY', recent: 4 * 11, historic: 11, score: 50 });
    expect(s.get('TEX')!.recent).toBe(0);
    expect(s.get('TEX')!.score).toBe(Math.round((20 * 2) / 11));
    expect(s.get('DUKE')!.score).toBe(0);
  });
  it('weighs the newest of the last five seasons most and counts older ones only as history', () => {
    const recent = schoolSuccessScores(teams, history([school('BAY', { app: [79] }), school('TEX', { app: [75] }), school('DUKE', { app: [74] })]), [], 79);
    expect(recent.get('BAY')!.recent).toBe(2 * 5);
    expect(recent.get('TEX')!.recent).toBe(2 * 1);
    expect(recent.get('DUKE')!.recent).toBe(0);
    expect(recent.get('DUKE')!.historic).toBe(2);
  });
  it('ignores seasons after the last finished one', () => {
    expect(schoolSuccessScores(teams, history([school('BAY', { app: [79] })]), [], 78).get('BAY')!.historic).toBe(0);
  });
  it('gives everyone 0 without any history', () => {
    expect([...schoolSuccessScores(teams, null, [], 79).values()].map(s => s.score)).toEqual([0, 0, 0]);
  });
});

describe('positionNeed', () => {
  const state = collegeClassState();
  const prospect = (playerId: string): Prospect => state.recruiting.recruits.find(r => r.playerId === playerId)!;
  const zion = prospect('p01914'); // PG
  const malik = prospect('p01915'); // SG
  const eli = prospect('p01916'); // PF
  it('is open for an empty spot, and for a spot an unnamed player holds', () => {
    expect(positionNeed(state, 'BAY', malik)).toMatchObject({ kind: 'open', holderId: null, note: 'Open SG spot' });
    expect(positionNeed(state, 'TEX', { ...malik, position: 'SF' })).toMatchObject({ kind: 'open', note: 'SF spot held by an unnamed player' });
  });
  it('is filled by a named player the recruit does not beat, and an upgrade when he is rated higher', () => {
    expect(positionNeed(state, 'BAY', zion)).toMatchObject({ kind: 'filled', holderId: 'p00485', note: 'Jaden Moss (82) holds the PG spot' });
    expect(positionNeed(state, 'BAY', { ...zion, rating: 90 }).kind).toBe('upgrade');
    expect(positionNeed(state, 'BAY', { ...zion, rating: 70 }).kind).toBe('filled');
  });
  it('counts a named senior as leaving on the board of the class that plays next season, but not on this season\'s', () => {
    expect(positionNeed(state, 'BAY', eli)).toMatchObject({ kind: 'open', holderId: 'p00488', note: 'Omar Reed is a senior and leaves' });
    expect(positionNeed(collegeCurrentClassState(), 'BAY', eli).kind).toBe('filled');
  });
  it('is taken once another player of the board has committed there', () => {
    const committed = { ...state, recruiting: { ...state.recruiting, recruits: state.recruiting.recruits.map(r => (r.playerId === 'p01915' ? { ...r, committedTo: 'BAY' } : r)) } };
    expect(positionNeed(committed, 'BAY', { ...zion, position: 'SG', playerId: 'p09999' })).toMatchObject({ kind: 'taken', takenBy: 'p01915' });
    expect(positionNeed(committed, 'BAY', malik).kind).toBe('open');
  });
});

describe('schoolFits', () => {
  const state = collegeClassState();
  const malik = state.recruiting.recruits.find(r => r.playerId === 'p01915')!; // SG
  it('puts schools with an open spot first, then by success, then by name', () => {
    const success = schoolSuccessScores(state.teams.teams, history([school('DUKE', { app: [78], sweet16: [78], elite8: [78], final4: [78], titleGame: [78], champion: [78] })]), [], 79);
    const fits = schoolFits(state, malik, success);
    // BAY and TEX have an open SG spot; DUKE's SG is a named-less player, so open too, and its success lifts it.
    expect(fits[0].teamId).toBe('DUKE');
    expect(fits.map(f => f.teamId).slice().sort()).toEqual(['BAY', 'DUKE', 'TEX']);
    expect(fits[0].fit).toBe(50 + 50);
    expect(fits[1].fit).toBe(50);
  });
  it('ranks by need alone without success scores', () => {
    const fits = schoolFits(state, { ...malik, position: 'PG' }, null);
    expect(fits.find(f => f.teamId === 'TEX')!.need.kind).toBe('open');
    expect(fits.find(f => f.teamId === 'BAY')!.need.kind).toBe('filled');
    expect(fits[fits.length - 1].fit).toBe(0);
  });
});
