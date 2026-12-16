import { jcClinch } from '../../engine/jc/clinch';
import { regularRanking } from '../../engine/jc/confTourney';
import { pollRanks } from '../../engine/jc/rankings';
import { jcStandings } from '../../engine/jc/standings';
import { DAYS, type JcState } from '../../engine/jc/state';
import type { Team } from '../../engine/shared/types';
import { ClinchLegend, RankCell } from '../components/Clinch';
import { TeamName } from '../components/TeamName';
import './jc.css';

/** The run-in: every team plays once a day, so the last four days of the regular season are its final four games. */
export const RUN_IN_DAYS = 4;

/** The day a regular-season game is played on, or null for a game that isn't on the schedule (a postseason game). */
const dayOf = (state: JcState, gameNo: number) => state.schedule?.days.find(d => d.games.some(g => g.gameNo === gameNo)) ?? null;

/**
 * The conference standings beside a game of the run-in, the regular season's last four days, when the table decides the conference
 * title and the tournament seeds. They stand as the game begins: a live game is not counted until the final buzzer.
 *
 * Nothing before the run-in, and nothing for a game between teams of different conferences.
 */
export function GameConfStandings({ state, gameNo }: { state: JcState; gameNo: number }) {
  const day = dayOf(state, gameNo);
  const slot = day?.games.find(g => g.gameNo === gameNo);
  if (!day || !slot || day.day <= DAYS - RUN_IN_DAYS) return null;
  const byId = new Map<string, Team>(state.teams.teams.map(t => [t.teamId, t]));
  const conf = byId.get(slot.home)?.group;
  if (conf == null || byId.get(slot.away)?.group !== conf) return null;
  const table = jcStandings({
    teams: state.teams,
    games: state.results?.games ?? [],
    ranking: regularRanking(state),
    drawKeys: state.schedule?.drawKeys ?? {},
  }).find(t => t.conference === conf);
  if (!table) return null;

  const clinch = jcClinch(table.rows);
  const kinds = table.rows.map(r => clinch[r.teamId] ?? null);
  const ranks = pollRanks(state.rankings?.snapshots);
  const top = Math.max(...table.rows.map(r => r.confW));
  const fewestL = Math.min(...table.rows.map(r => r.confL));
  const left = DAYS - day.day + 1;

  return (
    <section className="card jc-game-standings" aria-label={`${conf} standings`}>
      <h3>{conf} standings</h3>
      <p className="muted">{left === 1 ? 'The last game of the regular season' : `${left} games left`}</p>
      <div className="table-wrap">
        <table className="standings">
          <thead><tr><th>#</th><th>Team</th><th>Conf</th><th>W-L</th><th>GB</th></tr></thead>
          <tbody>
            {table.rows.map((r, i) => {
              const t = byId.get(r.teamId);
              const gb = ((top - r.confW) + (r.confL - fewestL)) / 2;
              const playing = r.teamId === slot.home || r.teamId === slot.away;
              return (
                <tr key={r.teamId} className={playing ? 'jc-playing' : undefined}>
                  <RankCell kind={clinch[r.teamId] ?? null} league="fbajc">{i + 1}</RankCell>
                  <td>{t ? <TeamName team={t} season={state.season} to={`/league/fbajc/team/${r.teamId}`} rank={ranks.get(r.teamId) ?? null} /> : r.teamId}</td>
                  <td>{r.confW}-{r.confL}</td>
                  <td>{r.w}-{r.l}</td>
                  <td>{gb === 0 ? '–' : gb}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <ClinchLegend kinds={kinds} league="fbajc" />
    </section>
  );
}
