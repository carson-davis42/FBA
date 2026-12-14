import { useParams } from 'react-router-dom';
import { PLAYOFF_SEEDS, seasonLength, standings, type StandingRow } from '../../engine/season/standings';
import { divisionName } from '../../engine/shared/divisions';
import { groupLabel, LEAGUE_LABEL } from '../../engine/shared/leagues';
import type { Team } from '../../engine/shared/types';
import { clinchKind, ClinchLegend, RankCell } from '../components/Clinch';
import { PageHeader } from '../components/PageHeader';
import { TeamName } from '../components/TeamName';
import { useSeasonState } from '../season/useSeasonState';
import './season.css';

const pct = (x: number) => (x === 1 ? '1.000' : x.toFixed(3).replace(/^0/, ''));
/** Games behind the leader or the cutline: a dash when level, and "+n" for a team that many games ahead of the cutline (negative). */
const gb = (x: number) => (x === 0 ? '—' : x < 0 ? `+${-x}` : String(x));
const signed = (x: number) => (x > 0 ? `+${x}` : String(x));

const rowKind = (r: StandingRow) => clinchKind({ marker: r.marker, status: r.status, conference: r.badge === 'C', division: !!r.division });

function Table({ rows, gamesLeft, teams, season, league, showConf, lottery, lineAt = PLAYOFF_SEEDS }: { gamesLeft: (r: StandingRow) => number; rows: StandingRow[]; teams: Map<string, Team>; season: number; league: 'fba' | 'fbad2'; showConf: boolean; lottery?: boolean; lineAt?: number }) {
  return (
    <div className="table-wrap">
      <table className="stat-table standings">
        <thead>
          <tr>
            <th className="rank">{lottery ? 'Pick' : '#'}</th><th>Team</th><th className="n">W</th><th className="n">L</th>{!lottery && <th className="n" title="Games left">GL</th>}<th className="n">PCT</th>
            {!lottery && <th className="n">GB</th>}
            {showConf && !lottery && <th className="n">CONF</th>}
            {!lottery && <><th className="n">L10</th><th className="n">STRK</th><th className="n">DIFF</th></>}
          </tr>
        </thead>
        <tbody>
          {rows.map(r => {
            const t = teams.get(r.teamId);
            return (
              <tr key={r.teamId} className={!lottery && r.seed === lineAt ? 'playoff-line' : undefined}>
                <RankCell kind={lottery ? null : rowKind(r)} league={league}>{r.seed}</RankCell>
                <td>
                  {t ? <TeamName team={t} season={season} to={`/league/${league}/team/${t.teamId}`} /> : r.teamId}
                  {r.badge === '🏆' && <span className="champ-glyph" role="img" aria-label={league === 'fba' ? 'FBA champion' : 'League champion'}>🏆</span>}
                </td>
                <td className="n">{r.w}</td><td className="n">{r.l}</td>{!lottery && <td className="n">{gamesLeft(r)}</td>}<td className="n">{pct(r.pct)}</td>
                {!lottery && <td className="n">{gb(r.gb)}</td>}
                {showConf && !lottery && <td className="n">{r.confW}-{r.confL}</td>}
                {!lottery && <><td className="n">{r.l10}</td><td className="n">{r.streak}</td><td className="n">{signed(r.diff)}</td></>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function StandingsPage() {
  const { league = '' } = useParams();
  const lg = league === 'fba' || league === 'fbad2' ? league : null;
  const { state, error } = useSeasonState(lg);
  if (!lg) return <p className="error">Standings are only for the FBA and D2.</p>;
  if (error) return <p className="error">Couldn't load the season: {error.message}</p>;
  if (!state) return <p className="muted">Loading…</p>;
  const teams = new Map(state.teams.teams.map(t => [t.teamId, t]));
  const s = standings(lg, state.teams.teams.map(t => ({ teamId: t.teamId, group: t.group, division: t.division })), state.results?.games ?? [], undefined, state.playoffs);
  // Counted from the schedule; before there is one, from the league's format.
  const scheduled = new Map<string, number>();
  for (const game of state.schedule?.games ?? []) for (const id of [game.home, game.away]) scheduled.set(id, (scheduled.get(id) ?? 0) + 1);
  const length = seasonLength(lg, state.teams.teams.map(t => ({ teamId: t.teamId, group: t.group, division: t.division }))).games;
  const gamesLeft = (r: StandingRow) => Math.max(0, (scheduled.get(r.teamId) ?? length) - r.w - r.l);
  return (
    <section className="stack standings-page">
      <PageHeader kicker={`${LEAGUE_LABEL[lg]} · S${state.season}`} title="Standings" />
      {s.groups.map(g => g.divisions ? (
        <div key={g.group} className="stand-group">
          <h2>{groupLabel(lg, g.group)}</h2>
          {g.divisions.map(d => (
            <div key={d.division}>
              <h3>{divisionName(d.division)}</h3>
              <Table gamesLeft={gamesLeft} rows={d.rows} teams={teams} season={state.season} league={lg} showConf lineAt={3} />
            </div>
          ))}
          <h3>Wild card</h3>
          <Table gamesLeft={gamesLeft} rows={g.wildCard ?? []} teams={teams} season={state.season} league={lg} showConf lineAt={2} />
        </div>
      ) : (
        <div key={g.group} className="stand-group">
          <h2>{groupLabel(lg, g.group)}</h2>
          <Table gamesLeft={gamesLeft} rows={g.rows} teams={teams} season={state.season} league={lg} showConf={lg === 'fba'} />
        </div>
      ))}
      <ClinchLegend kinds={s.groups.flatMap(g => g.rows.map(rowKind))} league={lg} />
      {lg === 'fba' && s.lottery.length > 0 && (
        <div>
          <h2>Lottery standings</h2>
          <Table gamesLeft={gamesLeft} rows={s.lottery} teams={teams} season={state.season} league={lg} showConf={false} lottery />
        </div>
      )}
    </section>
  );
}
