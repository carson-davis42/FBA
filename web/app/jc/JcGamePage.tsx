import { useEffect, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { roundName } from '../../engine/jc/bracket';
import { isNeutralDay, lineupOf } from '../../engine/jc/play';
import { nextPostGame, postseasonStage, recordPostGame, tournamentProblem } from '../../engine/jc/postseason';
import { pollRanks } from '../../engine/jc/rankings';
import { nextConfGame, openJcGame, recordConfGame, recordJcGame } from '../../engine/jc/watch';
import { TOTAL_GAMES, jcWrites, type JcResult, type JcState } from '../../engine/jc/state';
import type { SeasonLeague } from '../../engine/season/schedule';
import { JC_HOME_PROFILE, JC_PROFILE, simGame, type SimGame } from '../../engine/season/sim';
import type { SeasonState } from '../../engine/season/state';
import type { Bracket, BracketGame, GameResult } from '../../engine/shared/types';
import { PageHeader } from '../components/PageHeader';
import { commitDocs } from '../roster/commit';
import { jcNext, type NextLink } from '../season/nextGame';
import { BracketSnippet, TournamentSnippet, bracketTitle, teamInfo } from './BracketSnippet';
import { ConfChampions } from './ConfChampions';
import { GameConfStandings } from './GameConfStandings';
import { tournamentRounds } from './TournamentCard';
import { FinalView } from '../season/GameViews';
import { LiveGame } from '../season/LiveGame';
import { watchSpot } from '../../engine/jc/watchList';
import { overallRecords } from './overall';
import { usePostseasonDocs } from './usePostseasonDocs';
import '../pages/season.css';

/** The slice of a college season the shared game views read (names, teams, colours). */
export function viewState(s: JcState, seeds: Map<string, number> | null = null): SeasonState {
  // In the NIT and March Madness the number before a team is its seed, not its poll rank.
  return {
    league: 'fbajc' as unknown as SeasonLeague, season: s.season, teams: s.teams, rosters: s.rosters, players: s.players, results: s.results,
    pollRanks: seeds ?? pollRanks(s.rankings?.snapshots), ...(seeds ? { rankKind: 'seed' } : {}),
  } as unknown as SeasonState;
}

/** The seed each team of an NIT or March Madness bracket was given (a play-in team shares its spot's seed). */
export function bracketSeeds(b: Bracket): Map<string, number> {
  const out = new Map<string, number>();
  for (const g of b.games) {
    if (g.home && g.homeSeed !== null) out.set(g.home, g.homeSeed);
    if (g.away && g.awaySeed !== null) out.set(g.away, g.awaySeed);
  }
  return out;
}

export interface GameInfo { result: GameResult; bracket: Bracket | null; game: BracketGame | null }

/** The region tab a game is shown on: its region, or -1 (the Final / Final Four tab) from round 5 on. */
export const backRegion = (g: { round: number; region: number }): number => (g.round >= 5 ? -1 : g.region);

/** A played game by number: regular season, conference tournament, NIT or March Madness. */
export function findGame(state: JcState, gameNo: number): GameInfo | null {
  const regular = state.results?.games.find(g => g.gameNo === gameNo);
  if (regular) return { result: regular, bracket: null, game: null };
  const ps = state.postseason;
  for (const b of [...(ps?.conf ?? []), ps?.nit ?? null, ps?.mm ?? null]) {
    const game = b?.games.find(g => g.result?.gameNo === gameNo);
    if (b && game) return { result: game.result!, bracket: b, game };
  }
  return null;
}

export interface LiveGameInfo { next: { gameNo: number; home: string; away: string }; record: (sim: SimGame) => JcResult }

/** What can be watched live right now under this game number: an open game of the regular season's day, or the next game of the postseason stage. */
export function liveGame(state: JcState, gameNo: number): LiveGameInfo | null {
  const stage = postseasonStage(state);
  if (stage === 'regular') {
    // Any unplayed game of the open day can be watched, so a tournament can be followed on its own.
    const next = openJcGame(state, gameNo);
    return typeof next !== 'string' ? { next, record: sim => recordJcGame(state, sim, Math.random) } : null;
  }
  if (stage === 'conf') {
    const next = nextConfGame(state);
    return typeof next !== 'string' && next.gameNo === gameNo ? { next, record: sim => recordConfGame(state, sim, Math.random) } : null;
  }
  const which = stage === 'nit' ? 'nit' : stage === 'mm' ? 'mm' : null;
  if (!which || tournamentProblem(state, which) || state.postseason?.nextGameNo !== gameNo) return null;
  const next = nextPostGame(state, which);
  return next ? { next: { gameNo, home: next.home!, away: next.away! }, record: sim => recordPostGame(state, which, sim) } : null;
}

export function JcGamePage() {
  const { gameNo = '' } = useParams();
  return <JcGame key={gameNo} />;
}

function JcGame() {
  const { gameNo = '' } = useParams();
  const n = Number(gameNo);
  const { season, docs } = usePostseasonDocs();
  const [sim, setSim] = useState<SimGame | null>(null);
  const [message, setMessage] = useState('');
  const [nextLink, setNextLink] = useState<NextLink | null>(null);
  const state = docs.state;
  const live = state ? liveGame(state, n) : null;

  useEffect(() => {
    if (!state || sim || !live) return;
    const next = live.next;
    const home = lineupOf(state.rosters.teams[next.home!], next.home!);
    const away = lineupOf(state.rosters.teams[next.away!], next.away!);
    if (typeof home === 'string' || typeof away === 'string') {
      setMessage(typeof home === 'string' ? home : (away as string));
      return;
    }
    // Only regular-season conference and challenge days have a home side; tournaments and the postseason are neutral.
    const kind = n >= 1 && n <= TOTAL_GAMES ? state.schedule?.days.find(d => d.games.some(g => g.gameNo === n))?.kind : undefined;
    setSim(simGame(n, home, away, Math.random, isNeutralDay(kind) ? JC_PROFILE : JC_HOME_PROFILE));
  }, [state, sim, !!live, n]);

  if (season === null || docs.error) return <p className={docs.error ? 'error' : 'muted'}>{docs.error || 'Loading…'}</p>;
  if (docs.missing) return <p className="muted">{docs.missing}</p>;
  if (!state) return <p className="muted">Loading…</p>;
  const regular = n >= 1 && n <= TOTAL_GAMES;
  const found = findGame(state, n);
  // A conference tournament game goes back to its own conference, so the picker stays where the game was watched.
  const nextConf = !regular && !found && postseasonStage(state) === 'conf' ? nextConfGame(state) : null;
  const confId = found?.bracket?.kind === 'conf' ? found.bracket.id : nextConf && typeof nextConf !== 'string' && nextConf.gameNo === n ? nextConf.bracketId : null;
  // An NIT or March Madness game goes back to its tournament tab, on the region (or the final rounds) it was in.
  const stage = postseasonStage(state);
  const upcoming = !regular && !found && (stage === 'nit' || stage === 'mm') && state.postseason?.nextGameNo === n ? nextPostGame(state, stage) : null;
  const post = found?.bracket && found.game && found.bracket.kind !== 'conf'
    ? { kind: found.bracket.kind, region: backRegion(found.game) }
    : upcoming ? { kind: stage as 'nit' | 'mm', region: backRegion(upcoming) } : null;
  const seedBracket = found?.bracket && found.bracket.kind !== 'conf' ? found.bracket : upcoming ? state.postseason![stage as 'nit' | 'mm'] : null;
  const view = viewState(state, seedBracket ? bracketSeeds(seedBracket) : null);
  // How far through the day's watch list this game is, for a game that is on it.
  const spot = watchSpot(state, n);
  const note = spot ? `Watch list ${spot.at} of ${spot.of}` : undefined;
  // The bracket around this game: a conference tournament, the NIT or March Madness, or the preseason tournament it belongs to.
  const { snippet, event, confFinal } = ((): { snippet: ReactNode; event?: string; confFinal?: { conf: string; home: string | null; away: string | null } } => {
    const confBracket = nextConf && typeof nextConf !== 'string' && nextConf.gameNo === n ? state.postseason!.conf.find(x => x.id === nextConf.bracketId) : undefined;
    const target = found?.bracket && found.game ? { b: found.bracket, id: found.game.id }
      : confBracket && nextConf && typeof nextConf !== 'string' ? { b: confBracket, id: nextConf.gameId }
      : upcoming && seedBracket ? { b: seedBracket, id: upcoming.id } : null;
    if (target) {
      // The last game of a conference tournament: the one the champions shelf belongs to.
      const g = target.b.games.find(x => x.id === target.id);
      const last = target.b.kind === 'conf' && g && !g.next ? { conf: target.b.id, home: g.home, away: g.away } : undefined;
      return { event: bracketTitle(target.b), confFinal: last, snippet: <BracketSnippet bracket={target.b} gameId={target.id} teams={state.teams.teams} season={state.season} info={teamInfo(state)} /> };
    }
    const sg = regular ? state.schedule?.days.flatMap(d => d.games).find(g => g.gameNo === n) : undefined;
    const field = sg?.tournament ? state.schedule?.tournaments.find(f => f.id === sg.tournament) : undefined;
    return field ? { event: field.name, snippet: <TournamentSnippet state={state} fieldId={field.id} gameNo={n} rounds={tournamentRounds(field, state)} /> } : { snippet: null };
  })();
  // In the regular season's last four days the conference table is beside the game, as the World Cup shows the group table.
  const standings = regular ? <GameConfStandings state={state} gameNo={n} /> : null;
  // A conference tournament final stands on its champions instead of its bracket, which has nothing left to fill in until the buzzer.
  const champs = confFinal
    ? <ConfChampions conf={confFinal.conf} season={state.season} teams={state.teams.teams}
        champion={found ? (found.result.homePts > found.result.awayPts ? found.result.home : found.result.away) : null}
        finalists={confFinal.home && confFinal.away ? [confFinal.home, confFinal.away] : null} />
    : null;
  const postUrl = post ? `/league/fbajc/postseason?tab=${post.kind}&region=${post.region}` : '/league/fbajc/postseason';
  const back = regular
    ? { to: '/league/fbajc/scores', label: 'back to scores ▸' }
    : { to: confId ? `/league/fbajc/postseason?tab=conference&conf=${encodeURIComponent(confId)}` : postUrl, label: 'back to the postseason ▸' };

  if (found && !sim) {
    const { bracket, game } = found;
    return (
      <div className="stack">
        {bracket && game && <p className="page-kicker">{bracket.kind === 'conf' ? `${bracket.id} tournament` : bracket.name} · {roundName(bracket.kind, game.round)}</p>}
        <FinalView state={view} r={found.result} event={bracket ? undefined : event} note={note} />
        {standings}
        {champs}
        {snippet}
        <p><Link className="btn" to={back.to}>{back.label.replace('back', 'Back')}</Link></p>
      </div>
    );
  }
  if (!sim) {
    return (
      <section className="stack">
        <PageHeader kicker="FBAJC" title={`Game ${gameNo}`} />
        <p className="muted">{message || (n > 0 ? "This game hasn't been played, and it isn't up next." : 'There is no such game.')}</p>
        <p><Link className="btn" to={back.to}>{back.label.replace('back', 'Back')}</Link></p>
      </section>
    );
  }
  const save = async () => {
    const r = live ? live.record(sim) : null;
    if (!r) throw new Error("This isn't the next game any more");
    if (!r.ok) throw new Error(r.problems.join('; '));
    await commitDocs(r.label, jcWrites(r), docs.versions);
    setNextLink(jcNext(r.state));
  };
  // The record under each team is its overall one, so a postseason run shows in it.
  const recs = overallRecords(state);
  return <LiveGame state={view} sim={sim} save={save} back={back} next={nextLink} sub={id => recs.get(id)} aside={standings || champs || snippet ? <>{standings}{champs ?? snippet}</> : null} event={event} note={note} />;
}
