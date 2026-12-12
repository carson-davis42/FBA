import type { TeamsFile } from './types';

/** A team's abbreviation as it is shown now (a D2 club renamed after its logo has new letters); its id when the team list is missing or lacks it. */
export function teamAbbr(teams: Pick<TeamsFile, 'teams'> | null | undefined, teamId: string): string {
  return teams?.teams.find(t => t.teamId === teamId)?.abbr ?? teamId;
}

/** Teams in alphabetical order by name, for dropdowns (the teams file lists them by code, with teams that joined later at the end). */
export function byName<T extends { name: string }>(teams: readonly T[]): T[] {
  return [...teams].sort((a, b) => a.name.localeCompare(b.name));
}
