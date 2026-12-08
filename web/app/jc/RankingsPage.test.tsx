// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { jcStateFixture, jcUnstartedFixture } from '../../engine/jc/testFixtures';
import type { JcState } from '../../engine/jc/state';
import { RankingsPage } from './RankingsPage';

function mount(s: JcState) {
  const p = `leagues/fbajc/S${s.season}`;
  const docs: Record<string, unknown> = {
    'calendar.json': s.calendar,
    'players.json': s.players,
    'leagues/fbajc/teams.json': s.teams,
    [`${p}/rosters.json`]: s.rosters,
  };
  if (s.schedule) docs[`${p}/schedule.json`] = s.schedule;
  if (s.results) docs[`${p}/results.json`] = s.results;
  if (s.rankings) docs[`${p}/rankings.json`] = s.rankings;
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const doc = docs[url.replace('/api/state/', '')];
    return doc ? new Response(JSON.stringify(doc), { headers: { ETag: '"v1"' } }) : new Response('{}', { status: 404 });
  }));
  return render(<MemoryRouter><RankingsPage /></MemoryRouter>);
}

function withSnaps(): { s: JcState; pre: string[]; after1: string[] } {
  const s = jcStateFixture();
  const pre = s.teams.teams.map(t => t.teamId);
  // swap #1 and #2, move #25 out and #30 in at the last spot of the top 25
  const after1 = [...pre];
  [after1[0], after1[1]] = [after1[1], after1[0]];
  [after1[24], after1[29]] = [after1[29], after1[24]];
  s.rankings = { league: 'fbajc', season: s.season, locked: false, snapshots: [{ afterDay: 0, order: pre }, { afterDay: 1, order: after1 }] };
  return { s, pre, after1 };
}

const bodyRows = () => [...document.querySelectorAll('tbody tr')].map(r => r.textContent ?? '');

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('RankingsPage', () => {
  it('shows the latest snapshot top 25 with change labels', async () => {
    const { s } = withSnaps();
    mount(s);
    await screen.findByLabelText('Snapshot');
    const rows = bodyRows();
    expect(rows.length).toBe(25);
    expect(rows[0]).toContain('C00T01');
    expect(rows[0]).toContain('+1');
    expect(rows[1]).toContain('C00T00');
    expect(rows[1]).toContain('-1');
    expect(rows[2]).toContain('--');
    expect(rows[24]).toContain('NR');
    expect(rows[24]).toContain('C02T05');
  });

  it('lists the teams that dropped out', async () => {
    const { s } = withSnaps();
    mount(s);
    await screen.findByLabelText('Snapshot');
    const line = screen.getByText(/Dropped out/);
    expect(line.textContent).toContain('C02T00 U');
  });

  it('lists the next ten teams under the Top 25 as also receiving votes, and hides it when everything is shown', async () => {
    const { s, after1 } = withSnaps();
    mount(s);
    const name = (id: string) => s.teams.teams.find(t => t.teamId === id)!.name;
    const line = (await screen.findByText(/Also receiving votes/)).closest('p')!;
    const expected = after1.slice(25, 35).map((id, i) => `${name(id)} ${10 - i}`).join(', ');
    expect(line.textContent).toBe(`Also receiving votes: ${expected}`);
    fireEvent.click(screen.getByLabelText('Show all 216'));
    expect(screen.queryByText(/Also receiving votes/)).toBeNull();
  });

  it('Show all 216 lists the full order', async () => {
    const { s } = withSnaps();
    mount(s);
    await screen.findByLabelText('Snapshot');
    fireEvent.click(screen.getByLabelText('Show all 216'));
    expect(bodyRows().length).toBe(216);
  });

  it('the preseason snapshot has -- in every change cell and no dropped line', async () => {
    const { s } = withSnaps();
    mount(s);
    await screen.findByLabelText('Snapshot');
    fireEvent.change(screen.getByLabelText('Snapshot'), { target: { value: '0' } });
    const cells = [...document.querySelectorAll('tbody td.rk-change')].map(c => c.textContent);
    expect(cells.length).toBe(25);
    expect(cells.every(c => c === '--')).toBe(true);
    expect(screen.queryByText(/Dropped out/)).toBeNull();
    expect(screen.getByRole('option', { name: 'Preseason' })).toBeTruthy();
    expect(screen.getByRole('option', { name: 'After day 1' })).toBeTruthy();
  });

  it('shows one conference in ranking order, with its place in the conference and in the nation', async () => {
    const { s, after1 } = withSnaps();
    mount(s);
    const pick = await screen.findByLabelText('Conference');
    const conf = s.teams.teams[0].group!;
    fireEvent.change(pick, { target: { value: conf } });
    const mine = after1.filter(id => s.teams.teams.find(t => t.teamId === id)!.group === conf);
    const rows = [...document.querySelectorAll('table[aria-label="Rankings"] tbody tr')];
    expect(rows).toHaveLength(mine.length);
    rows.forEach((r, i) => {
      const cells = [...r.querySelectorAll('td')].map(c => c.textContent);
      expect(cells[0]).toBe(String(i + 1));
      expect(cells[1]).toBe(String(after1.indexOf(mine[i]) + 1));
    });
    expect(screen.queryByText(/Also receiving votes/)).toBeNull();
  });

  it('filters the projected rankings by conference too', async () => {
    const s = jcUnstartedFixture();
    mount(s);
    const pick = await screen.findByLabelText('Conference');
    const conf = s.teams.teams[0].group!;
    fireEvent.change(pick, { target: { value: conf } });
    const rows = [...document.querySelectorAll('table[aria-label="Projected rankings"] tbody tr')];
    expect(rows).toHaveLength(s.teams.teams.filter(t => t.group === conf).length);
    expect(rows.map(r => r.querySelector('td')!.textContent)).toEqual(rows.map((_, i) => String(i + 1)));
  });

  it('projects the rankings from the rosters before the season starts, open spots as average walk-ons', async () => {
    const s = jcUnstartedFixture();
    const [first] = Object.keys(s.rosters.teams);
    s.rosters.teams[first] = s.rosters.teams[first].map((e, i) => (i === 0 ? { ...e, playerId: null, rating: null } : { ...e, rating: 99 }));
    mount(s);
    expect(await screen.findByText(/Projected preseason rankings/)).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Projected Top 25' })).toBeTruthy();
    const top = document.querySelector('table[aria-label="Projected rankings"] tbody tr')!;
    expect(top.textContent).toContain(s.teams.teams.find(t => t.teamId === first)!.name);
    expect(bodyRows()).toHaveLength(25);
    fireEvent.click(screen.getByRole('checkbox'));
    expect(bodyRows()).toHaveLength(s.teams.teams.length);
  });
});
