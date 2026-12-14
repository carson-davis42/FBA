// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BoxScorePage } from './BoxScorePage';
import { PlayedSeriesPage } from './PlayedSeriesPage';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const team = (teamId: string, name: string) => ({ teamId, name, abbr: teamId, group: 'E', logoFolder: null, badge: { bg: '#112233', fg: '#ffffff' } });
const players = { nextId: 3, players: { p00001: { id: 'p00001', name: 'Ann Able', birthSeason: 60 }, p00002: { id: 'p00002', name: 'Bo Baker', birthSeason: 60 } } };
const line = (playerId: string, pts: number) => ({ playerId, pts, att: 10, def: 8, stops: 5, allowed: 6 });
const game = (gameNo: number, homePts: number, awayPts: number) => ({
  gameNo, seriesId: 'FINALS', gameInSeries: gameNo, home: 'BOS', away: 'UTA', homePts, awayPts,
  box: { home: [line('p00001', homePts)], away: [line('p00002', awayPts)] },
});
const docs: Record<string, unknown> = {
  '/api/state/players.json': players,
  '/api/state/leagues/fba/teams.json': { league: 'fba', teams: [team('BOS', 'Boston'), team('UTA', 'Utah')] },
  '/api/state/leagues/fba/S80/playoffs.json': {
    league: 'fba', season: 80, locked: true, seeds: [], queue: [], outcome: null,
    series: [{ id: 'FINALS', group: null, round: 4, home: 'BOS', away: 'UTA', homeSeed: 1, awaySeed: 1, homeWins: 2, awayWins: 0, winner: null, next: null }],
    games: [game(1, 30, 20), game(2, 25, 21)],
  },
  '/api/state/leagues/fbawc/teams.json': { league: 'fbawc', teams: [team('ITA', 'Italy'), team('BRA', 'Brazil')] },
  '/api/state/leagues/fbawc/S80/worldcup.json': {
    league: 'fbawc', season: 80, groupGames: [{ gameNo: 7, home: 'ITA', away: 'BRA', homePts: 44, awayPts: 39, box: { home: [line('p00001', 44)], away: [line('p00002', 39)] } }], knockout: [],
  },
};

function renderAt(path: string) {
  vi.stubGlobal('fetch', vi.fn(async (url: string) =>
    url in docs ? new Response(JSON.stringify(docs[url]), { headers: { ETag: '"0000000000000001"' } }) : new Response('{}', { status: 404 })));
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/history/:league/season/:season/series/:seriesId" element={<PlayedSeriesPage />} />
        <Route path="/history/:league/season/:season/game/:seriesId" element={<BoxScorePage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('PlayedSeriesPage', () => {
  it('totals each player over the series, and opens any game\'s box score', async () => {
    renderAt('/history/fba/season/80/series/FINALS');
    const home = await screen.findByRole('table', { name: 'BOS series stats' });
    const cells = within(home).getAllByRole('cell').map(c => c.textContent);
    expect(cells).toEqual(['Ann Able', '2', '55', '27.5', '20', '2.75', '16', '10', '12']);
    fireEvent.click(screen.getByRole('link', { name: 'Game 2' }));
    expect(screen.getByRole('heading', { name: 'Final: UTA 21 @ BOS 25' })).toBeTruthy();
    fireEvent.click(screen.getByRole('link', { name: 'Series stats' }));
    expect(screen.getByRole('table', { name: 'UTA series stats' })).toBeTruthy();
  });

  it('says so when the series has no games on file', async () => {
    renderAt('/history/fba/season/79/series/FINALS');
    expect(await screen.findByText('No games recorded for this series.')).toBeTruthy();
  });
});

describe('BoxScorePage for a tournament played in the app', () => {
  it('shows the played game\'s box score', async () => {
    renderAt('/history/fbawc/season/80/game/G7');
    expect(await screen.findByRole('heading', { name: 'Final: BRA 39 @ ITA 44' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ann Able' })).toBeTruthy();
  });
});
