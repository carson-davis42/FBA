import { jcSchoolCase, type MmRound } from '../history/jc';
import { groupLabel } from '../shared/leagues';
import type { ClassYear, GameResult, JcRecruitingHistoryFile, JcSchoolHistoryFile, RostersFile, SummaryFile, Team } from '../shared/types';
import { NATIONAL_LABEL } from './awards';
import { ordinal, type SchoolSeason } from './schoolSeason';

/** What is known about one college season. `rosters` is null before the first season with full college rosters. */
export interface CollegeSeasonData {
  season: number;
  rosters: RostersFile | null;
  summary: SummaryFile | null;
  /** Every game of the season with its box score, postseason included. */
  games: GameResult[];
  /** Each school's season, for a season played in the app; else null. */
  schools: Map<string, SchoolSeason> | null;
}

/** One college season of one player. */
export interface CollegeYear {
  season: number;
  teamId: string;
  classYear: ClassYear | null;
  /** Games with a box score that he played in; 0 when the season has none. */
  games: number;
  /** His points; null when nothing recorded them. */
  points: number | null;
  ppg: number | null;
  /** His team's record and conference place; null for a season that wasn't played in the app. */
  record: string | null;
  teamHonors: string[];
  awards: string[];
}

const YEARS: ClassYear[] = ['Fr', 'So', 'Jr', 'Sr'];
const ROUND: Record<MmRound, string> = {
  app: 'March Madness appearance', sweet16: 'Reached the Sweet 16', elite8: 'Reached the Elite 8', final4: 'Reached the Final Four',
  titleGame: 'Lost the national title game', champion: 'National champions',
};

/** The honours a season's summary gives this player himself. */
function playerAwards(summary: SummaryFile | null, playerId: string): string[] {
  const jc = summary?.jc;
  if (!jc) return [];
  return [
    ...jc.national.filter(a => a.playerId === playerId).map(a => NATIONAL_LABEL[a.award]),
    ...jc.conference.filter(a => a.playerId === playerId).map(a => `${groupLabel('fbajc', a.conf)} Player of the Year`),
    ...(jc.allAmerican ?? []).flatMap(t => (t.slots.some(s => s.playerId === playerId) ? [`All-American, ${['first', 'second', 'third'][t.team - 1]} team`] : [])),
    ...(jc.mvp.mm === playerId ? ['March Madness MVP'] : []),
    ...(jc.mvp.nit === playerId ? ['NIT MVP'] : []),
  ];
}

/** A school's honours in a season that wasn't played in the app, from the imported history. */
function importedHonors(team: Team, season: number, summary: SummaryFile | null, history: JcSchoolHistoryFile | null): string[] {
  const c = jcSchoolCase(team, summary ? [summary] : [], history?.schools.find(s => s.teamId === team.teamId) ?? null);
  const mm = c.mm.find(r => r.season === season);
  return [
    ...(mm ? [ROUND[mm.round]] : c.national.includes(season) ? [ROUND.champion] : []),
    ...(c.nit.includes(season) ? ['NIT champions'] : []),
    ...c.tournamentTitles.filter(t => t.season === season).map(t => `${t.conf ? `${groupLabel('fbajc', t.conf)} ` : ''}tournament champions`),
    ...c.rsTitles.filter(t => t.season === season).map(t => `${t.conf ? `${groupLabel('fbajc', t.conf)} ` : ''}regular-season champions`),
  ];
}

/**
 * A player's college seasons, oldest first, at every school he played for. A season before the college rosters begin is worked back from
 * his class year on the first roster that has him: the school a portal move says he came from, else the one he was at.
 */
export function collegeCareer(
  playerId: string, data: readonly CollegeSeasonData[], teams: readonly Team[],
  history: { schools: JcSchoolHistoryFile | null; recruiting: JcRecruitingHistoryFile | null },
): CollegeYear[] {
  const sorted = [...data].sort((a, b) => a.season - b.season);
  const found = new Map<number, { teamId: string; classYear: ClassYear | null; points: number }>();
  for (const d of sorted) {
    for (const [teamId, entries] of Object.entries(d.rosters?.teams ?? {})) {
      const e = entries.find(x => x.playerId === playerId);
      if (e) found.set(d.season, { teamId, classYear: e.classYear ?? null, points: e.points });
    }
  }
  const first = sorted.find(d => found.has(d.season));
  if (first) {
    let { teamId } = found.get(first.season)!;
    const year = found.get(first.season)!.classYear;
    for (let back = 1; year && back <= YEARS.indexOf(year); back++) {
      const season = first.season - back;
      const d = sorted.find(x => x.season === season);
      if (!d || d.rosters) break;
      const move = history.recruiting?.classes.find(c => c.season === season + 1)?.portal.find(p => p.playerId === playerId);
      teamId = move?.fromTeamId ?? teamId;
      found.set(season, { teamId, classYear: YEARS[YEARS.indexOf(year) - back], points: -1 });
    }
  }
  return sorted.flatMap(d => {
    const at = found.get(d.season);
    if (!at) return [];
    const lines = d.games.flatMap(g => (g.box ? [...g.box.home, ...g.box.away].filter(l => l.playerId === playerId) : []));
    const scored = lines.reduce((sum, l) => sum + l.pts, 0);
    const school = d.schools?.get(at.teamId);
    const team = teams.find(t => t.teamId === at.teamId);
    return [{
      season: d.season, teamId: at.teamId, classYear: at.classYear,
      games: lines.length,
      points: lines.length > 0 ? scored : at.points >= 0 ? at.points : null,
      ppg: lines.length > 0 ? scored / lines.length : null,
      record: school ? `${school.record} · ${school.tied ? 'T-' : ''}${ordinal(school.place)} in ${groupLabel('fbajc', school.conference)} (${school.confRecord})` : null,
      teamHonors: school ? school.honors : team ? importedHonors(team, d.season, d.summary, history.schools) : [],
      awards: playerAwards(d.summary, playerId),
    }];
  });
}
