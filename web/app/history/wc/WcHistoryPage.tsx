import { Link } from 'react-router-dom';
import { titlesByCountry, wcTitleRows } from '../../../engine/history/wc';
import type { PlayersFile, WcHostsFile } from '../../../engine/shared/types';
import { useDoc, useHistory } from '../../api';
import { PageHeader } from '../../components/PageHeader';
import { teamTheme } from '../../components/teamColors';
import { formatScore } from '../../../engine/history/format';
import { ChampionBanner } from '../ChampionBanner';
import { findTeam } from '../useTeams';
import { HistoryLeagueSwitch } from '../d2/HistoryLeagueSwitch';
import { PlayerLink, SkippedWarning } from '../PlayerLink';
import '../history.css';
import { useWcTeams, WcTeam } from './useWc';

export function WcHistoryPage() {
  const { seasons, errors, error } = useHistory('fbawc');
  const players = useDoc<PlayersFile>('players.json');
  const { settled, teams } = useWcTeams();
  const hostsDoc = useDoc<WcHostsFile>('leagues/fbawc/hosts.json');
  const failure = error ?? players.error;
  if (failure) return <p className="error">Couldn't load the history: {failure.message}</p>;
  const hostsSettled = !!hostsDoc.data || hostsDoc.missing || !!hostsDoc.error;
  if (!seasons || !players.data || !settled || !hostsSettled) return <p className="muted">Loading…</p>;
  const hosts = hostsDoc.data?.hosts ?? [];
  const rows = wcTitleRows(seasons);
  const played = new Set(rows.map(r => r.season));
  const upcoming = hosts.filter(h => !played.has(h.season)).sort((a, b) => a.season - b.season);
  const hostText = (season: number, fallback: string | null) => {
    const h = hosts.find(x => x.season === season);
    return h ? `${h.city}, ${h.country}` : fallback ?? '—';
  };
  const titles = titlesByCountry(rows);
  return (
    <section className="stack">
      <PageHeader kicker="World Cup" title="World Cup History" />
      <HistoryLeagueSwitch />
      <SkippedWarning errors={errors} />
      <ol className="champs">
        {rows.map(r => {
          const champ = findTeam(teams, r.championId, r.champion);
          return (
            <ChampionBanner key={r.season} season={`S${r.season}`} to={`/history/fbawc/season/${r.season}`}
              theme={champ ? teamTheme(champ, 'fbawc', r.season) : undefined}
              label={`Champions · ${hostText(r.season, r.host)}`}
              scoreLabel="Final"
              champion={<WcTeam teams={teams} teamId={r.championId} name={r.champion} season={r.season} size={60} />}
              score={r.score ? formatScore(r.score) : null}
              runnerUp={r.runnerUp ? <WcTeam teams={teams} teamId={r.runnerUpId} name={r.runnerUp} season={r.season} size={40} /> : null}
              mvpLabel="Tournament MVP" mvp={r.mvp ? <PlayerLink id={r.mvp} players={players.data!} /> : r.mvpName} />
          );
        })}
      </ol>
      {upcoming.length > 0 && (
        <div>
          <h2>Upcoming</h2>
          <ul className="chips">
            {upcoming.map(h => <li key={h.season} className="chip">S{h.season} · {h.city}, {h.country}</li>)}
          </ul>
        </div>
      )}
      <div>
        <h2>Titles</h2>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Country</th><th>Titles</th><th>Seasons</th></tr></thead>
            <tbody>
              {titles.map(t => (
                <tr key={t.country}>
                  <td><WcTeam teams={teams} teamId={t.teamId} name={t.country} season={t.seasons[t.seasons.length - 1]} /></td>
                  <td>{t.titles}</td>
                  <td>{t.seasons.map(n => `S${n}`).join(', ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
