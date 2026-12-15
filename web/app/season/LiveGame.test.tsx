// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mulberry32 } from '../../engine/d2/random';
import { lineup } from '../../engine/season/moves';
import { simGame, type SimTeam } from '../../engine/season/sim';
import { fbaSeasonState } from '../../engine/season/testFixtures';
import { LiveGame } from './LiveGame';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function setup(save: () => Promise<void>) {
  const state = fbaSeasonState();
  const sim = simGame(1, lineup(state, 'BOS') as SimTeam, lineup(state, 'CAR') as SimTeam, mulberry32(3));
  render(<MemoryRouter><LiveGame state={state} sim={sim} save={save} back={{ to: '/x', label: 'back ▸' }} /></MemoryRouter>);
}

describe('LiveGame', () => {
  it('saves exactly once at the final buzzer and links back', async () => {
    const save = vi.fn(async () => {});
    setup(save);
    fireEvent.click(screen.getByRole('button', { name: 'Next possession' }));
    expect(save).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Sim to end' }));
    expect(await screen.findByRole('link', { name: 'Saved · back ▸' })).toBeTruthy();
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('shows a failed save and retries on request', async () => {
    const save = vi.fn()
      .mockRejectedValueOnce(new Error('This data changed in another tab'))
      .mockResolvedValueOnce(undefined);
    setup(save);
    fireEvent.click(screen.getByRole('button', { name: 'Sim to end' }));
    expect(await screen.findByText('This data changed in another tab')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry save' }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole('link', { name: 'Saved · back ▸' })).toBeTruthy();
  });

  it('names the league and shows each team\'s full name and record in the banner', () => {
    const state = fbaSeasonState();
    const sim = simGame(1, lineup(state, 'BOS') as SimTeam, lineup(state, 'CAR') as SimTeam, mulberry32(3));
    const results = { league: 'fba' as const, season: state.season, locked: false, games: [{ gameNo: 1, home: 'BOS', away: 'CAR', homePts: 90, awayPts: 80 }] };
    render(<MemoryRouter><LiveGame state={{ ...state, results }} sim={sim} save={async () => {}} back={{ to: '/x', label: 'back ▸' }} /></MemoryRouter>);
    const bug = document.querySelector('.scorebug')!.textContent!;
    const name = (id: string) => state.teams.teams.find(t => t.teamId === id)!.name;
    expect(bug).toContain(`${name('BOS')}1-0`);
    expect(bug).toContain(`${name('CAR')}0-1`);
    expect(document.querySelector('.page-kicker')!.textContent).toMatch(/^FBA · (Eastern|Western) Conference( · (Eastern|Western) Conference)? · S\d+$/);
  });

  it('shows a college game in two halves, stopping at each 10-minute mark', () => {
    const state = { ...fbaSeasonState(), league: 'fbajc' as never };
    const sim = simGame(1, lineup(state, 'BOS') as SimTeam, lineup(state, 'CAR') as SimTeam, mulberry32(3));
    render(<MemoryRouter><LiveGame state={state} sim={sim} save={async () => {}} initialShown={70} /></MemoryRouter>);
    expect(screen.getByRole('option', { name: 'Next 10-minute mark' })).toBeTruthy();
    expect(screen.queryByRole('option', { name: 'End of quarter' })).toBeNull();
    expect(document.querySelector('.scorebug')!.textContent).toContain('2H · 50 possessions left');
    expect([...document.querySelectorAll('.line-score th')].map(x => x.textContent)).toEqual(['', '1H', '2H', 'T']);
    expect(document.querySelector('.pbp')!.textContent).not.toMatch(/Q\d/);
    expect([...document.querySelectorAll('.wp-periods span')].map(x => x.textContent)).toEqual(sim.ot ? ['1H', '2H', 'OT'] : ['1H', '2H']);
  });

  it('runs Auto only as far as the Until choice, then pauses', async () => {
    vi.useFakeTimers();
    try {
      setup(async () => {});
      const until = screen.getByRole('combobox', { name: 'Until' }) as HTMLSelectElement;
      const middle = () => document.querySelector('.scorebug')!.textContent!;
      const run = async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Auto' }));
        // One timer per possession, each set after the last has rendered.
        for (let k = 0; k < 200 && screen.queryByRole('button', { name: 'Pause' }); k++) await act(async () => { await vi.advanceTimersByTimeAsync(1500); });
      };
      fireEvent.change(until, { target: { value: 'quarter' } });
      await run();
      expect(middle()).toContain('90 possessions left');
      await run();
      expect(middle()).toContain('60 possessions left');
      // The half has been reached, so that choice has nowhere left to stop.
      expect((screen.getByRole('option', { name: 'End of 1st half' }) as HTMLOptionElement).disabled).toBe(true);
      fireEvent.change(until, { target: { value: 'final10' } });
      await run();
      expect(middle()).toContain('10 possessions left');
      expect(until.value).toBe('end');
      await run();
      expect(middle()).toContain('Final');
    } finally {
      vi.useRealTimers();
    }
  }, 30000);
});
