// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DOC_KEYS, docPath } from '../../engine/roster/state';
import { baseState } from '../../engine/roster/testFixtures';
import { TradePage } from './TradePage';

const badge = { bg: 'hsl(1 55% 36%)', fg: '#ffffff' };
let posted: { label: string; writes: { path: string; doc: unknown }[] } | null = null;

function setupFetch(build: (s: ReturnType<typeof baseState>) => void = () => {}, extra: Record<string, unknown> = {}) {
  posted = null;
  const s = baseState();
  build(s);
  const d: Record<string, unknown> = {
    'meta.json': { currentSeason: 79, rosterSeason: { fba: 79, fbad2: 79, fbajc: 78, fbawc: 78 }, lastSeason: { fba: 78, fbad2: 78, fbajc: 78, fbawc: 78 } },
    'leagues/fba/teams.json': { league: 'fba', teams: ['BOS', 'CAR', 'MON'].map(t => ({ teamId: t, name: `${t} Team`, abbr: t, group: 'E', logoFolder: null, badge })) },
    'leagues/fbad2/teams.json': { league: 'fbad2', teams: [{ teamId: 'AMS', name: 'AMS Team', abbr: 'AMS', group: 'PL', logoFolder: null, badge }] },
  };
  for (const k of DOC_KEYS) d[docPath(k, 79)] = s[k];
  Object.assign(d, extra);
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (url === '/api/batch') { posted = JSON.parse(String(init!.body)); return new Response(JSON.stringify({ ok: true, batchId: '1-0' })); }
    const doc = d[url.replace('/api/state/', '')];
    return doc ? new Response(JSON.stringify(doc)) : new Response('{}', { status: 404 });
  }));
}

beforeEach(() => setupFetch());
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('TradePage', () => {
  it('builds a player-for-pick trade and saves it', async () => {
    render(
      <MemoryRouter initialEntries={['/trade/fba?team=CAR']}>
        <Routes><Route path="/trade/:league" element={<TradePage />} /></Routes>
      </MemoryRouter>,
    );
    fireEvent.change(await screen.findByLabelText('Add team'), { target: { value: 'MON' } });
    const car = screen.getByRole('region', { name: 'CAR Team' });
    const mon = screen.getByRole('region', { name: 'MON Team' });
    fireEvent.click(within(car).getByText('Terence Hopkins').closest('span')!);
    fireEvent.click(within(mon).getByText('S81 own pick'));
    fireEvent.change(within(mon).getByLabelText('S81 condition'), { target: { value: 'top' } });
    fireEvent.change(within(mon).getByLabelText('S81 protected top'), { target: { value: '4' } });
    expect(screen.getByText('->MON SG-Terence Hopkins')).toBeTruthy();
    expect(screen.getByText('->CAR S81 Draft Pick(via MON)(4P)')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Make trade' }));
    await waitFor(() => expect(posted).not.toBeNull());
    expect(posted!.label).toBe('Trade CAR/MON');
    expect(posted!.writes.map(w => w.path).sort()).toEqual(['leagues/fba/S79/rosters.json', 'leagues/fba/S79/transactions.json', 'leagues/fba/picks.json']);
  });

  it('opens with both teams and the draft pick from the link already in the trade', async () => {
    render(
      <MemoryRouter initialEntries={['/trade/fba?team=CAR&team=MON&slot=7']}>
        <Routes><Route path="/trade/:league" element={<TradePage />} /></Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByRole('region', { name: 'CAR Team' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'MON Team' })).toBeTruthy();
    // The fixture has no draft under way, so the pick can't be moved; the summary naming pick #7 shows it is in the trade.
    expect(screen.getByText('The S79 draft has no pick #7 to trade')).toBeTruthy();
  });

  it("doesn't offer a pick the team has already traded away, protected or not", async () => {
    setupFetch(st => {
      st.picks = { ...st.picks, obligations: [{ id: 'o1', season: 81, originalTeam: 'MON', owner: 'CAR', condition: { kind: 'top', n: 4 }, originalCondition: { kind: 'top', n: 4 }, originSeason: 81, priority: 1, rolls: [], note: '' }] };
    });
    render(
      <MemoryRouter initialEntries={['/trade/fba?team=CAR']}>
        <Routes><Route path="/trade/:league" element={<TradePage />} /></Routes>
      </MemoryRouter>,
    );
    fireEvent.change(await screen.findByLabelText('Add team'), { target: { value: 'MON' } });
    const mon = screen.getByRole('region', { name: 'MON Team' });
    expect(within(mon).queryByText('S81 own pick')).toBeNull();
    expect(within(mon).queryByText(/owed:/)).toBeNull();
    expect(within(mon).getByText('S82 own pick')).toBeTruthy();
    // CAR holds MON's S81 pick, so CAR can still send it on.
    expect(within(screen.getByRole('region', { name: 'CAR Team' })).getByText('S81 Draft Pick(via MON)(4P)')).toBeTruthy();
  });

  it('Make fair adds picks from the team ahead and tries something different each click', async () => {
    render(
      <MemoryRouter initialEntries={['/trade/fba?team=BOS']}>
        <Routes><Route path="/trade/:league" element={<TradePage />} /></Routes>
      </MemoryRouter>,
    );
    fireEvent.change(await screen.findByLabelText('Add team'), { target: { value: 'MON' } });
    expect(screen.queryByRole('button', { name: 'Make fair' })).toBeNull();
    // BOS gives its 95-rated star for nothing: MON is far ahead, so MON sends picks.
    fireEvent.click(within(screen.getByRole('region', { name: 'BOS Team' })).getByText('Gabriel Greenwood').closest('span')!);
    expect(await screen.findByText(/Favours|Lopsided/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Make fair' }));
    const mon = screen.getByRole('region', { name: 'MON Team' });
    const sending = () => [...mon.querySelectorAll('.asset.sending')].map(e => `${e.querySelector('span')!.textContent}:${[...e.querySelectorAll('select,input')].map(x => (x as HTMLInputElement).value).join(',')}`).join('|');
    const first = sending();
    expect(first).not.toBe('');
    expect(screen.getByText(/option 1 of/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Make fair' }));
    expect(screen.getByText(/option 2 of/)).toBeTruthy();
    expect(sending()).not.toBe(first);
    // The player stays in the trade; only MON's picks changed.
    expect(within(screen.getByRole('region', { name: 'BOS Team' })).getByText('Gabriel Greenwood').closest('.asset')!.className).toContain('sending');
  });

  describe('fairness meter', () => {
    const renderTrade = () => render(
      <MemoryRouter initialEntries={['/trade/fba?team=BOS']}>
        <Routes><Route path="/trade/:league" element={<TradePage />} /></Routes>
      </MemoryRouter>,
    );

    it('is hidden until something is in the trade, then judges it', async () => {
      renderTrade();
      fireEvent.change(await screen.findByLabelText('Add team'), { target: { value: 'CAR' } });
      expect(screen.queryByText('Fairness')).toBeNull();
      const bos = screen.getByRole('region', { name: 'BOS Team' });
      fireEvent.click(within(bos).getByText('Gabriel Greenwood').closest('span')!);
      expect(await screen.findByText('Fairness')).toBeTruthy();
      expect(screen.getByText('Lopsided toward CAR Team')).toBeTruthy();
      expect(screen.getByRole('img', { name: /Lopsided toward CAR Team/ })).toBeTruthy();
    });

    it('moves to fair when the other side sends back something of similar worth', async () => {
      renderTrade();
      fireEvent.change(await screen.findByLabelText('Add team'), { target: { value: 'CAR' } });
      const bos = screen.getByRole('region', { name: 'BOS Team' });
      const car = screen.getByRole('region', { name: 'CAR Team' });
      fireEvent.click(within(bos).getByText('Gabriel Greenwood').closest('span')!); // 95, age 28, $8
      fireEvent.click(within(car).getByText('Jelani Soweto').closest('span')!); // 92, age 24, $8
      expect(screen.getByText(/Fair trade|Slightly favours|Favours/)).toBeTruthy();
      expect(screen.queryByText(/Lopsided/)).toBeNull();
    });
  });

  describe('fewer than 2 teams', () => {
    it('shows a hint instead of starting a trade when clicking an asset', async () => {
      render(
        <MemoryRouter initialEntries={['/trade/fba?team=CAR']}>
          <Routes><Route path="/trade/:league" element={<TradePage />} /></Routes>
        </MemoryRouter>,
      );
      const car = await screen.findByRole('region', { name: 'CAR Team' });
      expect(screen.getByText('Add a second team to start a trade.')).toBeTruthy();
      fireEvent.click(within(car).getByText('Terence Hopkins').closest('span')!);
      expect(within(car).getByText('Terence Hopkins').closest('.asset')?.className).not.toContain('sending');
      expect(screen.getByText('Add a second team to start a trade.')).toBeTruthy();
    });
  });

  describe('3+ team trades', () => {
    beforeEach(() => {
      setupFetch(s => {
        s.picks = {
          league: 'fba',
          obligations: [{
            id: 'imp-S81-MON-1', season: 81, originalTeam: 'MON', owner: 'CAR',
            condition: { kind: 'top', n: 4 }, originalCondition: { kind: 'top', n: 4 },
            originSeason: 81, priority: 1, rolls: [], note: '',
          }],
        };
      });
    });

    it('lets you choose a destination for a player and an owned pick', async () => {
      render(
        <MemoryRouter initialEntries={['/trade/fba?team=CAR']}>
          <Routes><Route path="/trade/:league" element={<TradePage />} /></Routes>
        </MemoryRouter>,
      );
      fireEvent.change(await screen.findByLabelText('Add team'), { target: { value: 'MON' } });
      fireEvent.change(screen.getByLabelText('Add team'), { target: { value: 'BOS' } });
      const car = screen.getByRole('region', { name: 'CAR Team' });
      fireEvent.click(within(car).getByText('S81 Draft Pick(via MON)(4P)'));
      fireEvent.change(within(car).getByLabelText('Send S81 Draft Pick(via MON)(4P) to'), { target: { value: 'BOS' } });
      fireEvent.click(within(car).getByText('Terence Hopkins').closest('span')!);
      fireEvent.change(within(car).getByLabelText('Send Terence Hopkins to'), { target: { value: 'MON' } });
      expect(screen.getByText('->BOS S81 Draft Pick(via MON)(4P)')).toBeTruthy();
      expect(screen.getByText('->MON SG-Terence Hopkins')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Make trade' }));
      await waitFor(() => expect(posted).not.toBeNull());
      expect(posted!.label).toBe('Trade CAR/MON/BOS');
    });
  });

  describe('locked rosters', () => {
    beforeEach(() => {
      setupFetch(s => { s.fba = { ...s.fba, locked: true }; });
    });

    it('shows rosters as read-only and disables Make trade', async () => {
      render(
        <MemoryRouter initialEntries={['/trade/fba?team=CAR']}>
          <Routes><Route path="/trade/:league" element={<TradePage />} /></Routes>
        </MemoryRouter>,
      );
      expect(await screen.findByText('S79 rosters are final; trades are closed.')).toBeTruthy();
      expect((screen.getByRole('button', { name: 'Make trade' }) as HTMLButtonElement).disabled).toBe(true);
    });
  });

  describe('FBAD2', () => {
    it('has no trade page: only the FBA trades', async () => {
      render(
        <MemoryRouter initialEntries={['/trade/fbad2?team=AMS']}>
          <Routes><Route path="/trade/:league" element={<TradePage />} /></Routes>
        </MemoryRouter>,
      );
      expect(await screen.findByText('Trades are for the FBA only.')).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Make trade' })).toBeNull();
    });
  });
});

describe('TradePage roster locks', () => {
  it('is read-only after the trade deadline', async () => {
    setupFetch(s => { s.freeAgents = { ...s.freeAgents, locked: true }; }, {
      'leagues/fba/S79/schedule.json': { league: 'fba', season: 79, locked: false, games: [], pauses: [{ afterGame: 645, kind: 'deadline', done: true }] },
      'leagues/fba/S79/results.json': { league: 'fba', season: 79, locked: false, games: [] },
    });
    render(
      <MemoryRouter initialEntries={['/trade/fba?team=CAR']}>
        <Routes><Route path="/trade/:league" element={<TradePage />} /></Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByText('The trade deadline has passed: roster moves are locked until the offseason; FBA contract extensions remain available')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Make trade' }) as HTMLButtonElement).disabled).toBe(true);
  });
});
