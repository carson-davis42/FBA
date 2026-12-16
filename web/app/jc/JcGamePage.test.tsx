// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { mulberry32 } from '../../engine/d2/random';
import { playPostRound } from '../../engine/jc/postseason';
import { playConfRound, startConfTournaments } from '../../engine/jc/confTourney';
import { nextConfGame } from '../../engine/jc/watch';
import { jcPlayedFixture, jcReadyForNit, jcStateFixture } from '../../engine/jc/testFixtures';
import type { JcState } from '../../engine/jc/state';
import { bracketAround, bracketGroups } from './BracketSnippet';
import { JcGamePage, backRegion } from './JcGamePage';
import { docsOf } from './postseasonTestDocs';

let batches: { writes: { path: string }[] }[] = [];
let ready: JcState;
let oneRound: JcState;
let confStarted: JcState;
let played: JcState;
beforeAll(() => {
  ready = jcReadyForNit();
  const r = playPostRound(ready, 'nit', mulberry32(4));
  if (!r.ok) throw new Error(r.problems.join());
  oneRound = r.state;
  played = jcPlayedFixture();
  const c = startConfTournaments(played);
  if (!c.ok) throw new Error(c.problems.join());
  confStarted = c.state;
}, 300000);

function mount(s: JcState, gameNo: number, history: unknown = { seasons: [] }) {
  batches = [];
  const docs = docsOf(s);
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (url === '/api/batch') {
      batches.push(JSON.parse(String(init?.body)));
      return new Response(JSON.stringify({ batchId: 'b1', versions: {} }), { status: 200 });
    }
    if (url === '/api/history/fbajc') return new Response(JSON.stringify(history), { status: 200 });
    const doc = docs[url.replace('/api/state/', '')];
    return doc ? new Response(JSON.stringify(doc), { headers: { ETag: '"v1"' } }) : new Response('{}', { status: 404 });
  }));
  return render(
    <MemoryRouter initialEntries={[`/league/fbajc/game/${gameNo}`]}>
      <Routes><Route path="/league/fbajc/game/:gameNo" element={<JcGamePage />} /></Routes>
    </MemoryRouter>,
  );
}

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('JcGamePage', () => {
  it('shows a played NIT game with its round, line score and box score', async () => {
    const first = oneRound.postseason!.nit!.games.find(g => g.result)!;
    mount(oneRound, first.result!.gameNo);
    expect(await screen.findByText(/NIT · Round of 32/)).toBeTruthy();
    expect(screen.getByText(/FBAJC · S79 · Game/)).toBeTruthy();
    expect(document.querySelectorAll('table.box-score').length).toBe(2);
    const back = screen.getByRole('link', { name: /Back to the postseason/ });
    // The number before a team is its NIT seed, not its poll rank.
    const seeds = [...document.querySelectorAll('.scorebug .bug-rank')].map(e => e.getAttribute('title'));
    expect(seeds.every(t => /^Seed \d+$/.test(t ?? ''))).toBe(true);
    expect(seeds.length).toBeGreaterThan(0);
    // Back to the NIT tab, on the region the game is in.
    expect(back.getAttribute('href')).toBe(`/league/fbajc/postseason?tab=nit&region=${first.region}`);
  });

  it('goes back to the Final tab for a late NIT round', () => {
    // Round 5 of the NIT is the Final, shown on its own tab.
    expect(backRegion({ round: 5, region: 1 })).toBe(-1);
    expect(backRegion({ round: 4, region: 1 })).toBe(1);
    expect(backRegion({ round: 0, region: 2 })).toBe(2);
  });

  it('shows a regular-season game with a link back to the scores', async () => {
    mount(oneRound, 1);
    expect(await screen.findByText(/Game 1/)).toBeTruthy();
    expect(screen.getByRole('link', { name: /Back to scores/ })).toBeTruthy();
    expect(screen.queryByText(/NIT/)).toBeNull();
  });

  it('watches the next NIT game live and saves it once at the final buzzer', async () => {
    mount(ready, ready.postseason!.nextGameNo);
    fireEvent.click(await screen.findByRole('button', { name: 'Sim to end' }));
    await waitFor(() => expect(batches).toHaveLength(1));
    expect(batches[0].writes.map(w => w.path).sort()).toEqual(['leagues/fbajc/S79/postseason.json', 'leagues/fbajc/S79/rosters.json']);
    expect(await screen.findByRole('link', { name: /Saved/ })).toBeTruthy();
  });

  it("says so for a game that hasn't been played and isn't next", async () => {
    mount(ready, ready.postseason!.nextGameNo + 3);
    expect(await screen.findByText(/hasn't been played, and it isn't up next/)).toBeTruthy();
    cleanup();
    mount(ready, 0);
    expect(await screen.findByText(/There is no such game/)).toBeTruthy();
  });

  it('lets the NIT game be watched only once every award is picked', async () => {
    mount(ready, ready.postseason!.nextGameNo);
    expect(await screen.findByRole('button', { name: 'Auto' })).toBeTruthy();
    cleanup();
    const noAwards = { ...ready, awards: { ...ready.awards!, mvp: ready.awards!.mvp, national: ready.awards!.national.map((a, i) => (i === 0 ? { ...a, playerId: null } : a)) } };
    mount(noAwards, noAwards.postseason!.nextGameNo);
    expect(await screen.findByText(/hasn't been played, and it isn't up next/)).toBeTruthy();
  });

  it('watches the next regular-season game live, saves results and rosters, and links back to the scores', async () => {
    mount(jcStateFixture(), 1);
    fireEvent.click(await screen.findByRole('button', { name: 'Sim to end' }));
    await waitFor(() => expect(batches).toHaveLength(1));
    expect(batches[0].writes.map(w => w.path).sort()).toEqual(['leagues/fbajc/S79/results.json', 'leagues/fbajc/S79/rosters.json']);
    const saved = await screen.findByRole('link', { name: /Saved/ });
    expect(saved.getAttribute('href')).toBe('/league/fbajc/scores');
  });

  it('shows the poll rank of each ranked team before its name on the scorebug', async () => {
    const s = jcStateFixture();
    const g = s.schedule!.days[0].games[0];
    const rest = s.teams.teams.map(t => t.teamId).filter(id => id !== g.home && id !== g.away);
    s.rankings = { league: 'fbajc', season: s.season, locked: false, snapshots: [{ afterDay: 0, order: [g.home, ...rest.slice(0, 5), g.away, ...rest.slice(5)] }] };
    mount(s, 1);
    await screen.findByRole('button', { name: 'Sim to end' });
    expect([...document.querySelectorAll('.scorebug .bug-rank')].map(e => e.textContent)).toEqual(['7', '1']);
  });

  it("does not let a later regular-season game be watched before the one before it", async () => {
    mount(jcStateFixture(), 2);
    expect(await screen.findByText(/hasn't been played, and it isn't up next/)).toBeTruthy();
  });

  it('offers the next game after saving: the next NIT game, and the next regular-season game', async () => {
    mount(ready, ready.postseason!.nextGameNo);
    fireEvent.click(await screen.findByRole('button', { name: 'Sim to end' }));
    expect((await screen.findByRole('link', { name: /Next game/ })).getAttribute('href')).toBe(`/league/fbajc/game/${ready.postseason!.nextGameNo + 1}`);
    cleanup();
    mount(jcStateFixture(), 1);
    fireEvent.click(await screen.findByRole('button', { name: 'Sim to end' }));
    expect((await screen.findByRole('link', { name: /Next game/ })).getAttribute('href')).toBe('/league/fbajc/game/2');
  });

  it("counts the day's watch list in the line at the top of a game page", async () => {
    const s = jcStateFixture();
    // A preseason poll: 25 ranked teams, so the day's watch list holds 25 games.
    const top = s.schedule!.days[0].games.slice(0, 25).map(g => g.home);
    const rest = s.teams.teams.map(t => t.teamId).filter(id => !top.includes(id));
    mount({ ...s, rankings: { league: 'fbajc', season: s.season, locked: false, snapshots: [{ afterDay: 0, order: [...top, ...rest] }] } }, 1);
    expect(await screen.findByText(/Watch list 1 of 25/)).toBeTruthy();
  });

  it('shows the bracket around a tournament game, played or live, and a preseason tournament game', async () => {
    const first = oneRound.postseason!.nit!.games.find(g => g.result)!;
    mount(oneRound, first.result!.gameNo);
    const bracket = await screen.findByLabelText('Bracket');
    expect(bracket.querySelector('.bk-here')).toBeTruthy();
    expect(bracket.querySelectorAll('.bk-card').length).toBeGreaterThanOrEqual(2);
    cleanup();
    mount(ready, ready.postseason!.nextGameNo);
    expect(await screen.findByLabelText('Bracket')).toBeTruthy();
    cleanup();
    const s = jcStateFixture();
    const tg = s.schedule!.days[0].games.find(g => g.tournament);
    expect(tg).toBeTruthy();
    if (tg) {
      mount(s, tg.gameNo);
      const b = await screen.findByLabelText('Bracket');
      expect(b.querySelectorAll('.bk-card')).toHaveLength(6);
      expect(b.querySelector('.bk-here')).toBeTruthy();
      // The tournament is named across the snippet and at the top of the page.
      const name = s.schedule!.tournaments.find(f => f.id === tg.tournament)!.name;
      expect(b.querySelector('.bk-title')!.textContent).toBe(name);
      expect(document.querySelector('.page-kicker')!.textContent).toContain(`FBAJC · ${name} · S${s.season}`);
      fireEvent.click(screen.getByRole('button', { name: 'Sim to end' }));
      cleanup();
    }
  });

  it("puts the conference standings beside a game of the regular season's last four days", async () => {
    // Day 26 of 29, the first of every team's final four games: games 2701-2808.
    const g = played.schedule!.days.find(d => d.day === 26)!.games[0];
    mount(played, g.gameNo);
    const table = await screen.findByLabelText(/standings$/);
    expect(table.querySelector('h3')!.textContent).toBe(`${played.teams.teams.find(t => t.teamId === g.home)!.group} standings`);
    expect(table.textContent).toContain('4 games left');
    // The twelve teams of the conference, with the two playing marked.
    expect(table.querySelectorAll('tbody tr')).toHaveLength(12);
    expect([...table.querySelectorAll('tr.jc-playing td:nth-child(2)')].map(td => td.textContent)).toHaveLength(2);
    cleanup();
    // The day before the run-in has no table, and neither does a neutral-day game.
    mount(played, played.schedule!.days.find(d => d.day === 25)!.games[0].gameNo);
    await screen.findByText(/FBAJC/);
    expect(screen.queryByLabelText(/standings$/)).toBeNull();
    cleanup();
    mount(played, played.schedule!.days.find(d => d.day === 29)!.games[0].gameNo);
    expect((await screen.findByLabelText(/standings$/)).textContent).toContain('The last game of the regular season');
  });

  it('draws a conference tournament as four games leading into two, and two into one from the final four', () => {
    for (const b of confStarted.postseason!.conf) {
      const semis = b.games.filter(g => g.next && !b.games.find(x => x.id === g.next!.id)!.next);
      const final = b.games.find(g => !g.next)!;
      expect(semis).toHaveLength(2);
      for (const g of b.games) {
        const groups = bracketGroups(b, g.id);
        // Two slots while there is a slot beside this one; from the final four on, the two semifinals into the final alone.
        expect(groups).toHaveLength(g.next && !semis.includes(g) ? 2 : 1);
        expect(groups.flatMap(x => [x.target, ...x.pair]).some(x => x.id === g.id)).toBe(true);
      }
      // A semifinal and the final both draw the same group: the two semifinals leading into the final.
      for (const g of [semis[0], semis[1], final]) {
        const [only] = bracketGroups(b, g.id);
        expect(only.target.id).toBe(final.id);
        expect(only.pair.map(x => x.id).sort()).toEqual(semis.map(x => x.id).sort());
      }
    }
  });

  it('shows the two semifinals leading into the final once a conference tournament reaches the final four', async () => {
    let s = confStarted;
    for (let i = 0; i < 2; i++) {
      const r = playConfRound(s, mulberry32(10 + i));
      if (!r.ok) throw new Error(r.problems.join());
      s = r.state;
    }
    const next = nextConfGame(s);
    if (typeof next === 'string') throw new Error(next);
    mount(s, next.gameNo);
    const bracket = await screen.findByLabelText('Bracket');
    // Two games on the left, one on the right: both semifinals, then the final they feed.
    expect(bracket.querySelectorAll('.bk-card')).toHaveLength(3);
    const feet = [...bracket.querySelectorAll('.bk-foot')].map(e => e.textContent ?? '');
    expect(feet.filter(t => t.startsWith('Semifinals'))).toHaveLength(2);
    expect(feet.filter(t => t.includes('this game'))).toHaveLength(1);
    expect(feet[2]).toBe('Final');
  });

  it('draws the NIT and March Madness final four as two games into one', () => {
    const brackets = [oneRound.postseason!.nit, oneRound.postseason!.mm].filter(b => b !== null);
    expect(brackets.length).toBeGreaterThan(0);
    for (const b of brackets) {
      const final = b.games.find(g => !g.next)!;
      const semis = b.games.filter(g => g.next?.id === final.id);
      expect(semis).toHaveLength(2);
      for (const g of [...semis, final]) {
        const around = bracketAround(b, g.id)!;
        expect(around.target.id).toBe(final.id);
        expect(around.pair.map(x => x.id).sort()).toEqual(semis.map(x => x.id).sort());
      }
    }
  });

  it('stands a conference tournament final on its last champions, and fills this season in once it is won', async () => {
    const rounds = (from: JcState, n: number, seed: number): JcState => {
      let s = from;
      for (let i = 0; i < n; i++) {
        const r = playConfRound(s, mulberry32(seed + i));
        if (!r.ok) throw new Error(r.problems.join());
        s = r.state;
      }
      return s;
    };
    const atFinal = rounds(confStarted, 3, 20);
    const next = nextConfGame(atFinal);
    if (typeof next === 'string') throw new Error(next);
    const conf = next.bracketId;
    const history = {
      seasons: [
        { season: atFinal.season - 1, jc: { confChampions: [{ conf, tournament: next.home, regularSeason: [] }] } },
        { season: atFinal.season - 2, jc: { confChampions: [{ conf, tournament: next.away, regularSeason: [] }] } },
      ],
    };

    mount(atFinal, next.gameNo, history);
    const shelf = await screen.findByLabelText(`${conf} tournament champions`);
    // The bracket gives way to it while the final is played, and this season sits on top, still to be decided.
    expect(screen.queryByLabelText('Bracket')).toBeNull();
    expect([...shelf.querySelectorAll('.jc-champ-season')].map(e => e.textContent))
      .toEqual([`S${atFinal.season}`, `S${atFinal.season - 1}`, `S${atFinal.season - 2}`]);
    expect(shelf.querySelector('.jc-champ.now')!.textContent).toContain('vs');
    cleanup();

    // Once it is won, the champion tops the shelf and the filled-in bracket is back under it.
    const done = rounds(atFinal, 1, 30);
    const final = done.postseason!.conf.find(b => b.id === conf)!.games.find(g => !g.next)!;
    const r = final.result!;
    const champion = r.homePts > r.awayPts ? r.home : r.away;
    mount(done, r.gameNo, history);
    const after = await screen.findByLabelText(`${conf} tournament champions`);
    const top = after.querySelector('.jc-champ.now')!;
    expect(top.className).toContain('won');
    expect(top.textContent).toContain(done.teams.teams.find(t => t.teamId === champion)!.name);
    expect(top.textContent).toContain('Champion');
    expect(screen.getByLabelText('Bracket')).toBeTruthy();
  });

  it('goes back to the conference of a conference tournament game', async () => {
    const first = confStarted.postseason!.conf.flatMap(b => b.games.map(g => ({ b, g }))).find(x => x.g.round === 1 && x.g.home && x.g.away)!;
    const played = playConfRound(confStarted, mulberry32(3));
    if (!played.ok) throw new Error(played.problems.join());
    mount(played.state, 3133);
    const link = await screen.findByRole('link', { name: /Back to the postseason/ });
    expect(link.getAttribute('href')).toBe(`/league/fbajc/postseason?tab=conference&conf=${encodeURIComponent(first.b.id)}`);
  });

  it('watches the next conference tournament game live', async () => {
    mount(confStarted, 3133);
    fireEvent.click(await screen.findByRole('button', { name: 'Sim to end' }));
    await waitFor(() => expect(batches).toHaveLength(1));
    expect(batches[0].writes.map(w => w.path).sort()).toEqual(['leagues/fbajc/S79/postseason.json', 'leagues/fbajc/S79/rosters.json']);
  });
});
