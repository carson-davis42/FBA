import { describe, expect, it } from 'vitest';
import { byName, teamAbbr } from './teamAbbr';

describe('teamAbbr', () => {
  const teams = { teams: [{ teamId: 'ROME', name: 'Roma Pallacanestro', abbr: 'ROMA', group: 'PL', logoFolder: null, badge: { bg: '#000', fg: '#fff' } }] };
  it('gives the shown abbreviation, else the id', () => {
    expect(teamAbbr(teams, 'ROME')).toBe('ROMA');
    expect(teamAbbr(teams, 'LON')).toBe('LON');
    expect(teamAbbr(null, 'ROME')).toBe('ROME');
  });
});

describe('byName', () => {
  it('sorts teams alphabetically by name, wherever they sit in the file, without changing the list', () => {
    const list = [{ name: 'Maine Wildcats' }, { name: 'Montreal Chevaliers' }, { name: 'Boise Talons' }, { name: 'Manhattan Magic' }, { name: 'Philly Phantoms' }];
    expect(byName(list).map(t => t.name)).toEqual(['Boise Talons', 'Maine Wildcats', 'Manhattan Magic', 'Montreal Chevaliers', 'Philly Phantoms']);
    expect(list[0].name).toBe('Maine Wildcats');
  });
});
