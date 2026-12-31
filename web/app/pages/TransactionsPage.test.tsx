// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Team, TransactionsFile } from '../../engine/shared/types';
import { TransactionsPage } from './TransactionsPage';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const team = (teamId: string, name: string): Team => ({ teamId, name, abbr: teamId, group: null, logoFolder: null, badge: { bg: '#000', fg: '#fff' } });
const docs: Record<string, unknown> = {
  '/api/state/meta.json': { currentSeason: 81 },
  '/api/state/players.json': { nextId: 1, players: {} },
  '/api/state/leagues/fba/teams.json': { league: 'fba', teams: [team('BOS', 'Boston'), team('MEM', 'Memphis'), team('BOI', 'Boise')] },
  '/api/state/leagues/fba/S81/transactions.json': {
    league: 'fba', season: 81, entries: [
      { seq: 1, batchId: 'a', type: 'released', teams: ['BOI'], lines: ['Released SG-Zed Old (contract ended)'] },
      { seq: 2, batchId: 'b', type: 'signed', teams: ['MEM'], lines: ['Signed SG-Zed Old (1/$1, thru S81)'] },
      { seq: 3, batchId: 'c', type: 'trade', teams: ['BOS', 'MEM'], lines: ['Trade line'] },
    ],
  } satisfies TransactionsFile,
};

describe('TransactionsPage team filter', () => {
  it('shows every move, then only the chosen team\'s', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => url in docs ? new Response(JSON.stringify(docs[url]), { headers: { ETag: '"0000000000000001"' } }) : new Response('{}', { status: 404 })));
    render(<MemoryRouter initialEntries={['/league/fba/transactions']}><Routes><Route path="/league/:league/transactions" element={<TransactionsPage />} /></Routes></MemoryRouter>);
    const select = await screen.findByLabelText('Team');
    expect(screen.getAllByText(/^#\d$/)).toHaveLength(3);
    fireEvent.change(select, { target: { value: 'MEM' } });
    expect(screen.getAllByText(/^#\d$/).map(e => e.textContent)).toEqual(['#3', '#2']);
    fireEvent.change(select, { target: { value: 'BOI' } });
    expect(screen.getAllByText(/^#\d$/).map(e => e.textContent)).toEqual(['#1']);
  });
});
