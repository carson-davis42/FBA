import type { CSSProperties, ReactNode } from 'react';
import { records } from '../../engine/season/standings';
import { playerName, type SeasonState } from '../../engine/season/state';
import type { GameResult, Team } from '../../engine/shared/types';
import { Badge } from '../components/Badge';
import { PageHeader } from '../components/PageHeader';
import { TeamMark } from '../components/TeamMark';
import { TeamName } from '../components/TeamName';
import { lightAccent, teamTheme, teamVars, type TeamTheme } from '../components/teamColors';
import { useSort } from '../components/useSort';
import { SortTh } from '../components/SortTh';
import { LEAGUE_LABEL } from '../../engine/shared/leagues';
import { PlayerName } from '../components/PlayerName';

/** What a game period (the engine's four quarters, then each overtime) is called. The college game is played in two halves. */
export const periodName = (p: number, halves = false) => (p <= 4 ? (halves ? `${Math.ceil(p / 2)}H` : `Q${p}`) : p === 5 ? 'OT' : `${p - 4}OT`);

/** Whether a league's games are shown in halves rather than quarters. */
export const inHalves = (state: SeasonState): boolean => (state.league as string) === 'fbajc';

/** Points by quarter added up into points by half (overtimes are left as they are). */
export const byHalf = (points: number[]): number[] => {
  const quarters = points.slice(0, 4);
  return [...quarters.filter((_, i) => i % 2 === 0).map((q, i) => q + (quarters[2 * i + 1] ?? 0)), ...points.slice(4)];
};

/** The team with this id, or undefined (imported seasons can name a team that is gone). */
const teamOf = (state: SeasonState, id: string): Team | undefined => state.teams.teams.find(t => t.teamId === id);

/** A team's abbreviation with its logo, or the bare id when the team is unknown. */
export function teamLabel(state: SeasonState, id: string): ReactNode {
  const t = teamOf(state, id);
  return t ? <TeamName team={t} season={state.season} variant="abbr" size={20} /> : id;
}

/** The two halves of the ASG-style scoreboard use the accent colours, because those teams have no Team object. */
export const ACCENT_SIDES: CSSProperties[] = [
  { '--team': 'var(--accent)', '--team-2': 'var(--hero-to)', '--team-ink': 'var(--masthead-text)' } as CSSProperties,
  { '--team': 'var(--hero-to)', '--team-2': 'var(--accent)', '--team-ink': 'var(--masthead-text)' } as CSSProperties,
];

export interface BugSide { label: string; score: number | string; team?: Team; season?: number; style: CSSProperties; /** Small line under the label, such as a record. */ sub?: string; /** Poll ranking shown before the label (a tournament seed in the NIT and March Madness, see `rankKind`). */ rank?: number; rankKind?: 'seed'; /** College games use the white scorebug with a team-colour accent. */ light?: boolean }

/** College sides tint a white bar, so a near-white primary gives way to the secondary colour. */
export const lightStyle = (light: boolean, theme: TeamTheme): CSSProperties => teamVars(light ? { ...theme, primary: lightAccent(theme) } : theme);

/** A side of the scorebug for a real team, in its colours. */
export function bugSide(state: SeasonState, teamId: string, score: number, opts: { full?: boolean; record?: boolean; sub?: string } = {}): BugSide {
  const t = teamOf(state, teamId);
  const rec = opts.record && state.results ? records(state.teams.teams.map(x => ({ teamId: x.teamId, group: x.group })), state.results.games).get(teamId) : undefined;
  return t
    ? { label: opts.full ? t.name : t.abbr, sub: opts.sub ?? (rec ? `${rec.w}-${rec.l}` : undefined), score, team: t, season: state.season, rank: state.pollRanks?.get(teamId), rankKind: (state as unknown as { rankKind?: 'seed' }).rankKind, light: (state.league as string) === 'fbajc', style: lightStyle((state.league as string) === 'fbajc', teamTheme(t, state.league, state.season)) }
    : { label: teamId, score, style: ACCENT_SIDES[0] };
}

function Half({ side, cls }: { side: BugSide; cls: string }) {
  return (
    <div className={`scorebug-side ${cls}`} style={side.style}>
      {side.team && side.season !== undefined && <TeamMark team={side.team} season={side.season} size={36} />}
      <span className="abbr"><span>{side.rank !== undefined && <sup className="bug-rank" title={side.rankKind === 'seed' ? `Seed ${side.rank}` : `Ranked #${side.rank}`}>{side.rank}</sup>}{side.label}</span>{side.sub && <small className="rec">{side.sub}</small>}</span>
      <span className="score">{side.score}</span>
    </div>
  );
}

/** Away and home halves in their own colours, with the period or clock in the middle. */
export function ScoreBug({ away, home, middle }: { away: BugSide; home: BugSide; middle?: ReactNode }) {
  return (
    <div className={`scorebug${away.light && home.light ? ' scorebug-light' : ''}`}>
      <Half side={away} cls="away" />
      {middle !== undefined && <div className="clock">{middle}</div>}
      <Half side={home} cls="home" />
    </div>
  );
}

/** Scoreboard for two named sides with no Team object (the All-Star teams). */
export function SidesBug({ sides, totals }: { sides: string[]; totals: number[] }) {
  return (
    <div className="scorebug">
      {sides.map((s, i) => <Half key={s} cls={i === 0 ? 'away' : 'home'} side={{ label: s, score: totals[i], style: ACCENT_SIDES[i % 2] }} />)}
    </div>
  );
}

export function LineScore({ home, away, periods: quarters, halves = false }: { home: ReactNode; away: ReactNode; periods: { home: number[]; away: number[] }; halves?: boolean }) {
  const periods = halves ? { home: byHalf(quarters.home), away: byHalf(quarters.away) } : quarters;
  // Two halves come before the overtimes, so an overtime column sits two places earlier than its period number.
  const heading = (i: number) => (!halves ? periodName(i + 1) : i < 2 ? `${i + 1}H` : periodName(i + 3));
  return (
    <div className="table-wrap">
      <table className="stat-table line-score">
        <thead><tr><th></th>{periods.home.map((_, i) => <th key={i} className="n">{heading(i)}</th>)}<th className="n">T</th></tr></thead>
        <tbody>
          <tr><td>{away}</td>{periods.away.map((p, i) => <td key={i} className="n">{p}</td>)}<td className="n"><strong>{periods.away.reduce((a, b) => a + b, 0)}</strong></td></tr>
          <tr><td>{home}</td>{periods.home.map((p, i) => <td key={i} className="n">{p}</td>)}<td className="n"><strong>{periods.home.reduce((a, b) => a + b, 0)}</strong></td></tr>
        </tbody>
      </table>
    </div>
  );
}

type BoxRow = { playerId: string; pts: number };
const boxValue = (r: BoxRow, key: string) => (key === 'pts' ? r.pts : null);

export function BoxTable({ state, title, lines }: { state: SeasonState; title: ReactNode; lines: BoxRow[] }) {
  const { rows, sortProps } = useSort(lines, boxValue);
  return (
    <div className="table-wrap">
      <table className="stat-table box-score">
        <thead><tr><th>{title}</th><SortTh label="PTS" className="n" {...sortProps('pts')} /></tr></thead>
        <tbody>{rows.map(l => <tr key={l.playerId}><td><PlayerName id={l.playerId} name={playerName(state, l.playerId)} /></td><td className="n">{l.pts}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

export function FinalView({ state, r, sub, event, note }: { state: SeasonState; r: GameResult; sub?: (teamId: string) => string | undefined; /** The tournament the game belonged to. */ event?: string; /** A last part for the line above the title. */ note?: string }) {
  const title = `Final${r.ot ? (r.ot > 1 ? ` (${r.ot}OT)` : ' (OT)') : ''}: ${r.away} ${r.awayPts} @ ${r.home} ${r.homePts}`;
  return (
    <section className="stack">
      <PageHeader kicker={[LEAGUE_LABEL[state.league], ...(event ? [event] : []), `S${state.season}`, `Game ${r.gameNo}`, ...(note ? [note] : [])].join(' · ')} title={title} />
      <ScoreBug
        away={bugSide(state, r.away, r.awayPts, { sub: sub?.(r.away) })}
        home={bugSide(state, r.home, r.homePts, { sub: sub?.(r.home) })}
        middle={<Badge kind="final">{r.ot ? (r.ot > 1 ? `${r.ot}OT` : 'OT') : 'Full time'}</Badge>}
      />
      {r.periods && <LineScore home={teamLabel(state, r.home)} away={teamLabel(state, r.away)} periods={r.periods} halves={inHalves(state)} />}
      {r.box && (
        <div className="live-grid">
          <BoxTable state={state} title={teamLabel(state, r.away)} lines={r.box.away} />
          <BoxTable state={state} title={teamLabel(state, r.home)} lines={r.box.home} />
        </div>
      )}
    </section>
  );
}
