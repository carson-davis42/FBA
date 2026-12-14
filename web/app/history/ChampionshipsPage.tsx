import { Link } from 'react-router-dom';
import { championshipRows } from '../../engine/history/views';
import { resolveHistoryTeam } from '../../engine/shared/franchises';
import type { PlayersFile } from '../../engine/shared/types';
import { useDoc, useHistory } from '../api';
import { PageHeader } from '../components/PageHeader';
import { teamTheme, teamVars } from '../components/teamColors';
import { PlayerLink, SkippedWarning } from './PlayerLink';
import { TeamFull, useFbaTeams } from './useTeams';
import './history.css';

export function ChampionshipsPage() {
  const { seasons, errors, error } = useHistory('fba');
  const players = useDoc<PlayersFile>('players.json');
  const { settled, teams, franchises } = useFbaTeams();
  const failure = error ?? players.error;
  if (failure) return <p className="error">Couldn't load the history: {failure.message}</p>;
  if (!seasons || !players.data || !settled) return <p className="muted">Loading…</p>;
  const rows = championshipRows(seasons);
  const champion = (season: number) => seasons.find(s => s.season === season)?.champions.find(c => c.title === 'FBA Champion');
  return (
    <section className="stack">
      <PageHeader kicker="FBA history" title="FBA Championships" />
      <SkippedWarning errors={errors} />
      <ol className="champs">
        {rows.map(r => {
          const c = champion(r.season);
          const hit = resolveHistoryTeam(teams, franchises, r.champion, r.season, c?.teamId);
          const [wins, losses] = r.score.split('–');
          return (
            <li key={r.season} className="champ-row" style={hit ? teamVars(teamTheme(hit.team, 'fba', r.season)) : undefined}>
              <Link className="champ-season" to={`/history/fba/season/${r.season}`}>S{r.season}</Link>
              <div className="champ-winner">
                <span className="champ-label">Champions</span>
                <span className="champ-team"><TeamFull teams={teams} franchises={franchises} teamId={c?.teamId} name={r.champion} season={r.season} size={60} /></span>
              </div>
              <div className="champ-series">
                <span className="champ-label">Series</span>
                <span className="champ-score">{losses === undefined ? r.score : <><b>{wins}</b>–<span>{losses}</span></>}</span>
              </div>
              <div className="champ-opponent">
                <span className="champ-label">Defeated</span>
                <span className="champ-team">{r.runnerUp ? <TeamFull teams={teams} franchises={franchises} teamId={c?.runnerUpId} name={r.runnerUp} season={r.season} size={40} /> : '—'}</span>
              </div>
              <div className="champ-mvp">
                <span className="champ-label">Finals MVP</span>
                <span className="champ-mvp-name">{r.finalsMvp ? <PlayerLink id={r.finalsMvp} players={players.data!} /> : '—'}</span>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
