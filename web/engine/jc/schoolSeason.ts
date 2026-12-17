import { jcStandings } from './standings';
import { NATIONAL_LABEL } from './awards';
import { groupLabel } from '../shared/leagues';
import { postseasonGames, regularRanking } from './confTourney';
import type { JcState } from './state';
import { records } from '../season/standings';
import type { Bracket, GameResult } from '../shared/types';

/** What one school did in a season: its record, where it finished in its conference, and everything else it won or reached. */
export interface SchoolSeason {
  teamId: string;
  conference: string;
  /** Overall W-L, the postseason counted. */
  record: string;
  /** Conference W-L over the regular season. */
  confRecord: string;
  /** 1 = best conference record; a tie shares the place. */
  place: number;
  tied: boolean;
  confSize: number;
  /** Team honours, best first: titles, the postseason, the final ranking. */
  honors: string[];
  /** Honours won by one of its players. */
  playerHonors: { playerId: string; honor: string }[];
}

const MM_ROUND = ['First Four', 'Round of 64', 'Round of 32', 'Sweet 16', 'Elite 8', 'Final Four', 'Championship game'];
const NIT_ROUND = ['', 'First round', 'Second round', 'Quarterfinals', 'Semifinals', 'Championship game'];

/** The last round a team played (a game with a result) in a bracket, and whether it won the title. Null when it never played in it. */
function deepest(b: Bracket | null | undefined, teamId: string): { round: number; champion: boolean } | null {
  if (!b) return null;
  let round = -1;
  for (const g of b.games) if (g.result && (g.home === teamId || g.away === teamId) && g.round > round) round = g.round;
  return round < 0 ? null : { round, champion: b.champion === teamId };
}

/** Each college team's season from the state's results and postseason: the overall record, conference place, titles and honours. */
export function schoolSeasons(state: JcState): Map<string, SchoolSeason> {
  const out = new Map<string, SchoolSeason>();
  const regular: GameResult[] = state.results?.games ?? [];
  const overall = records(state.teams.teams.map(t => ({ teamId: t.teamId, group: t.group })), [...regular, ...postseasonGames(state.postseason)]);
  const tables = jcStandings({ teams: state.teams, games: regular, ranking: regularRanking(state), drawKeys: state.schedule?.drawKeys ?? {} });
  const ps = state.postseason;
  const finalRanking = state.rankings?.snapshots.at(-1)?.order ?? null;
  const jc = state.summary?.jc;
  for (const table of tables) {
    for (const row of table.rows) {
      const teamId = row.teamId;
      const o = overall.get(teamId);
      const better = table.rows.filter(r => r.confW > row.confW).length;
      const tied = table.rows.some(r => r.teamId !== teamId && r.confW === row.confW);
      const place = better + 1;
      const honors: string[] = [];
      const mm = deepest(ps?.mm, teamId);
      const nit = deepest(ps?.nit, teamId);
      if (mm?.champion) honors.push('National champions');
      else if (mm) honors.push(`March Madness: ${mm.round === 6 ? 'lost in the championship game' : `lost in the ${MM_ROUND[mm.round]}`}`);
      if (nit?.champion) honors.push('NIT champions');
      else if (nit) honors.push(`NIT: ${nit.round === 5 ? 'lost in the championship game' : `lost in the ${NIT_ROUND[nit.round].toLowerCase()}`}`);
      if (ps?.conf.find(b => b.id === table.conference)?.champion === teamId) honors.push(`${groupLabel('fbajc', table.conference)} tournament champions`);
      const rsChampion = ps?.rsChampions?.[table.conference]?.includes(teamId) ?? (place === 1);
      if (rsChampion) honors.push(`${groupLabel('fbajc', table.conference)} regular-season champions${ps?.rsChampions?.[table.conference]?.length === 1 && !tied ? '' : ' (shared)'}`);
      const rank = finalRanking ? finalRanking.indexOf(teamId) : -1;
      if (rank >= 0 && rank < 25) honors.push(`Ranked #${rank + 1} at the end of the season`);
      const playerHonors: SchoolSeason['playerHonors'] = [];
      if (jc) {
        for (const a of jc.national) if (a.teamId === teamId && a.playerId) playerHonors.push({ playerId: a.playerId, honor: NATIONAL_LABEL[a.award] });
        for (const a of jc.conference) if (a.teamId === teamId && a.playerId) playerHonors.push({ playerId: a.playerId, honor: `${groupLabel('fbajc', a.conf)} Player of the Year` });
        for (const t of jc.allAmerican ?? []) for (const s of t.slots) if (s.teamId === teamId && s.playerId) playerHonors.push({ playerId: s.playerId, honor: `All-American, ${['first', 'second', 'third'][t.team - 1]} team` });
        if (jc.mvp.mm && ps?.mm?.champion === teamId) playerHonors.push({ playerId: jc.mvp.mm, honor: 'March Madness MVP' });
        if (jc.mvp.nit && ps?.nit?.champion === teamId) playerHonors.push({ playerId: jc.mvp.nit, honor: 'NIT MVP' });
      }
      out.set(teamId, {
        teamId, conference: table.conference,
        record: `${o?.w ?? 0}-${o?.l ?? 0}`, confRecord: `${row.confW}-${row.confL}`,
        place, tied, confSize: table.rows.length, honors, playerHonors,
      });
    }
  }
  return out;
}

export const ordinal = (n: number): string => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10 > 3 ? 0 : n % 10]}`;
