import { postseasonStage, nextPostGame } from '../../engine/jc/postseason';
import { nextJcGame, nextConfGame } from '../../engine/jc/watch';
import { nextWatched, watchList } from '../../engine/jc/watchList';
import type { JcState } from '../../engine/jc/state';
import { nextPlayoffGame } from '../../engine/playoffs/moves';
import { leagueStepProblem } from '../../engine/season/moves';
import { blockingPause, gamesPlayed, PAUSE_LABEL, seasonOver, type SeasonState } from '../../engine/season/state';

/** Where the button after a saved game goes: the next game to be played, or, when something has to be done first, the page where it is done. */
export interface NextLink { to: string; label: string; note?: string }

const game = (to: string): NextLink => ({ to, label: 'Next game ▸' });

/** After a regular-season game of the FBA or D2: the next game, unless a pause (ratings, trade deadline, All-Star) or the end of the season comes first. */
export function seasonNext(state: SeasonState, lg: 'fba' | 'fbad2'): NextLink {
  const pause = blockingPause(state);
  if (pause) return { to: `/league/${lg}/scores`, label: 'Back to the league ▸', note: `Pause after game ${pause.afterGame}: ${PAUSE_LABEL[pause.kind]}. It has to be done before the next game.` };
  if (seasonOver(state)) return { to: `/league/${lg}/playoffs`, label: 'To the playoffs ▸', note: 'That was the last game of the regular season.' };
  const problem = leagueStepProblem(state.calendar, lg);
  if (problem) return { to: `/league/${lg}/scores`, label: 'Back to the league ▸', note: problem };
  return game(`/league/${lg}/game/${gamesPlayed(state) + 1}`);
}

/** After a playoff game: the next game of the queue, or the playoffs page once the playoffs are over. */
export function playoffsNext(state: SeasonState, lg: 'fba' | 'fbad2'): NextLink {
  const problem = leagueStepProblem(state.calendar, lg);
  const next = nextPlayoffGame(state.playoffs);
  if (next && !problem) return game(`/league/${lg}/playoffs/game/${next.gameNo}`);
  return { to: `/league/${lg}/playoffs`, label: 'Back to the playoffs ▸', note: problem ?? 'The playoffs are over. The finishing steps are on the playoffs page.' };
}

/** After an FBAJC game: the next game of the regular season, a conference tournament, the NIT or March Madness, or the page of the step that comes next. */
export function jcNext(state: JcState): NextLink {
  const stage = postseasonStage(state);
  const post = (note: string): NextLink => ({ to: '/league/fbajc/postseason', label: 'Back to the postseason ▸', note });
  if (stage === 'regular') {
    const n = nextJcGame(state);
    if (typeof n === 'string') return { to: '/league/fbajc/scores', label: 'Back to scores ▸', note: n };
    const watched = nextWatched(state);
    if (watched !== null) return game(`/league/fbajc/game/${watched}`);
    // A day whose watch list is all played goes back to the scores, where the rest of it can be simmed; a day with no list at all
    // (no poll yet) just goes on to its next game.
    return watchList(state, n.day).length
      ? { to: '/league/fbajc/scores', label: 'Back to scores ▸', note: `That was the last watch-list game of day ${n.day}.` }
      : game(`/league/fbajc/game/${n.gameNo}`);
  }
  if (stage === 'conf') {
    const n = nextConfGame(state);
    return typeof n === 'string' ? post(n) : game(`/league/fbajc/game/${n.gameNo}`);
  }
  if (stage === 'nit' || stage === 'mm') {
    const no = state.postseason?.nextGameNo;
    return nextPostGame(state, stage) && no ? game(`/league/fbajc/game/${no}`) : post('The next step is on the postseason page.');
  }
  return post('That stage is finished. The next step is on the postseason page.');
}
