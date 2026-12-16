// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { AllAmericanSuggestion } from '../../engine/jc/awards';
import { JC_ALL_AMERICAN_SLOTS } from '../../engine/shared/types';
import { AllAmericanBoard } from './AllAmericanBoard';

afterEach(cleanup);

const suggestion = (playerId: string): AllAmericanSuggestion => ({
  playerId, teamId: 'T', position: 'C', classYear: 'Sr', ppg: 20, tournamentPpg: 0, rating: 90, games: 30, score: 80, parts: { ppg: 30, rating: 30, team: 20 }, odds: '+100',
});
const awards = ([1, 2, 3] as const).map(team => ({ team, slots: JC_ALL_AMERICAN_SLOTS.map(slot => ({ slot, playerId: team === 1 && slot === 'C' ? 'taken' : null })) }));

describe('AllAmericanBoard', () => {
  it('leaves a player already on a team out of the suggestions', () => {
    render(<AllAmericanBoard awards={awards} suggestions={[suggestion('taken'), suggestion('free')]} disabled={false}
      who={id => `name ${id}`} teamCell={id => id} logo={() => null} onPick={() => {}} />);
    fireEvent.click(screen.getByLabelText('Choose Team 2 C 3'));
    const panel = screen.getByRole('heading', { name: 'Suggestions for Team 2 C' }).parentElement!;
    expect([...panel.querySelectorAll('tbody tr')].map(r => r.children[1].textContent)).toEqual(['name free']);
  });
});
