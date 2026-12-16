// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { EarnedNamesContext, markEarned } from './earnedNames';
import { PlayerName } from './PlayerName';

afterEach(cleanup);

describe('earned names', () => {
  const earned = new Set(['p00001']);

  it('marks only the placeholder of a player who has earned a name', () => {
    expect(markEarned('p00001', 'Unnamed', earned)).toBe('Unnamed*');
    expect(markEarned('p00001', 'Unnamed (NEV)', earned)).toBe('Unnamed* (NEV)');
    expect(markEarned('p00001', 'Unnamed* (NEV)', earned)).toBe('Unnamed* (NEV)');
    expect(markEarned('p00001', 'Xavier Cole', earned)).toBe('Xavier Cole');
    expect(markEarned('p00002', 'Unnamed', earned)).toBe('Unnamed');
  });

  it('shows the mark wherever a name is rendered inside the provider', () => {
    const { container } = render(
      <EarnedNamesContext.Provider value={earned}><PlayerName id="p00001" name="Unnamed" /> <PlayerName id="p00002" name="Unnamed" /></EarnedNamesContext.Provider>,
    );
    expect(container.textContent).toBe('Unnamed* Unnamed');
  });
});
