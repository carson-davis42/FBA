import type { Career, Honour, Stint, StatRow } from '../history/career';
import { AWARD_KEYS, type AwardKey } from '../shared/types';

/** How much each award adds to a career's score. One table, so the order of the tribute is easy to tune. */
export const AWARD_WEIGHT: Record<AwardKey, number> = {
  MVP: 12, FINALS_MVP: 9, CHAMPION: 7, DPOY: 5, PPK: 4, LP: 4, MC: 4, ALL_FBA_1: 4, ALL_FBA_2: 2, ROTY: 3, MIP: 2, ASG_MVP: 3, YSG_MVP: 2,
  ALL_STAR: 2, YOUNG_STAR: 1, CSHIP_APP: 2, CONF_CHAMPION: 1, FIVE_POINT: 1, DUNK: 1,
};
const HOF_WEIGHT = 60;
const SEASON_WEIGHT = 1;

export const AWARD_NAME: Record<AwardKey, string> = {
  MVP: 'MVP', ROTY: 'Rookie of the Year', PPK: 'PPK Award', LP: 'LP Award', MC: 'MC Award', DPOY: 'Defensive Player of the Year', MIP: 'Most Improved Player',
  ALL_FBA_1: 'All-FBA First Team', ALL_FBA_2: 'All-FBA Second Team', ALL_STAR: 'All-Star', YOUNG_STAR: 'Young-Star',
  ASG_MVP: 'All-Star Game MVP', YSG_MVP: 'Young-Star Game MVP', FINALS_MVP: 'Finals MVP', CHAMPION: 'FBA Champion',
  CSHIP_APP: 'Finals appearance', CONF_CHAMPION: 'Conference Champion', FIVE_POINT: '5-point contest winner', DUNK: 'Dunk contest winner',
};

/** Seasons a stint covers (open-ended or unknown ranges count as 1, so a player never scores below his years of service). */
function stintYears(s: Stint, now: number): number {
  if (s.from === null) return 1;
  const to = s.to === 'pres' || s.to === null ? now : s.to;
  return Math.max(1, to - s.from + 1);
}

/** Years played in the pros (FBA and D2 stints); used for the score and the closing line. */
export function proYears(career: Career, now: number): number {
  return career.stints.filter(s => s.kind === 'fba' || s.kind === 'd2').reduce((n, s) => n + stintYears(s, now), 0);
}

export function careerScore(career: Career, totals: Record<AwardKey, number>, now: number): number {
  const awards = AWARD_KEYS.reduce((n, k) => n + (totals[k] ?? 0) * AWARD_WEIGHT[k], 0);
  return awards + proYears(career, now) * SEASON_WEIGHT + (career.hof ? HOF_WEIGHT : 0);
}

export interface TributeSubject { playerId: string; name: string; position: string; age: number | null; league: string; place: string }

/** A season a player was on a national team's World Cup roster, with the country's name. */
export interface WcCallUp { season: number; country: string }

/** The first season whose World Cup call-ups are not in the bios. */
export const WC_CALLUPS_FROM = 79;

/** The seasons whose World Cup rosters to load: every one after the bios, up to the current season (so a future World Cup is picked up by itself). */
export const wcSeasonsAfterBios = (currentSeason: number): number[] =>
  Array.from({ length: Math.max(0, currentSeason - WC_CALLUPS_FROM + 1) }, (_, i) => WC_CALLUPS_FROM + i);

/** One player's call-ups in the loaded World Cup rosters, the country named by the team's name (the bios do the same). */
export function callUpsOf(
  rosters: { season: number; doc: { teams: Record<string, { playerId: string | null }[]> } }[], teamNames: { teamId: string; name: string }[], playerId: string,
): WcCallUp[] {
  return rosters.flatMap(({ season, doc }) => Object.entries(doc.teams)
    .filter(([, es]) => es.some(e => e.playerId === playerId))
    .map(([teamId]) => ({ season, country: teamNames.find(t => t.teamId === teamId)?.name ?? teamId })));
}

/**
 * The bios stop at S78, so later World Cup call-ups come from the World Cup rosters: a call-up for a country he already played for
 * extends that stint to the latest season, and one for a new country starts a stint.
 */
export function withCallUps(career: Career, callUps: WcCallUp[]): Career {
  const nationalTeams = career.nationalTeams.map(s => ({ ...s }));
  const range = (from: number, to: number) => (from === to ? `S${from}` : `S${from}-S${to}`);
  for (const country of new Set(callUps.map(c => c.country))) {
    const seasons = callUps.filter(c => c.country === country).map(c => c.season).sort((a, b) => a - b);
    const last = seasons[seasons.length - 1];
    const existing = [...nationalTeams].reverse().find(s => s.team === `WC(${country})`);
    if (existing && typeof existing.to === 'number') {
      if (last > existing.to) { existing.to = last; existing.range = range(existing.from ?? last, last); }
    } else if (!existing) {
      nationalTeams.push({ kind: 'wc', team: `WC(${country})`, range: range(seasons[0], last), from: seasons[0], to: last, honours: [] });
    }
  }
  return { ...career, nationalTeams };
}

/** One stage of a career, shown on the player's page with the logo of its team. */
export interface TributeStage {
  kind: 'stage' | 'close';
  stint?: Stint;
  /** "Started at Duke", "Transferred to Kansas", "Played for BOS". */
  headline: string;
  /** "S60–S63 · 4 seasons". */
  years: string | null;
  honours: string[];
  /** "212 games · 18.4 ppg" where the season records have it. */
  stats: string | null;
  /** How the stage ended: graduated, transferred, drafted, went undrafted, moved on, retired. */
  ending: string | null;
  /** Free lines, for the closing stage. */
  lines: string[];
}

/** What the draft records say about a player, as the lines the draft pages print (null: no record). */
export interface TributeContext { stats: StatRow[]; fbaDraft: string | null; d2Draft: string | null }

const honourLine = (h: Honour): string => (h.seasons.length > 0 ? `${h.label}: ${h.seasons.map(n => `S${n}`).join(', ')}` : h.count > 1 ? `${h.count}\u00d7 ${h.label}` : h.label);
const plain = (team: string): string => team.replace(/^(D2|WC)\((.*)\)$/, '$2');

function span(s: Stint, now: number): { years: string | null; seasons: number | null } {
  if (s.from === null) return { years: s.range.replace(/pres\./, 'present'), seasons: null };
  const to = s.to === 'pres' || s.to === null ? now : s.to;
  const n = Math.max(1, to - s.from + 1);
  const range = s.to === 'pres' ? `S${s.from}\u2013present` : s.from === to ? `S${s.from}` : `S${s.from}\u2013S${to}`;
  return { years: `${range} \u00b7 ${n} season${n === 1 ? '' : 's'}`, seasons: n };
}

function statLine(s: Stint, rows: StatRow[], now: number): string | null {
  if (s.kind !== 'fba' || s.from === null) return null;
  const to = s.to === 'pres' || s.to === null ? now : s.to;
  const mine = rows.filter(r => r.gp !== null && r.pts !== null && r.season >= (s.from as number) && r.season <= to);
  const gp = mine.reduce((n, r) => n + (r.gp as number), 0);
  const pts = mine.reduce((n, r) => n + (r.pts as number), 0);
  return gp > 0 ? `${gp} games \u00b7 ${(Math.round((pts / gp) * 10) / 10).toFixed(1)} ppg` : null;
}

/** How a stage ended, from what came next. Never invents a reason the records don't give. */
function ending(s: Stint, next: Stint | undefined, ctx: TributeContext, retiring: boolean): string | null {
  if (s.kind === 'wc') return null;
  if (!next) return s.kind === 'college' ? 'Graduated' : retiring ? 'Retired' : null;
  if (s.kind === 'college') {
    if (next.kind === 'college') return `Transferred to ${plain(next.team)}`;
    const line = next.kind === 'd2' ? ctx.d2Draft : ctx.fbaDraft;
    return line && /^(Drafted|Expansion)/.test(line) ? line : 'Went undrafted';
  }
  return `Moved on to ${plain(next.team)}`;
}

/**
 * The stages of one player's career, in order: each school and team with what he did there (honours, stats) and how it ended. A short
 * career has few stages. The last stage sums the career up, with any Hall of Fame election.
 */
export function tributeStages(career: Career, totals: Record<AwardKey, number>, now: number, ctx: TributeContext): TributeStage[] {
  const out: TributeStage[] = [];
  const club = career.stints;
  club.forEach((s, i) => {
    const prior = club.slice(0, i).some(x => x.kind === 'college');
    const name = plain(s.team);
    const headline = s.kind === 'college' ? (prior ? `Transferred to ${name}` : `Started at ${name}`) : s.kind === 'd2' ? `Played for ${name} in D2` : `Played for ${name}`;
    out.push({ kind: 'stage', stint: s, headline, years: span(s, now).years, honours: s.honours.map(honourLine), stats: statLine(s, ctx.stats, now), ending: ending(s, club[i + 1], ctx, true), lines: [] });
  });
  for (const s of career.nationalTeams) {
    out.push({ kind: 'stage', stint: s, headline: `Called up by ${plain(s.team)}`, years: span(s, now).years, honours: s.honours.map(honourLine), stats: null, ending: null, lines: [] });
  }
  const wins = AWARD_KEYS.filter(k => (totals[k] ?? 0) > 0 && AWARD_WEIGHT[k] >= 3).sort((a, b) => AWARD_WEIGHT[b] - AWARD_WEIGHT[a]);
  const years = proYears(career, now);
  const lines: string[] = [];
  if (career.hof) lines.push(`Hall of Fame, ${career.hof.startsWith('S') ? `elected ${career.hof}` : career.hof}`);
  if (years > 0) lines.push(`${years} season${years === 1 ? '' : 's'} as a pro`);
  for (const k of wins) lines.push(`${totals[k]}\u00d7 ${AWARD_NAME[k]}`);
  if (lines.length === 0) lines.push('Thank you for the memories.');
  out.push({ kind: 'close', headline: 'The career in all', years: null, honours: [], stats: null, ending: null, lines });
  return out;
}
