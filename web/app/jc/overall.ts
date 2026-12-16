import { postseasonGames } from '../../engine/jc/confTourney';
import type { JcState } from '../../engine/jc/state';
import { records } from '../../engine/season/standings';
import type { GameResult } from '../../engine/shared/types';

/**
 * Every game a team has played this season: the regular season (its preseason tournaments included) and the postseason — the
 * conference tournaments, the NIT and March Madness. All of them count towards a team's overall W-L.
 *
 * The regular-season standings are built from `state.results` alone, so no postseason game ever reaches them.
 */
export const seasonGames = (state: JcState): GameResult[] => [...(state.results?.games ?? []), ...postseasonGames(state.postseason)];

/** Each team's overall record as "W-L", postseason games counted. */
export function overallRecords(state: JcState): Map<string, string> {
  const recs = records(state.teams.teams.map(t => ({ teamId: t.teamId, group: t.group })), seasonGames(state));
  return new Map([...recs].map(([id, r]) => [id, `${r.w}-${r.l}`]));
}
