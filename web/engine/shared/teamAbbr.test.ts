import { describe, expect, it } from 'vitest';
import { teamAbbr } from './teamAbbr';

describe('teamAbbr', () => {
  const teams = { teams: [{ teamId: 'ROME', name: 'Roma Pallacanestro', abbr: 'ROMA', group: 'PL', logoFolder: null, badge: { bg: '#000', fg: '#fff' } }] };
  it('gives the shown abbreviation, else the id', () => {
    expect(teamAbbr(teams, 'ROME')).toBe('ROMA');
    expect(teamAbbr(teams, 'LON')).toBe('LON');
    expect(teamAbbr(null, 'ROME')).toBe('ROME');
  });
});
