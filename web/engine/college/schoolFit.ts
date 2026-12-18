import { jcSchoolCase, type MmRound } from '../history/jc';
import type { JcSchoolHistoryFile, Position, PortalPlayer, Prospect, SummaryFile, Team } from '../shared/types';
import { playsThisSeason, type RecruitingState } from './state';

/** Points a season earns for how far a school went in March Madness. */
export const MM_POINTS: Record<MmRound, number> = { app: 2, sweet16: 3, elite8: 4, final4: 6, titleGame: 8, champion: 10 };
/** Extra points for a regular-season conference title, a conference tournament title, an NIT title and an NIT runner-up. */
export const TITLE_POINTS = { rs: 1, tournament: 1, nit: 2, nitRunnerUp: 1 };
/** How many of the latest seasons count as "recent", and the weight of the newest (each older one counts one less). */
export const RECENT_SEASONS = 5;
/** The most a school can earn from recent success, from historic success, and the two together. */
export const RECENT_MAX = 30;
export const HISTORIC_MAX = 20;
export const SUCCESS_MAX = RECENT_MAX + HISTORIC_MAX;
/** A school with an open spot at the position earns this; one whose holder the recruit would upgrade earns half. */
export const OPEN_POINTS = 50;
export const UPGRADE_POINTS = 25;

export interface SchoolSuccess {
  teamId: string;
  /** Season points over the latest seasons, the newest counting most. */
  recent: number;
  /** Season points over every season on record. */
  historic: number;
  /** 0 to SUCCESS_MAX: recent success out of 30 and historic success out of 20, each against the best school. */
  score: number;
}

/**
 * Each school's success score. A season earns points for the March Madness round reached (a title is 10, an appearance 2) plus a point for each
 * conference title (regular season or tournament) and NIT points. Recent success weighs the last five seasons, newest most (5, 4, 3, 2, 1);
 * historic success weighs every season equally. Each is scaled against the best school, recent out of 30 and historic out of 20.
 * `lastSeason` is the latest finished season.
 */
export function schoolSuccessScores(
  teams: Team[], history: JcSchoolHistoryFile | null, summaries: SummaryFile[], lastSeason: number,
): Map<string, SchoolSuccess> {
  const raw = teams.map(team => {
    const k = jcSchoolCase(team, summaries, history?.schools.find(s => s.teamId === team.teamId) ?? null);
    const seasonPoints = new Map<number, number>();
    const add = (season: number, pts: number) => { if (season <= lastSeason) seasonPoints.set(season, (seasonPoints.get(season) ?? 0) + pts); };
    for (const m of k.mm) add(m.season, MM_POINTS[m.round]);
    for (const t of k.rsTitles) add(t.season, TITLE_POINTS.rs);
    for (const t of k.tournamentTitles) add(t.season, TITLE_POINTS.tournament);
    for (const s of k.nit) add(s, TITLE_POINTS.nit);
    for (const s of k.nitRunnerUp) add(s, TITLE_POINTS.nitRunnerUp);
    let recent = 0;
    let historic = 0;
    for (const [season, pts] of seasonPoints) {
      historic += pts;
      const age = lastSeason - season;
      if (age < RECENT_SEASONS) recent += pts * (RECENT_SEASONS - age);
    }
    return { teamId: team.teamId, recent, historic };
  });
  const maxRecent = Math.max(1, ...raw.map(r => r.recent));
  const maxHistoric = Math.max(1, ...raw.map(r => r.historic));
  return new Map(raw.map(r => [r.teamId, {
    ...r, score: Math.round((RECENT_MAX * r.recent) / maxRecent + (HISTORIC_MAX * r.historic) / maxHistoric),
  }]));
}

export type NeedKind = 'open' | 'upgrade' | 'filled' | 'taken';

/** What a school has at a position. */
export interface PositionNeed {
  kind: NeedKind;
  /** Who holds the spot now (null when open or unnamed). */
  holderId: string | null;
  holderRating: number | null;
  /** Why it is open or taken: "senior leaving", "walk-on spot", "unfilled", or the committed player's id. */
  takenBy: string | null;
  note: string;
}

type Candidate = Prospect | PortalPlayer;

/**
 * What a school needs at a position for this player. A spot is open when nobody is on it, an unnamed walk-on holds it, or (on the board of
 * the class that plays next season) its senior leaves. A spot a committed player of this board already takes is "taken". Otherwise it is held:
 * "upgrade" when the player is rated above the holder, else "filled".
 */
export function positionNeed(state: RecruitingState, teamId: string, player: Candidate): PositionNeed {
  const pos: Position = player.position;
  const board = state.recruiting;
  const taker = [...board.recruits, ...board.portal].find(p => p.playerId !== player.playerId && p.position === pos && p.committedTo === teamId);
  const entry = state.rosters.teams[teamId]?.find(e => e.position === pos) ?? null;
  if (taker) {
    return { kind: 'taken', holderId: entry?.playerId ?? null, holderRating: entry?.rating ?? null, takenBy: taker.playerId, note: `${state.players.players[taker.playerId]?.name ?? 'A recruit'} has committed there` };
  }
  const holderId = entry?.playerId ?? null;
  const named = holderId !== null && !!state.players.players[holderId]?.name;
  const leaving = !playsThisSeason(state) && entry?.classYear === 'Sr';
  if (!entry || holderId === null) return { kind: 'open', holderId: null, holderRating: null, takenBy: null, note: `Open ${pos} spot` };
  if (!named) return { kind: 'open', holderId: null, holderRating: entry.rating, takenBy: null, note: `${pos} spot held by an unnamed player` };
  if (leaving) return { kind: 'open', holderId, holderRating: entry.rating, takenBy: null, note: `${state.players.players[holderId]!.name} is a senior and leaves` };
  const upgrade = player.rating !== null && entry.rating !== null && entry.rating < player.rating;
  return {
    kind: upgrade ? 'upgrade' : 'filled', holderId, holderRating: entry.rating, takenBy: null,
    note: `${state.players.players[holderId]!.name}${entry.rating !== null ? ` (${entry.rating})` : ''} holds the ${pos} spot`,
  };
}

export interface SchoolFit {
  teamId: string;
  need: PositionNeed;
  success: SchoolSuccess | null;
  /** Need points (open 50, upgrade 25) plus the success score (up to 50). */
  fit: number;
}

/** Every school's fit for a player, best first (ties by name). */
export function schoolFits(state: RecruitingState, player: Candidate, success: ReadonlyMap<string, SchoolSuccess> | null): SchoolFit[] {
  const out = state.teams.teams.map(t => {
    const need = positionNeed(state, t.teamId, player);
    const s = success?.get(t.teamId) ?? null;
    const fit = (need.kind === 'open' ? OPEN_POINTS : need.kind === 'upgrade' ? UPGRADE_POINTS : 0) + (s?.score ?? 0);
    return { teamId: t.teamId, need, success: s, fit, name: t.name };
  });
  out.sort((a, b) => b.fit - a.fit || a.name.localeCompare(b.name));
  return out.map(({ name: _name, ...rest }) => rest);
}
