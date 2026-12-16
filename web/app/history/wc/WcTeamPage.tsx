import { Link, useParams } from 'react-router-dom';
import { wcAppearances, wcTitleRows } from '../../../engine/history/wc';
import { useHistory } from '../../api';
import { Hero } from '../../components/Hero';
import { TeamMark } from '../../components/TeamMark';
import { teamTheme } from '../../components/teamColors';
import { HistoryLeagueSwitch } from '../d2/HistoryLeagueSwitch';
import { HonorCard, HonorGrid, HonorRow, HonorRows, SeasonChips, TitleBanner, TrophyShelf } from '../Honors';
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
      />
      <HistoryLeagueSwitch />
      <SkippedWarning errors={errors} />
      {rows.length === 0 && <p className="muted">No World Cups on record.</p>}
      <TrophyShelf
        title="Titles" theme={teamTheme(team, 'fbawc')} mark={<TeamMark team={team} season={latest} size={220} silent />}
        count={titles.length} empty="No World Cup won yet"
      >
        {titles.map(t => {
          const f = bySeason.get(t.season);
          return (
            <TitleBanner
              key={t.season} season={`S${t.season}`} to={`/history/fbawc/season/${t.season}`} label="World Cup"
              note={[t.host ? `in ${t.host}` : null, f?.runnerUp ? `over ${f.runnerUp}` : null].filter(Boolean).join(', ') || undefined}
            />
          );
        })}
      </TrophyShelf>
      <HonorGrid>
        <HonorCard title="Finals lost" icon="medal" tone="silver" count={runnerUps.length}>
          <HonorRows>
            {runnerUps.map(t => {
              const f = bySeason.get(t.season);
              return <HonorRow key={t.season} k={seasonLink(t.season)}>{t.host ? `in ${t.host}` : ''}{f?.champion ? `${t.host ? ', ' : ''}lost to ${f.champion}` : ''}</HonorRow>;
            })}
          </HonorRows>
        </HonorCard>
        <HonorCard title="Semi-finals" icon="ball" tone="bronze" count={semis.length}>
          <SeasonChips list={semis.map(t => ({ season: t.season, text: `S${t.season}` }))} href={n => `/history/fbawc/season/${n}`} label="Semi-finals" />
        </HonorCard>
        <HonorCard title="Hosted" icon="flag" count={hosted.length}>
          <SeasonChips list={hosted.map(t => ({ season: t.season, text: `S${t.season}` }))} href={n => `/history/fbawc/season/${n}`} label="Hosted" />
        </HonorCard>
        <HonorCard title="World Cups" icon="net" count={rows.length} empty="No World Cups on record." wide>
          <div className="table-wrap tall">
            <table className="stat-table" aria-label="World Cups">
              <thead><tr><th>Season</th><th>Host</th><th>Result</th></tr></thead>
              <tbody>
                {rows.map(r => (
                  <tr key={r.season}>
                    <td>{seasonLink(r.season)}</td>
                    <td>{r.host ?? '—'}</td>
                    <td><span className={`round-tag${r.result === 'Champion' ? ' r-champion' : r.result === 'Runner-up' ? ' r-titleGame' : r.result === 'Semi-final' ? ' r-final4' : ''}`}>{r.result ?? 'Played'}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </HonorCard>
      </HonorGrid>
      <p><Link className="btn" to="/history/fbawc">Back to World Cup history</Link></p>
    </section>
  );
}
