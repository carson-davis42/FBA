// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { mulberry32 } from '../../engine/d2/random';
import { playAllConf, startConfTournaments } from '../../engine/jc/confTourney';
import { setFields } from '../../engine/jc/fieldMoves';
import { playPostToEnd } from '../../engine/jc/postseason';
import { jcPlayedFixture, jcReadyForNit } from '../../engine/jc/testFixtures';
import type { JcState } from '../../engine/jc/state';
import { JcAwardsPage } from './JcAwardsPage';
import { docsOf } from './postseasonTestDocs';

let batches: { writes: { path: string; baseVersion: string | null }[] }[] = [];
let withFields: JcState;
let ready: JcState;
let tournamentsDone: JcState;
beforeAll(() => {
  const must = (r: { ok: boolean; state?: JcState; problems?: string[] }): JcState => {
    if (!r.ok) throw new Error(r.problems!.join());
    return r.state!;
  };
  const conf = must(playAllConf(must(startConfTournaments(jcPlayedFixture())), mulberry32(5)));
  withFields = must(setFields(conf));
  ready = jcReadyForNit();
  tournamentsDone = must(playPostToEnd(must(playPostToEnd(ready, 'nit', mulberry32(2))), 'mm', mulberry32(3)));
}, 300000);

function mount(s: JcState, path = '/league/fbajc/awards') {
  batches = [];
  const docs = docsOf(s);
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (url === '/api/batch') {
      batches.push(JSON.parse(String(init?.body)));
      return new Response(JSON.stringify({ batchId: 'b1', versions: {} }), { status: 200 });
    }
    const doc = docs[url.replace('/api/state/', '')];
    return doc ? new Response(JSON.stringify(doc), { headers: { ETag: '"v1"' } }) : new Response('{}', { status: 404 });
  }));
  return render(<MemoryRouter initialEntries={[path]}><JcAwardsPage /></MemoryRouter>);
}

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('JcAwardsPage', () => {
  it('starts the awards after the fields are set', async () => {
    mount(withFields);
    fireEvent.click(await screen.findByRole('button', { name: 'Start the awards' }));
    await waitFor(() => expect(batches).toHaveLength(1));
    expect(batches[0].writes.map(w => w.path)).toEqual(['leagues/fbajc/S79/awards.json']);
    expect(batches[0].writes[0].baseVersion).toBeNull();
  });

  it('shows the six national races with odds and says the NIT can start when every award is picked', async () => {
    mount(ready);
    expect(await screen.findByText(/Every award has a winner/)).toBeTruthy();
    // A tile for each of the six, and one race at a time with its score broken into its three parts.
    expect(screen.getAllByRole('button', { name: /^Show / })).toHaveLength(6);
    const poy = screen.getByRole('region', { name: 'Trae York Player of the Year' });
    expect(within(poy).getByText('award score')).toBeTruthy();
    expect([...poy.querySelectorAll('.jc-aw-parts dt')].map(d => d.textContent)).toEqual(['Points', 'Rating', 'Team success']);
    fireEvent.click(screen.getByRole('button', { name: 'Show Dawson Chudnovsky Defensive Player of the Year' }));
    const dpoy = screen.getByRole('region', { name: 'Dawson Chudnovsky Defensive Player of the Year' });
    expect(within(dpoy).getByText('Saved/G')).toBeTruthy();
    // Every row says the player's class.
    expect(within(dpoy).getByRole('columnheader', { name: 'Class' })).toBeTruthy();
    expect([...dpoy.querySelectorAll('tbody tr')].every(tr => /^(Fr|So|Jr|Sr)$/.test(tr.children[2].textContent ?? ''))).toBe(true);
    expect(screen.queryByRole('region', { name: 'Trae York Player of the Year' })).toBeNull();
    // The other kinds of award have their own tabs.
    fireEvent.click(screen.getByRole('tab', { name: 'Conference' }));
    expect(screen.getAllByRole('button', { name: /^Show / }).length).toBeGreaterThan(1);
    expect(screen.getAllByRole('region')).toHaveLength(1);
    fireEvent.click(screen.getByRole('tab', { name: 'All-American' }));
    expect(screen.getByText('Picked after the NIT and March Madness.')).toBeTruthy();
    expect((screen.getByRole('button', { name: /Finish S79 season/ }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('picking a different winner saves the awards doc once', async () => {
    mount(ready);
    const poy = await screen.findByRole('region', { name: 'Trae York Player of the Year' });
    const pick = within(poy).getAllByRole('button', { name: 'Pick' }).find(b => !(b as HTMLButtonElement).disabled)!;
    fireEvent.click(pick);
    await waitFor(() => expect(batches).toHaveLength(1));
    expect(batches[0].writes.map(w => w.path)).toEqual(['leagues/fbajc/S79/awards.json']);
  });

  it('clicking a player row picks him, the same as the Pick button', async () => {
    mount(ready);
    const poy = await screen.findByRole('region', { name: 'Trae York Player of the Year' });
    const pickable = within(poy).getAllByRole('row').find(r => r.classList.contains('pickable'))!;
    fireEvent.click(pickable);
    await waitFor(() => expect(batches).toHaveLength(1));
    expect(batches[0].writes.map(w => w.path)).toEqual(['leagues/fbajc/S79/awards.json']);
  });

  it('shows ranked suggestions for a chosen slot, with the score and where it comes from, and a click picks', async () => {
    mount(tournamentsDone, '/league/fbajc/awards?tab=allAmerican');
    expect(await screen.findByText(/Pick a slot to see the suggestions/)).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Choose Team 1 C 3'));
    const heading = await screen.findByRole('heading', { name: 'Suggestions for Team 1 C' });
    const panel = heading.parentElement!;
    const rows = [...panel.querySelectorAll('tbody tr')];
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.length).toBeLessThanOrEqual(25);
    // Only centers are offered for C, best score first, each with its breakdown.
    expect(rows.every(r => r.children[3].textContent === 'C')).toBe(true);
    expect(rows[0].textContent).toMatch(/score [\d.]+ = [\d.]+ PPG \+ [\d.]+ rtg \+ [\d.]+ team/);
    const scores = rows.map(r => Number(/score ([\d.]+) =/.exec(r.textContent ?? '')![1]));
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
    fireEvent.click(rows[0]);
    await waitFor(() => expect(batches).toHaveLength(1));
    expect(batches[0].writes[0].path).toBe('leagues/fbajc/S79/awards.json');
    const doc = (batches[0].writes[0] as unknown as { doc: { allAmerican: { team: number; slots: { slot: string; playerId: string | null }[] }[] } }).doc;
    const aa = doc.allAmerican;
    expect(aa[0].slots[2]).toEqual({ slot: 'C', playerId: expect.any(String) });
  });

  it('after both tournaments: the All-American picker offers 15 slots and the MVP lists the champion roster', async () => {
    mount(tournamentsDone, '/league/fbajc/awards?tab=allAmerican');
    expect(await screen.findByRole('button', { name: 'Suggest all three teams' })).toBeTruthy();
    expect(screen.getByLabelText('Choose Team 1 G 1')).toBeTruthy();
    expect(screen.getByLabelText('Choose Team 3 ANY 5')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Tournament MVPs' }));
    const mvp = screen.getByRole('combobox', { name: 'March Madness MVP' }) as HTMLSelectElement;
    expect(mvp.options.length).toBe(6);
    fireEvent.click(screen.getByRole('tab', { name: 'All-American' }));
    fireEvent.click(screen.getByRole('button', { name: 'Suggest all three teams' }));
    await waitFor(() => expect(batches).toHaveLength(1));
    expect(batches[0].writes[0].path).toBe('leagues/fbajc/S79/awards.json');
  });
});
