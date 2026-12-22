// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import type { Team } from '../../engine/shared/types';
import type { PortalMove, RecruitProfile } from '../../engine/history/recruitProfile';
import { RecruitProfileCard } from './RecruitProfileCard';

afterEach(cleanup);

const badge = { bg: '#000', fg: '#fff' };
const teams: Team[] = [
  { teamId: 'DUKE', name: 'Duke', abbr: 'DUKE', group: 'ACC', logoFolder: null, badge },
  { teamId: 'KU', name: 'Kansas', abbr: 'KU', group: 'B12', logoFolder: null, badge },
];
const recruit: RecruitProfile = { season: 79, rank: 4, classSize: 120, positionRank: 2, pos: 'PG', stars: 4, rating: 81, consensus: 88.5, school: 'Duke', teamId: 'DUKE' };
const move: PortalMove = { season: 80, rank: 3, portalSize: 40, pos: 'PG', rating: 83, fromSchool: 'Duke', fromTeamId: 'DUKE', toSchool: 'Kansas', toTeamId: 'KU' };
const show = (r: RecruitProfile[], p: PortalMove[]) => render(<MemoryRouter><RecruitProfileCard recruit={r} portal={p} teams={teams} /></MemoryRouter>);

describe('RecruitProfileCard', () => {
  it('shows nothing for a player who was in no class', () => {
    expect(show([], []).container.textContent).toBe('');
  });
  it('shows the class, his rank, stars, rating, score and school, then a later portal move', () => {
    const { container } = show([recruit], [move]);
    const rows = [...container.querySelectorAll('.honor-rows li')].map(l => l.textContent);
    expect(rows[0]).toContain('S79 class');
    expect(rows[0]).toContain('#4 of 120 · #2 PG');
    expect(rows[0]).toContain('★★★★');
    expect(rows[0]).toContain('Rating 81');
    expect(rows[0]).toContain('Recruiting score 88.5');
    expect(rows[0]).toContain('Signed with');
    expect(rows[0]).toContain('Duke');
    expect(rows[1]).toContain('S80 portal');
    expect(rows[1]).toContain('#3 of 40');
    expect(rows[1]).toMatch(/Duke.*→.*Kansas/);
  });
  it('links the class and the portal row to that season\'s recruiting page', () => {
    const { getByRole } = show([recruit], [move]);
    expect(getByRole('link', { name: 'S79 class' }).getAttribute('href')).toBe('/history/fbajc/recruiting?class=79');
    expect(getByRole('link', { name: 'S80 portal' }).getAttribute('href')).toBe('/history/fbajc/recruiting?class=80');
  });
  it('leaves out what an early class never recorded', () => {
    const { container } = show([{ ...recruit, season: 60, positionRank: null, pos: 'OUT', stars: null, rating: null, consensus: null }], []);
    const row = container.querySelector('.honor-rows li')!.textContent!;
    expect(row).toContain('OUT');
    expect(row).not.toMatch(/★|Rating|Recruiting score/);
  });
});
