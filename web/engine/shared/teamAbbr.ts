import type { TeamsFile } from './types';

/** A team's abbreviation as it is shown now (a D2 club renamed after its logo has new letters); its id when the team list is missing or lacks it. */
export function teamAbbr(teams: Pick<TeamsFile, 'teams'> | null | undefined, teamId: string): string {
  return teams?.teams.find(t => t.teamId === teamId)?.abbr ?? teamId;
}
