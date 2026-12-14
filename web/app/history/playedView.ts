import type { SeasonLeague } from '../../engine/season/schedule';
import type { SeasonState } from '../../engine/season/state';
import type { LeagueId, PlayersFile, TeamsFile } from '../../engine/shared/types';

/** The slice of a season the shared game views read (names, teams, colours), for a game from a past season's files. */
export function playedView(league: LeagueId, season: number, teams: TeamsFile, players: PlayersFile, seeds?: Map<string, number>): SeasonState {
  return {
    league: league as SeasonLeague, season, teams, players, results: null,
    ...(seeds ? { pollRanks: seeds, rankKind: 'seed' } : {}),
  } as unknown as SeasonState;
}
