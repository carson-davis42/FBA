import { groupLabel } from '../shared/leagues';
import { pollRanks } from './rankings';
import { dayPlayed, TEAMS_PER_DAY, type JcState } from './state';

/** How many games of a day are worth watching. */
export const WATCH_SIZE = 30;
const TOP = 50;
const BOTH_TOP = 50;
const LATE_DAY = 20;
const TITLE_RACE = 60;
const FIRST_PLACE = 90;
const TOURNAMENT_FINAL = 40;

export interface WatchGame { gameNo: number; score: number; reasons: string[] }

interface Place { back: number; place: number }

/** Where each team stood in its conference, from the conference games of the days before `day`. */
function conferencePlaces(state: JcState, day: number): Map<string, Place> {
  const before = new Set(state.schedule!.days.filter(d => d.kind === 'conference' && d.day < day).flatMap(d => d.games.map(g => g.gameNo)));
  const rec = new Map(state.teams.teams.map(t => [t.teamId, { w: 0, l: 0, group: t.group }]));
  for (const r of state.results?.games ?? []) {
    if (!before.has(r.gameNo)) continue;
    const winner = r.homePts > r.awayPts ? r.home : r.away;
    for (const id of [r.home, r.away]) {
      const t = rec.get(id);
      if (t) t[id === winner ? 'w' : 'l']++;
    }
  }
  const out = new Map<string, Place>();
  const all = [...rec.entries()];
  for (const [id, t] of all) {
    const margins = all.filter(([, x]) => x.group === t.group).map(([, x]) => x.w - x.l);
    const mine = t.w - t.l;
    out.set(id, { back: (Math.max(...margins) - mine) / 2, place: 1 + margins.filter(m => m > mine).length });
  }
  return out;
}

/**
 * The games of one day most worth watching, most important first. It is worked out from the poll and the standings as the day began, so
 * it stays the same while the day is played.
 */
export function watchList(state: JcState, day: number, size = WATCH_SIZE): WatchGame[] {
  const sched = state.schedule?.days.find(d => d.day === day);
  if (!sched) return [];
  const ranks = pollRanks(state.rankings?.snapshots.filter(s => s.afterDay < day), state.teams.teams.length);
  const teams = new Map(state.teams.teams.map(t => [t.teamId, t]));
  const places = sched.kind === 'conference' && day >= LATE_DAY ? conferencePlaces(state, day) : null;
  // A tournament's title game is the first of its games on the third day.
  const finals = new Map<number, string>();
  if (day === 3) {
    for (const f of state.schedule!.tournaments) {
      const games = sched.games.filter(g => g.tournament === f.id).map(g => g.gameNo);
      if (games.length) finals.set(Math.min(...games), f.name);
    }
  }
  const scored = sched.games.map(g => {
    let score = 0;
    const reasons: string[] = [];
    const [a, h] = [g.away, g.home].map(id => ranks.get(id) ?? state.teams.teams.length);
    const top = [a, h].filter(r => r <= TOP).sort((x, y) => x - y);
    score += top.reduce((n, r) => n + TOP + 1 - r, 0);
    if (top.length === 2) {
      score += BOTH_TOP;
      reasons.push(`#${top[0]} vs #${top[1]}`);
    } else if (top.length === 1) {
      reasons.push(`#${top[0]} ${teams.get(a === top[0] ? g.away : g.home)?.abbr ?? ''}`);
    }
    const group = teams.get(g.home)?.group;
    const pa = places?.get(g.away), ph = places?.get(g.home);
    if (pa && ph && group && teams.get(g.away)?.group === group && pa.back <= 2 && ph.back <= 2) {
      const first = pa.place <= 2 && ph.place <= 2;
      score += first ? FIRST_PLACE : TITLE_RACE;
      reasons.push(`${groupLabel('fbajc', group)} ${first ? 'first place' : 'title race'}`);
    }
    const final = finals.get(g.gameNo);
    if (final) {
      score += TOURNAMENT_FINAL;
      reasons.push(`${final} final`);
    }
    return { gameNo: g.gameNo, score, reasons, strength: a + h };
  });
  return scored
    .sort((x, y) => y.score - x.score || x.strength - y.strength || x.gameNo - y.gameNo)
    .slice(0, Math.min(size, TEAMS_PER_DAY))
    .map(({ gameNo, score, reasons }) => ({ gameNo, score, reasons }));
}

/** The next watch-list game of the open day, or null when none is left to play. */
export function nextWatched(state: JcState): number | null {
  const done = new Set((state.results?.games ?? []).map(g => g.gameNo));
  return watchList(state, dayPlayed(state) + 1).find(g => !done.has(g.gameNo))?.gameNo ?? null;
}
