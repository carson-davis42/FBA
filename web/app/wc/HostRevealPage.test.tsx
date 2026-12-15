// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HostRevealPage } from './HostRevealPage';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const d2 = { league: 'fbad2', teams: [{ teamId: 'ROM', name: 'Rome FC', abbr: 'ROM', city: 'Rome', country: 'Italy' }, { teamId: 'LON', name: 'London FC', abbr: 'LON', city: 'London', country: 'England' }] };
let batches: { writes: { path: string; doc: { hosts: { season: number; city: string }[] } }[] }[] = [];

function mount(hosts: unknown[]) {
  batches = [];
  const docs: Record<string, unknown> = { 'meta.json': { currentSeason: 80 }, 'leagues/fbawc/hosts.json': { hosts }, 'leagues/fbad2/teams.json': d2 };
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (url === '/api/batch') { batches.push(JSON.parse(String(init?.body))); return new Response(JSON.stringify({ batchId: 'b', versions: {} })); }
    const doc = docs[url.replace('/api/state/', '')];
    return doc ? new Response(JSON.stringify(doc), { headers: { ETag: '"v1"' } }) : new Response('{}', { status: 404 });
  }));
  return render(<MemoryRouter><HostRevealPage /></MemoryRouter>);
}

describe('HostRevealPage', () => {
  it('opens an envelope that names and saves the next host from a city that has not hosted', async () => {
    mount([{ season: 82, city: 'London', country: 'England' }, { season: 84, city: 'X', country: 'Y' }, { season: 86, city: 'Z', country: 'Q' }]);
    fireEvent.click(await screen.findByRole('button', { name: /Open the envelope for the S88 World Cup host/ }));
    await waitFor(() => expect(batches).toHaveLength(1));
    expect(batches[0].writes[0].path).toBe('leagues/fbawc/hosts.json');
    expect(batches[0].writes[0].doc.hosts.find(h => h.season === 88)?.city).toBe('Rome');
    expect((await screen.findByRole('status')).textContent).toContain('Rome');
  });

  it('offers the next unrevealed season when later hosts are already known', async () => {
    mount([{ season: 82, city: 'London', country: 'England' }, { season: 84, city: 'X', country: 'Y' }, { season: 86, city: 'Z', country: 'Q' }, { season: 88, city: 'Paris', country: 'France' }]);
    expect(await screen.findByRole('button', { name: /S90 World Cup host/ })).toBeTruthy();
  });
});
