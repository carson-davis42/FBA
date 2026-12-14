import { Link, useParams, useSearchParams } from 'react-router-dom';
import { isDivisional, roundName, seedLabels } from '../../engine/playoffs/bracket';
import { teamTotals, type SeriesLine } from '../../engine/history/played';
import { playerName, type SeasonState } from '../../engine/season/state';
import type { PlayersFile, PlayoffsFile, TeamsFile } from '../../engine/shared/types';
import { docFailure, docSettled, useDoc } from '../api';
import { PageHeader } from '../components/PageHeader';
import { PlayerName } from '../components/PlayerName';
import { SortTh } from '../components/SortTh';
import { useSort } from '../components/useSort';
import { bugSide, FinalView, ScoreBug, teamLabel } from '../season/GameViews';
import { playedView } from './playedView';
import './history.css';

const perGame = (l: SeriesLine) => l.pts / l.gp;
const perShot = (l: SeriesLine) => (l.att ? l.pts / l.att : null);
const value = (l: SeriesLine, key: string): number | null =>
  key === 'ppg' ? perGame(l) : key === 'perShot' ? perShot(l) : (l[key as keyof SeriesLine] as number | null);

function StatsTable({ state, teamId, lines }: { state: SeasonState; teamId: string; lines: SeriesLine[] }) {
  const { rows, sortProps } = useSort(lines, value);
  // Games saved before the app kept shooting and defence carry points only.
  const full = lines.some(l => l.att !== null);
  const th = (label: string, key: string) => <SortTh label={label} className="n" {...sortProps(key)} />;
  return (
    <div className="table-wrap">
      <table className="stat-table box-score" aria-label={`${teamId} series stats`}>
        <thead>
          <tr>
            <th>{teamLabel(state, teamId)}</th>{th('GP', 'gp')}{th('PTS', 'pts')}{th('PPG', 'ppg')}
            {full && <>{th('Shots', 'att')}{th('Pts/shot', 'perShot')}{th('Defended', 'def')}{th('Stops', 'stops')}{th('Allowed', 'allowed')}</>}
          </tr>
        </thead>
        <tbody>
          {rows.map(l => (
            <tr key={l.playerId}>
              <td><PlayerName id={l.playerId} name={playerName(state, l.playerId)} /></td>
              <td className="n">{l.gp}</td><td className="n">{l.pts}</td><td className="n">{perGame(l).toFixed(1)}</td>
              {full && (
                <>
                  <td className="n">{l.att ?? '—'}</td><td className="n">{perShot(l)?.toFixed(2) ?? '—'}</td>
                  <td className="n">{l.def ?? '—'}</td><td className="n">{l.stops ?? '—'}</td><td className="n">{l.allowed ?? '—'}</td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** A playoff series of a season played in the app: each player's series totals, and every game's box score. */
export function PlayedSeriesPage() {
  const { league = '', season = '', seriesId = '' } = useParams();
  const [params] = useSearchParams();
  const n = Number(season);
  const lg = league === 'fba' || league === 'fbad2' ? league : null;
  const ok = !!lg && Number.isInteger(n) && n > 0;
  const playoffs = useDoc<PlayoffsFile>(ok ? `leagues/${lg}/S${n}/playoffs.json` : null);
  const teams = useDoc<TeamsFile>(ok ? `leagues/${lg}/teams.json` : null);
  const players = useDoc<PlayersFile>(ok ? 'players.json' : null);

  if (!ok) return <p className="error">Unknown series.</p>;
  const docs = [playoffs, teams, players];
  const failure = docs.map(docFailure).find(Boolean);
  if (failure) return <p className="error">Couldn't load the series: {failure.message}</p>;
  if (!docs.every(docSettled)) return <p className="muted">Loading…</p>;

  const back = `/history/${lg}/season/${n}`;
  const pf = playoffs.data;
  const s = pf?.series.find(x => x.id === seriesId);
  if (!pf || !s || !s.home || !s.away || !teams.data || !players.data) {
    return <section className="stack"><p className="error">No games recorded for this series.</p><p><Link to={back}>← Back to S{n}</Link></p></section>;
  }
  const state = playedView(lg, n, teams.data, players.data);
  const games = pf.games.filter(g => g.seriesId === s.id);
  const game = games.find(g => String(g.gameInSeries) === params.get('game'));
  const here = `${back}/series/${s.id}`;
  const labels = seedLabels(pf.seeds);
  const abbr = (id: string) => teams.data!.teams.find(t => t.teamId === id)?.abbr ?? id;
  const ot = (x: number | undefined) => (x ? (x > 1 ? ` (${x}OT)` : ' (OT)') : '');
  return (
    <section className="stack">
      <PageHeader kicker={`S${n} · ${roundName(lg, s, isDivisional(pf.seeds))}`} title={`${abbr(s.away)} vs ${abbr(s.home)}`} actions={<Link to={back}>← Back to S{n}</Link>} />
      <div className="chips" role="group" aria-label="Series games">
        <Link className="chip" aria-current={game ? undefined : 'page'} to={here} replace>Series stats</Link>
        {games.map(g => <Link key={g.gameNo} className="chip" aria-current={game === g ? 'page' : undefined} to={`${here}?game=${g.gameInSeries}`} replace>Game {g.gameInSeries}</Link>)}
      </div>
      {game ? (
        <FinalView state={state} r={game} />
      ) : (
        <>
          <ScoreBug
            away={bugSide(state, s.away, s.awayWins, { sub: labels.get(s.away) })}
            home={bugSide(state, s.home, s.homeWins, { sub: labels.get(s.home) })}
            middle="Series"
          />
          <StatsTable state={state} teamId={s.away} lines={teamTotals(games, s.away)} />
          <StatsTable state={state} teamId={s.home} lines={teamTotals(games, s.home)} />
          <div className="card headed">
            <div className="card-head"><h3>Games</h3></div>
            <ul className="series-games">
              {games.map(g => (
                <li key={g.gameNo}>
                  <Link to={`${here}?game=${g.gameInSeries}`} replace>Game {g.gameInSeries}: {abbr(g.away)} {g.awayPts} @ {abbr(g.home)} {g.homePts}{ot(g.ot)}</Link>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </section>
  );
}
