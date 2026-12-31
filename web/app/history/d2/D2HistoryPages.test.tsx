// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PlayersFile, SummaryFile, TeamsFile } from '../../../engine/shared/types';
import { HistoryHome } from '../HistoryHome';
import { D2AwardsPage } from './D2AwardsPage';
import { D2ChampionshipsPage } from './D2ChampionshipsPage';
import { D2HistoryHome } from './D2HistoryHome';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const players: PlayersFile = {
  nextId: 3,
  players: {
    p00001: { id: 'p00001', name: 'Cameron Lučić', birthSeason: 40 },
    p00002: { id: 'p00002', name: 'Ray Allen', birthSeason: 41 },
  },
};
const teams: TeamsFile = {
  league: 'fbad2',
  teams: [{ teamId: 'LIS', name: 'Atlético Lisboa', abbr: 'LIS', group: 'PL', logoFolder: null, badge: { bg: '#112233', fg: '#ffffff' } }],
};

const s55: SummaryFile = {
  league: 'fbad2', season: 55, locked: true, host: null,
  champions: [
    { title: 'D2 International Champion (1)', champion: 'Oslo Idrettslag', runnerUp: 'Bern', score: '4-1', group: 'D2', finalsMvp: 'p00001' },
    { title: 'D2 International Champion (2)', champion: 'Riga', runnerUp: null, score: null, group: 'D2' },
  ],
  awards: [{ award: 'MVP-D2', playerId: 'p00001', teamId: 'OSL' }, { award: 'MVP-D2', playerId: 'p00001', teamId: 'OSL' }],
};
const s69: SummaryFile = {
  league: 'fbad2', season: 69, locked: true, host: null,
  champions: [
    { title: 'Premier League Champion', champion: 'Atlético Lisboa', runnerUp: 'Roma Pallacanestro', score: '4-2', group: 'PL', finalsMvp: 'p00002' },
    { title: 'Ultra League Champion', champion: 'Oslo Idrettslag', runnerUp: 'Bern', score: null, group: 'UL' },
  ],
  awards: [{ award: 'MVP-PL', playerId: 'p00002', teamId: 'LIS' }],
  rsChampions: [{ group: 'PL', teams: ['Münchner BC', 'Roma Pallacanestro'] }],
};

function stub() {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url === '/api/history/fbad2') return new Response(JSON.stringify({ seasons: [s55, s69], errors: [] }));
    if (url === '/api/history/fba') return new Response(JSON.stringify({ seasons: [], errors: [] }));
    if (url === '/api/state/players.json') return new Response(JSON.stringify(players), { headers: { ETag: '"0000000000000001"' } });
    if (url === '/api/state/leagues/fbad2/teams.json') return new Response(JSON.stringify(teams), { headers: { ETag: '"0000000000000002"' } });
    return new Response('{}', { status: 404 });
  }));
}
const renderAt = (el: React.ReactElement) => render(<MemoryRouter>{el}</MemoryRouter>);

describe('D2 history pages', () => {
  it('the hub links to the sections and the league switch', async () => {
    stub();
    renderAt(<D2HistoryHome />);
    expect(await screen.findByRole('heading', { name: 'History' })).toBeTruthy();
    const href = (name: string) => screen.getByRole('link', { name }).getAttribute('href');
    expect(href('Championships')).toBe('/history/fbad2/championships');
    expect(href('Awards')).toBe('/history/fbad2/awards');
    expect(href('Seasons')).toBe('/history/fbad2/season/69');
    expect(href('Teams')).toBe('/history/fbad2/teams');
    expect(href('Drafts')).toBe('/history/fbad2/drafts');
    expect(href('FBA')).toBe('/history');
    expect(href('D2')).toBe('/history/fbad2');
  });

  it('the hub cards are a title and a symbol, with no description text', async () => {
    stub();
    renderAt(<D2HistoryHome />);
    await screen.findByRole('heading', { name: 'History' });
    expect(screen.queryByText(/Every D2 champion|Every D2 draft board/)).toBeNull();
    for (const name of ['Championships', 'Awards', 'Seasons', 'Teams', 'Drafts']) {
      expect(screen.getByRole('link', { name }).querySelector('[data-icon]'), name).not.toBeNull();
    }
  });

  it('lists the titles newest first with linked known teams', async () => {
    stub();
    const { container } = renderAt(<D2ChampionshipsPage />);
    expect(await screen.findByRole('heading', { name: 'D2 Championships' })).toBeTruthy();
    await screen.findAllByRole('listitem');
    // One tab per championship that has been won; the first is shown.
    const tabs = within(screen.getByRole('group', { name: 'Championship' })).getAllByRole('button');
    expect(tabs.map(t => t.textContent)).toEqual(['Premier League', 'United League', 'D2 International']);
    const shown = () => [...container.querySelectorAll<HTMLElement>('.champ-row')];
    expect(shown()).toHaveLength(1);
    expect(within(shown()[0]).getByRole('link', { name: 'Atlético Lisboa' }).getAttribute('href')).toBe('/history/fbad2/teams/LIS');
    expect(shown()[0].textContent).toContain('Roma Pallacanestro');
    expect(within(shown()[0]).queryByRole('link', { name: 'Roma Pallacanestro' })).toBeNull();
    expect(shown()[0].textContent).toContain('Series MVP');
    fireEvent.click(tabs[2]);
    const text = shown().map(r => r.textContent).join(' ');
    expect(text).toContain('Champions (1)');
    expect(text).toContain('Champions (2)');
  });

  it('shows MVPs, regular-season champions and the most-MVP list', async () => {
    stub();
    renderAt(<D2AwardsPage />);
    expect(await screen.findByRole('heading', { name: 'D2 Awards' })).toBeTruthy();
    const row = (await screen.findByRole('link', { name: 'S69' })).closest('tr') as HTMLElement;
    expect(row.textContent).toContain('Münchner BC / Roma Pallacanestro');
    expect(row.textContent).toContain('Atlético Lisboa');
    expect(row.textContent).not.toContain('(LIS)');
    const most = (await screen.findByRole('heading', { name: 'Most MVPs' })).parentElement!.querySelector('ol') as HTMLElement;
    expect(within(most).getAllByRole('listitem')[0].textContent).toContain('Ray Allen');
    expect(within(most).getAllByRole('listitem')[0].textContent).toContain('×1');
  });

  it('has a tab for each D2 level, showing only that level\'s awards', async () => {
    stub();
    renderAt(<D2AwardsPage />);
    const nav = await screen.findByRole('navigation', { name: 'D2 level' });
    expect(within(nav).getAllByRole('link').map(l => l.textContent)).toEqual(['Premier League', 'World League', 'United League', 'International League', 'Before the split']);
    expect(within(nav).getByRole('link', { name: 'Premier League' }).getAttribute('aria-current')).toBe('page');
    fireEvent.click(within(nav).getByRole('link', { name: 'World League' }));
    expect(await screen.findByText('No World League awards on record.')).toBeTruthy();
  });

  it('the FBA hub shows the league switch', async () => {
    stub();
    renderAt(<HistoryHome />);
    expect((await screen.findByRole('link', { name: 'D2' })).getAttribute('href')).toBe('/history/fbad2');
  });
});
