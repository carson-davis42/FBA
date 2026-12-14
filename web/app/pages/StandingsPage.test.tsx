// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fullD2State, fullDivisionState, regularSeasonDone } from '../../engine/playoffs/testFixtures';
import { d2SeasonState, fbaSeasonState } from '../../engine/season/testFixtures';
import { META, stubApi } from '../d2/testDocs';
import { seasonDocs } from '../season/testDocs';
import { StandingsPage } from './StandingsPage';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const renderAt = (path: string) => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes><Route path="/league/:league/standings" element={<StandingsPage />} /></Routes>
  </MemoryRouter>,
);

describe('StandingsPage', () => {
  it('lists each FBA conference in standings order with records', async () => {
    const s = fbaSeasonState();
    const games = [
      { gameNo: 1, home: 'CAR', away: 'BOS', homePts: 70, awayPts: 60 },
      { gameNo: 2, home: 'DEN', away: 'MEM', homePts: 50, awayPts: 80 },
    ];
    stubApi(seasonDocs({ ...s, results: { ...s.results!, games } }));
    renderAt('/league/fba/standings');
    const tables = await screen.findAllByRole('table');
    const east = within(tables[0]).getAllByRole('row').slice(1).map(r => r.textContent);
    expect(east[0]).toContain('CAR Club');
    expect(east[0]).toContain('1-0');
    expect(east[1]).toContain('BOS Club');
  });

  it('ignores teams that join in a later season', async () => {
    const s = fbaSeasonState();
    const badge = s.teams.teams[0].badge;
    const teams = { ...s.teams, teams: [...s.teams.teams,
      { teamId: 'T32', name: 'Team 32', abbr: 'T32', group: 'East', logoFolder: null, badge, fromSeason: 80 },
      { teamId: 'PHI', name: 'Philly Phantoms', abbr: 'PHI', group: 'West', logoFolder: null, badge, fromSeason: 80 }] };
    stubApi(seasonDocs({ ...s, teams }));
    renderAt('/league/fba/standings');
    await screen.findAllByRole('table');
    expect(screen.queryByText(/Team 32/)).toBeNull();
    expect(screen.queryByText(/Philly Phantoms/)).toBeNull();
  });

  it('shows one table per D2 league', async () => {
    stubApi(seasonDocs(d2SeasonState()));
    renderAt('/league/fbad2/standings');
    expect((await screen.findAllByRole('table'))).toHaveLength(2);
  });

  it('shows promotion/relegation as clinch bars with a key, not letter markers', async () => {
    const s = regularSeasonDone(fullD2State());
    stubApi(seasonDocs(s));
    renderAt('/league/fbad2/standings');
    const key = await screen.findByRole('list', { name: 'Standings key' });
    expect(key.textContent).toContain('Relegated');
    expect(screen.getAllByRole('img', { name: 'Relegated' }).length).toBeGreaterThanOrEqual(6);
    expect(screen.queryByText(/▼/)).toBeNull();
  });
});

describe('StandingsPage with divisions', () => {
  it('shows both divisions and a wild-card table for each conference', async () => {
    stubApi({ ...seasonDocs(regularSeasonDone(fullDivisionState())), 'meta.json': { ...META, currentSeason: 80 } });
    renderAt('/league/fba/standings');
    await screen.findAllByRole('table');
    for (const name of ['Atlantic', 'Great Lakes', 'Pacific', 'Gulf']) expect(screen.getByRole('heading', { name })).toBeTruthy();
    expect(screen.getAllByRole('heading', { name: 'Wild card' })).toHaveLength(2);
    expect(screen.getAllByRole('table')).toHaveLength(4 + 2 + 1);
  });
  it('shows GB in the wild-card table from the cutline: a dash for the last team in, "+n" for a team ahead, a number behind', async () => {
    stubApi({ ...seasonDocs(regularSeasonDone(fullDivisionState())), 'meta.json': { ...META, currentSeason: 80 } });
    renderAt('/league/fba/standings');
    await screen.findAllByRole('table');
    const heading = screen.getAllByRole('heading', { name: 'Wild card' })[0];
    const rows = [...heading.nextElementSibling!.querySelectorAll('tbody tr')];
    const gbOf = (r: Element) => r.querySelectorAll('td')[6].textContent;
    expect(gbOf(rows[1])).toBe('—');
    expect(gbOf(rows[0])).toMatch(/^\+\d+(\.5)?$|^—$/);
    expect(rows.slice(2).every(r => /^\d+(\.5)?$|^—$/.test(gbOf(r) ?? ''))).toBe(true);
    // Games left: the regular season is over, so none.
    expect(rows.every(r => r.querySelectorAll('td')[4].textContent === '0')).toBe(true);
  });
  it('keeps the two conference tables before S80', async () => {
    const s = fbaSeasonState();
    stubApi(seasonDocs(s));
    renderAt('/league/fba/standings');
    await screen.findAllByRole('table');
    expect(screen.queryByRole('heading', { name: 'Wild card' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Eastern Conference' })).toBeTruthy();
  });
});
