import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { isDivisional, roundName } from '../../engine/playoffs/bracket';
import { nextPlayoffGame, recordPlayoffGame, seriesRecord } from '../../engine/playoffs/moves';
import { leagueStepProblem, lineup } from '../../engine/season/moves';
import { simGame, type SimGame } from '../../engine/season/sim';
import type { PlayoffsFile } from '../../engine/shared/types';
import { commitSeason } from '../season/commitSeason';
import { playoffsNext, type NextLink } from '../season/nextGame';
import { SeriesSnippet } from './SeriesSnippet';
import { FinalView } from '../season/GameViews';
import { LiveGame } from '../season/LiveGame';
import { useSeasonState } from '../season/useSeasonState';
import '../pages/season.css';
import './playoffs.css';

/** Keyed on the game number, so changing the URL starts fresh instead of keeping another game's live sim. */
/** Under each team's name the playoffs show the series score (as of `throughGameNo`) instead of the regular-season record. */
function seriesSub(pf: PlayoffsFile, seriesId: string, throughGameNo: number): (teamId: string) => string | undefined {
  const rec = seriesRecord(pf, seriesId, throughGameNo);
  return id => { const r = rec.get(id); return r ? `${r.w}-${r.l}` : undefined; };
}

export function PlayoffGamePage() {
  const { n = '' } = useParams();
  return <PlayoffGame key={n} />;
}

function PlayoffGame() {
  const { league = '', n = '' } = useParams();
  const lg = league === 'fba' || league === 'fbad2' ? league : null;
  const gameNo = Number(n);
  const { state, versions, error } = useSeasonState(lg);
  const [sim, setSim] = useState<SimGame | null>(null);
  const [message, setMessage] = useState('');
  const [nextLink, setNextLink] = useState<NextLink | null>(null);

  const stepProblem = state && lg ? leagueStepProblem(state.calendar, lg) : null;
  const isNext = !!state && nextPlayoffGame(state.playoffs)?.gameNo === gameNo && !stepProblem;

  useEffect(() => {
    if (!state || sim || !isNext) return;
    const next = nextPlayoffGame(state.playoffs)!;
    const home = lineup(state, next.home);
    const away = lineup(state, next.away);
    if (typeof home === 'string' || typeof away === 'string') {
      setMessage(typeof home === 'string' ? home : (away as string));
      return;
    }
    setSim(simGame(next.gameNo, home, away, Math.random));
  }, [state, sim, isNext]);

  if (!lg) return <p className="error">Playoff games are only for the FBA and D2.</p>;
  if (error) return <p className="error">Couldn't load the season: {error.message}</p>;
  if (!state) return <p className="muted">Loading…</p>;
  const stored = state.playoffs?.games[gameNo - 1];
  if (stored && !sim) {
    const storedSeries = state.playoffs!.series.find(s => s.id === stored.seriesId);
    return (
      <div className="stack">
        {storedSeries && (
          <p className="page-kicker">Playoff game {gameNo} · {roundName(lg, storedSeries, isDivisional(state.playoffs!.seeds))}, game {stored.gameInSeries}</p>
        )}
        <FinalView state={state} r={stored} sub={seriesSub(state.playoffs!, stored.seriesId, stored.gameNo)} />
        <SeriesSnippet lg={lg} pf={state.playoffs!} teams={state.teams.teams} season={state.season} seriesId={stored.seriesId} />
        <p><Link className="btn" to={`/league/${lg}/playoffs`}>Back to the playoffs ▸</Link></p>
      </div>
    );
  }
  if (!sim) {
    return (
      <section className="stack">
        <p className="muted">{message || stepProblem || "This isn't the next playoff game."}</p>
        <p><Link className="btn" to={`/league/${lg}/playoffs`}>Back to the playoffs ▸</Link></p>
      </section>
    );
  }

  const pf = state.playoffs!;
  const game = pf.games[sim.gameNo - 1];
  const next = nextPlayoffGame(pf);
  const seriesId = game?.seriesId ?? next?.seriesId;
  const series = pf.series.find(s => s.id === seriesId);
  const gameInSeries = game?.gameInSeries ?? next?.gameInSeries;
  const save = async () => {
    const r = recordPlayoffGame(state, sim);
    if (!r.ok) throw new Error(r.problems.join('; '));
    await commitSeason(r, versions);
    setNextLink(playoffsNext(r.state, lg));
  };
  return (
    <div className="stack">
      {series && <p className="page-kicker">Playoff game {sim.gameNo} · {roundName(lg, series, isDivisional(pf.seeds))}, game {gameInSeries}</p>}
      <LiveGame state={state} sim={sim} save={save} sub={seriesId ? seriesSub(pf, seriesId, game ? sim.gameNo : sim.gameNo - 1) : undefined} next={nextLink} aside={seriesId ? <SeriesSnippet lg={lg} pf={pf} teams={state.teams.teams} season={state.season} seriesId={seriesId} /> : undefined} back={{ to: `/league/${lg}/playoffs`, label: 'back to the playoffs ▸' }} />
    </div>
  );
}
