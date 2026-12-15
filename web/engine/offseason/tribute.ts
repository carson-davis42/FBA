import type { Career, Honour, Stint } from '../history/career';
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

export type TributeKind = 'intro' | 'stint' | 'honours' | 'hof' | 'close';
export interface TributeStep { kind: TributeKind; title: string; lines: string[]; stint?: Stint }

export interface TributeSubject { playerId: string; name: string; position: string; age: number | null; league: string; place: string }

const honourLine = (h: Honour): string => (h.seasons.length > 0 ? `${h.label}: ${h.seasons.map(n => `S${n}`).join(', ')}` : h.count > 1 ? `${h.count}× ${h.label}` : h.label);
const LEAGUE: Record<Stint['kind'], string> = { college: 'College', fba: 'FBA', d2: 'D2', wc: 'National team' };

/**
 * The steps of one player's tribute: an introduction, then each stint in order with its honours as a step of their own, any
 * Hall of Fame election, and a closing summary. A short career has few stints and honours, so it has few steps.
 */
export function tributeSteps(who: TributeSubject, career: Career, totals: Record<AwardKey, number>, now: number): TributeStep[] {
  const steps: TributeStep[] = [{
    kind: 'intro', title: who.name,
    lines: [`${who.position} · ${who.league} · ${who.place}`, who.age !== null ? `Retiring at ${who.age}` : 'Retiring'],
  }];
  for (const s of [...career.stints, ...career.nationalTeams]) {
    steps.push({ kind: 'stint', title: s.team.replace(/^(D2|WC)\((.*)\)$/, '$2'), stint: s, lines: [LEAGUE[s.kind], s.range.replace(/pres\./, 'present')] });
    if (s.honours.length > 0) steps.push({ kind: 'honours', title: `With ${s.team.replace(/^(D2|WC)\((.*)\)$/, '$2')}`, stint: s, lines: s.honours.map(honourLine) });
  }
  if (career.hof) steps.push({ kind: 'hof', title: 'Hall of Fame', lines: [`Elected ${career.hof.startsWith('S') ? `in ${career.hof}` : `(${career.hof})`}`] });
  const wins = AWARD_KEYS.filter(k => (totals[k] ?? 0) > 0 && AWARD_WEIGHT[k] >= 3).sort((a, b) => AWARD_WEIGHT[b] - AWARD_WEIGHT[a]);
  const years = proYears(career, now);
  const close: string[] = [];
  if (years > 0) close.push(`${years} season${years === 1 ? '' : 's'} as a pro`);
  for (const k of wins) close.push(`${totals[k]}× ${AWARD_NAME[k]}`);
  if (close.length === 0) close.push('Thank you for the memories.');
  steps.push({ kind: 'close', title: 'Career', lines: close });
  return steps;
}
