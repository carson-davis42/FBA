import { Link, useParams } from 'react-router-dom';
import { wcTitleRows } from '../../../engine/history/wc';
import type { PlayersFile, Team, WcHostsFile, WorldCupFile } from '../../../engine/shared/types';
import { useDoc, useHistory } from '../../api';
import { Badge } from '../../components/Badge';
import { PageHeader } from '../../components/PageHeader';
import { HistoryLeagueSwitch } from '../d2/HistoryLeagueSwitch';
import { DayStamp, SpanLine, EventDates } from '../HistoryDates';
import { PastBracket } from '../PastBracket';
import { PlayerLink, SkippedWarning } from '../PlayerLink';
import '../history.css';
import { useWcTeams, WcTeam } from './useWc';

/** The group games of a World Cup played in the app, each linked to its box score. */
function GroupStage({ wc, teams, season }: { wc: WorldCupFile; teams: Team[]; season: number }) {
  const name = (id: string) => teams.find(t => t.teamId === id)?.name ?? id;
  return (
    <div className="stack">
      <h2 className="section-title">Group stage</h2>
      <div className="grid-2">
        {Object.entries(wc.groups).sort(([a], [b]) => a.localeCompare(b)).map(([group, ids]) => (
          <div key={group} className="card headed">
            <div className="card-head"><h3>Group {group}</h3></div>
            <ul className="series-games">
              {wc.groupGames.filter(g => ids.includes(g.home)).map(g => (
                <li key={g.gameNo}>
                  <Link to={`/history/fbawc/season/${season}/game/G${g.gameNo}`}>{name(g.away)} {g.awayPts} @ {name(g.home)} {g.homePts}</Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

export function WcSeasonPage() {
  const { season: param = '' } = useParams();
  const { seasons, errors, error } = useHistory('fbawc');
  const players = useDoc<PlayersFile>('players.json');
  const { settled, teams } = useWcTeams();
  const hostsDoc = useDoc<WcHostsFile>('leagues/fbawc/hosts.json');
  // Only World Cups played in the app have this file.
  const played = useDoc<WorldCupFile>(/^\d+$/.test(param) ? `leagues/fbawc/S${param}/worldcup.json` : null);
  const failure = error ?? players.error;
  if (failure) return <p className="error">Couldn't load the history: {failure.message}</p>;
  const hostsSettled = !!hostsDoc.data || hostsDoc.missing || !!hostsDoc.error;
  if (!seasons || !players.data || !settled || !hostsSettled) return <p className="muted">Loading…</p>;
  const n = /^\d+$/.test(param) ? Number(param) : NaN;
  const summary = seasons.find(s => s.season === n);
  const hostEntry = (hostsDoc.data?.hosts ?? []).find(h => h.season === n);
  if (!summary && !hostEntry) return <p className="muted">Not found</p>;
  const hostText = hostEntry ? `${hostEntry.city}, ${hostEntry.country}` : summary?.host ?? null;
  const head = (
    <>
      <PageHeader kicker="World Cup" title={`S${n} World Cup`} />
      <HistoryLeagueSwitch />
      <SkippedWarning errors={errors} />
      {hostText && <p>Host: {hostText}</p>}
    </>
  );
  if (!summary) {
    return <section className="stack">{head}<p className="muted">Not played yet</p></section>;
  }
  const row = wcTitleRows([summary])[0];
  return (
    <section className="stack">
      {head}
      <SpanLine span={summary.span} />
      <EventDates events={summary.events} />
      {row && (
        <ul className="plain-list">
          <li><b>Champion</b> <WcTeam teams={teams} teamId={row.championId} name={row.champion} season={n} /><DayStamp date={summary.champions.find(c => c.title === 'World Cup Champion')?.date} label="Final" /></li>
          <li><b>Runner-up</b> {row.runnerUp ? <WcTeam teams={teams} teamId={row.runnerUpId} name={row.runnerUp} season={n} /> : '—'}</li>
          <li><b>Tournament MVP</b> {row.mvp ? <Badge kind="finals-mvp"><PlayerLink id={row.mvp} players={players.data} /></Badge> : row.mvpName ?? '—'}</li>
        </ul>
      )}
      <div>
        <h2 className="section-title">Bracket</h2>
        {summary.pastBracket
          ? <PastBracket bracket={summary.pastBracket} teams={teams} season={n} gameLink={id => `/history/fbawc/season/${n}/game/${id}`} />
          : <p className="muted">No bracket recorded</p>}
      </div>
      {played.data && <GroupStage wc={played.data} teams={teams} season={n} />}
    </section>
  );
}
