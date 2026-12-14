import { championshipRows } from '../../engine/history/views';
import { resolveHistoryTeam } from '../../engine/shared/franchises';
import type { PlayersFile } from '../../engine/shared/types';
import { useDoc, useHistory } from '../api';
import { PageHeader } from '../components/PageHeader';
import { teamTheme } from '../components/teamColors';
import { ChampionBanner } from './ChampionBanner';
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
          return (
            <ChampionBanner key={r.season} season={`S${r.season}`} to={`/history/fba/season/${r.season}`}
              theme={hit ? teamTheme(hit.team, 'fba', r.season) : undefined} score={r.score}
              champion={<TeamFull teams={teams} franchises={franchises} teamId={c?.teamId} name={r.champion} season={r.season} size={60} link />}
              runnerUp={r.runnerUp ? <TeamFull teams={teams} franchises={franchises} teamId={c?.runnerUpId} name={r.runnerUp} season={r.season} size={40} link /> : null}
              mvpLabel="Finals MVP" mvp={r.finalsMvp ? <PlayerLink id={r.finalsMvp} players={players.data!} /> : null} />
          );
        })}
      </ol>
    </section>
  );
}
