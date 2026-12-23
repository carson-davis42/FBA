// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import type { RosterEntry } from '../../engine/shared/types';
import { RosterTable } from './RosterTable';

afterEach(cleanup);

const entry = (position: RosterEntry['position'], playerId: string | null, rating: number | null): RosterEntry =>
  ({ playerId, position, rating, age: playerId ? 20 : null, points: 0, contractEnd: playerId ? 82 : null, contractAmount: playerId ? 2 : null });
const players = { p1: { id: 'p1', name: 'Ann One', birthSeason: 60 }, p2: { id: 'p2', name: 'Bea Two', birthSeason: 60 } };
const names = () => screen.getAllByRole('row').slice(1).map(r => (r as HTMLTableRowElement).cells[1].textContent);

describe('RosterTable order', () => {
  it('lists the main league PG to C even when a player was added at the end', () => {
    render(<MemoryRouter><RosterTable league="fba" entries={[entry('PG', 'p1', 70), entry('C', 'p2', 71), entry('PF', 'p3', 74)]} players={{ ...players, p3: { id: 'p3', name: 'Cy Three', birthSeason: 60 } }} renderExtra={() => null} /></MemoryRouter>);
    expect(names()).toEqual(['Ann One', 'Cy Three', 'Bea Two']);
  });
});

describe('RosterTable vacant rows', () => {
  it('shows a vacant row for a position nobody plays', () => {
    render(<MemoryRouter><RosterTable league="fba" entries={[entry('PG', 'p1', 70), entry('SG', null, null)]} players={players} /></MemoryRouter>);
    expect(names()).toContain('Vacant');
  });
  it('hides a vacant row left beside a player at the same position', () => {
    render(<MemoryRouter><RosterTable league="fba" entries={[entry('PG', 'p1', 70), entry('PF', null, null), entry('PF', 'p2', 74)]} players={players} /></MemoryRouter>);
    expect(names()).not.toContain('Vacant');
    expect(names()).toHaveLength(2);
  });
});
