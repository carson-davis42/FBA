// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Retiree } from '../../engine/offseason/retirement';
import type { PlayersFile } from '../../engine/shared/types';
import { RetirementTribute } from './RetirementTribute';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const retiree = (playerId: string, name: string): Retiree => ({ playerId, name, league: 'fba', teamId: 'BOS', position: 'PG', age: 33 });
const players = { nextId: 3, players: {} } as unknown as PlayersFile;
const docs: Record<string, unknown> = {
  'meta.json': { currentSeason: 80, rosterSeason: { fba: 80, fbad2: 80, fbajc: 80, fbawc: 79 }, lastSeason: { fba: 79, fbad2: 79, fbajc: 79, fbawc: 79 } },
  'leagues/fba/playerBios.json': { league: 'fba', bios: [
    { playerId: 'p00001', born: 'S50', entries: ['BOS-S70-S72'] },
    { playerId: 'p00002', born: 'S48', entries: ['Duke-S60-S63', 'S62 National Champion', 'BOS-S64-S78', '3x MVP', 'HOF-S85'] },
  ] },
};

function mount(list: Retiree[], onClose = vi.fn()) {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url === '/api/history/fba' || url === '/api/history/fbad2') return new Response(JSON.stringify({ league: url.split('/').pop(), seasons: [], errors: [] }));
    const doc = docs[url.replace('/api/state/', '')];
    return doc ? new Response(JSON.stringify(doc), { headers: { ETag: '"v1"' } }) : new Response('{}', { status: 404 });
  }));
  render(<MemoryRouter><RetirementTribute retirees={list} place={r => r.teamId ?? ''} players={players} onClose={onClose} /></MemoryRouter>);
  return onClose;
}

describe('RetirementTribute', () => {
  it('honours the lesser career first and builds each player\'s page a stage at a time', async () => {
    const onClose = mount([retiree('p00002', 'Great Star'), retiree('p00001', 'Role Player')]);
    expect(await screen.findByText(/Retirement tribute \u00b7 1 of 2/)).toBeTruthy();
    expect(screen.getByText('Role Player')).toBeTruthy();
    expect(screen.queryByText(/Played for BOS/)).toBeNull();
    // Skip player goes straight to the next player, from the very first screen.
    fireEvent.click(screen.getByRole('button', { name: 'Skip player' }));
    expect(screen.getByText(/2 of 2/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Skip player' })).toBeNull();
    return;
  });

  it('plays one player through', async () => {
    const onClose = mount([retiree('p00002', 'Great Star'), retiree('p00001', 'Role Player')]);
    expect(await screen.findByText(/Retirement tribute \u00b7 1 of 2/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Begin the career' }));
    expect(screen.getByText('Played for BOS')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('The career in all')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next player' }));
    expect(screen.getByText(/2 of 2 \u00b7 The greatest career/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Begin the career' }));
    expect(screen.getByText('Started at Duke')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    // Earlier stages stay on the page as it builds, and a school that sent him to the pros says he went undrafted when no draft record exists.
    expect(screen.getByText('Started at Duke')).toBeTruthy();
    expect(screen.getByText('Went undrafted')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show the whole career' }));
    expect(screen.getByText('The career in all')).toBeTruthy();
    expect(screen.getAllByText('3\u00d7 MVP').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
    expect(onClose).toHaveBeenCalled();
  });
});
