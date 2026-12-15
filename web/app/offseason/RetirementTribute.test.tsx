// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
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
  it('honours the lesser career first, a step at a time, and the greater one last', async () => {
    const onClose = mount([retiree('p00002', 'Great Star'), retiree('p00001', 'Role Player')]);
    expect(await screen.findByText(/Retirement tribute · 1 of 2/)).toBeTruthy();
    expect(screen.getByRole('status').textContent).toContain('Role Player');
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('status').textContent).toContain('BOS');
    fireEvent.click(screen.getByRole('button', { name: 'Skip to next player' }));
    expect(screen.getByText(/2 of 2 · The greatest career/)).toBeTruthy();
    expect(screen.getByRole('status').textContent).toContain('Great Star');
    for (let i = 0; i < 20 && screen.queryByRole('button', { name: 'Finish' }) === null; i++) fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Career'));
    expect(screen.getByRole('status').textContent).toContain('3× MVP');
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
    expect(onClose).toHaveBeenCalled();
  });
});
