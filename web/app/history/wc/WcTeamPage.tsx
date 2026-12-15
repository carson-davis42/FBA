import { Link, useParams } from 'react-router-dom';
import { wcAppearances, wcTitleRows } from '../../../engine/history/wc';
import { useHistory } from '../../api';
import { Hero } from '../../components/Hero';
import { TeamMark } from '../../components/TeamMark';
import { teamTheme } from '../../components/teamColors';
import { HistoryLeagueSwitch } from '../d2/HistoryLeagueSwitch';
import { SkippedWarning } from '../PlayerLink';
import '../history.css';
import { useWcTeams } from './useWc';

/** A national team's World Cup history, laid out like the other leagues' franchise pages: a banner in its colours, its honours, then every World Cup it played. */
export function WcTeamPage() {
  const { teamId = '' } = useParams();
  const { seasons, errors, error } = useHistory('fbawc');
  const { settled, teams } = useWcTeams();
  if (error) return <p className="error">Couldn't load the history: {error.message}</p>;
  if (!seasons || !settled) return <p className="muted">Loading…</p>;
  const team = teams.find(t => t.teamId === teamId);
  if (!team) return <section className="stack"><p className="muted">Not found</p><p><Link to="/history/fbawc">Back to World Cup history</Link></p></section>;
  const rows = wcAppearances(team, seasons);
  const finals = wcTitleRows(seasons);
  const bySeason = new Map(finals.map(f => [f.season, f]));
  const titles = rows.filter(r => r.result === 'Champion');
  const runnerUps = rows.filter(r => r.result === 'Runner-up');
  const semis = rows.filter(r => r.result === 'Semi-final');
  const hosted = rows.filter(r => r.host === team.name);
  const latest = rows[0]?.season ?? 1;
  const seasonLink = (n: number) => <Link to={`/history/fbawc/season/${n}`}>S{n}</Link>;
  return (
    <section className="stack">
      <Hero
        kicker="National team"
        title={team.name}
        theme={teamTheme(team, 'fbawc')}
        logo={<TeamMark team={team} season={latest} size={72} />}
        stats={[
          { label: 'World Cups', value: rows.length },
          { label: 'Titles', value: titles.length },
          { label: 'Finals', value: titles.length + runnerUps.length },
          { label: 'Semi-finals', value: titles.length + runnerUps.length + semis.length },
        ]}
      >
        {hosted.length > 0 && <p className="hero-place">Hosted: {hosted.map(h => `S${h.season}`).join(', ')}</p>}
      </Hero>
      <HistoryLeagueSwitch />
      <SkippedWarning errors={errors} />
      {rows.length === 0 && <p className="muted">No World Cups on record.</p>}
      {titles.length > 0 && (
        <div>
          <h2 className="section-title">Titles</h2>
          <ul className="plain-list">
            {titles.map(t => {
              const f = bySeason.get(t.season);
              return <li key={t.season}>{seasonLink(t.season)}{t.host ? ` in ${t.host}` : ''}{f?.runnerUp ? `, over ${f.runnerUp}` : ''}{f?.mvpName ? ` · Finals MVP ${f.mvpName}` : ''}</li>;
            })}
          </ul>
        </div>
      )}
      {runnerUps.length > 0 && (
        <div>
          <h2 className="section-title">Finals lost</h2>
          <ul className="plain-list">
            {runnerUps.map(t => {
              const f = bySeason.get(t.season);
              return <li key={t.season}>{seasonLink(t.season)}{t.host ? ` in ${t.host}` : ''}{f?.champion ? `, lost to ${f.champion}` : ''}</li>;
            })}
          </ul>
        </div>
      )}
      {rows.length > 0 && (
        <div>
          <h2 className="section-title">World Cups</h2>
          <div className="table-wrap">
            <table className="stat-table" aria-label="World Cups">
              <thead><tr><th>Season</th><th>Host</th><th>Result</th></tr></thead>
              <tbody>
                {rows.map(r => (
                  <tr key={r.season}>
                    <td>{seasonLink(r.season)}</td>
                    <td>{r.host ?? '—'}</td>
                    <td>{r.result ?? 'Played'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <p><Link to="/history/fbawc">Back to World Cup history</Link></p>
    </section>
  );
}
