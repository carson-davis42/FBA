// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { baseState } from '../../engine/roster/testFixtures';
import { InterestedTeams } from './InterestedTeams';

afterEach(cleanup);

const context = { franchises: null, bios: null, draft: null, jcTeams: null };
const renderTeams = () => render(<InterestedTeams state={baseState()} teams={[]} playerId="p00030" onSign={() => {}} context={context} />);
const minimum = () => screen.getByLabelText('Minimum contract he needs') as HTMLInputElement;

// baseState: only CAR is interested in p00030, with $2 of room, so the most it can offer is $2.
describe('InterestedTeams minimum contract', () => {
  it('lists every interested team until a minimum is entered', () => {
    renderTeams();
    expect(screen.getByText('Interested teams (1)')).toBeTruthy();
    expect(minimum().value).toBe('');
  });
  it('keeps a team that can offer the minimum and drops one that cannot, saying how many are hidden', () => {
    renderTeams();
    fireEvent.change(minimum(), { target: { value: '2' } });
    expect(screen.getByText('Interested teams (1)')).toBeTruthy();
    fireEvent.change(minimum(), { target: { value: '3' } });
    expect(screen.getByText('Interested teams (0)')).toBeTruthy();
    expect(screen.getByText(/1 team can't offer that much and is hidden/)).toBeTruthy();
    expect(screen.getByText(/No team can offer .* \$3 or more/)).toBeTruthy();
    fireEvent.change(minimum(), { target: { value: '' } });
    expect(screen.getByText('Interested teams (1)')).toBeTruthy();
  });
});

describe('InterestedTeams remove', () => {
  it('removes a team from the list and brings it back with undo', () => {
    renderTeams();
    fireEvent.click(screen.getByRole('button', { name: 'Remove CAR' }));
    expect(screen.getByText('Interested teams (0)')).toBeTruthy();
    expect(screen.getByText('Every interested team has been removed.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Bring back CAR' }));
    expect(screen.getByText('Interested teams (1)')).toBeTruthy();
    expect(screen.queryByLabelText('Removed teams')).toBeNull();
  });
  it('does not open the sign panel when Remove is clicked', () => {
    let opened = 0;
    render(<InterestedTeams state={baseState()} teams={[]} playerId="p00030" onSign={() => { opened++; }} context={context} />);
    fireEvent.click(screen.getByRole('button', { name: 'Remove CAR' }));
    expect(opened).toBe(0);
  });
});

