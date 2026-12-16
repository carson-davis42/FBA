import { isDivisional, roundName, seedLabels } from '../../engine/playoffs/bracket';
import type { SeasonLeague } from '../../engine/season/schedule';
import type { PlayoffSeries, PlayoffsFile, Team } from '../../engine/shared/types';
import { BroadcastBracket, feederWaits, type BkCard } from '../components/BroadcastBracket';

/** The series around one series: it and the other series feeding the same next slot, plus that slot. For a final, the two series feeding it. */
export function seriesAround(pf: PlayoffsFile, seriesId: string): { pair: PlayoffSeries[]; target: PlayoffSeries } | null {
  const s = pf.series.find(x => x.id === seriesId);
  if (!s) return null;
  if (s.next) {
    const target = pf.series.find(x => x.id === s.next);
    return target ? { pair: pf.series.filter(x => x.next === s.next), target } : null;
  }
  const pair = pf.series.filter(x => x.next === s.id);
  return pair.length ? { pair, target: s } : null;
}

/** A small bracket for a playoff game's page: the series it belongs to, the other series feeding the same slot, and the slot the winners meet in. */
export function SeriesSnippet({ lg, pf, teams, season, seriesId }: { lg: SeasonLeague; pf: PlayoffsFile; teams: Team[]; season: number; seriesId: string }) {
  const around = seriesAround(pf, seriesId);
  if (!around) return null;
  const byId = new Map(teams.map(t => [t.teamId, t]));
  const nameOf = (id: string) => byId.get(id)?.name ?? id;
  const labels = seedLabels(pf.seeds);
  const divisional = isDivisional(pf.seeds);
  const { pair, target } = around;

  const head = (s: PlayoffSeries): string => {
    if (s.winner) return `Final · ${Math.max(s.homeWins, s.awayWins)}-${Math.min(s.homeWins, s.awayWins)}`;
    if (!s.home || !s.away) return 'To be decided';
    if (s.homeWins === s.awayWins) return s.homeWins === 0 ? 'To play' : `Series tied ${s.homeWins}-${s.awayWins}`;
    return s.homeWins > s.awayWins ? `${nameOf(s.home)} leads ${s.homeWins}-${s.awayWins}` : `${nameOf(s.away)} leads ${s.awayWins}-${s.homeWins}`;
  };
  const card = (s: PlayoffSeries, waits?: (string | undefined)[]): BkCard => ({
    id: s.id, head: head(s), foot: roundName(lg, s, divisional), here: s.id === seriesId,
    sides: (['home', 'away'] as const).map((which, i) => {
      const id = s[which];
      const seed = which === 'home' ? s.homeSeed : s.awaySeed;
      return { teamId: id, seed: id ? labels.get(id) ?? `${seed ?? ''}` : '', score: id ? (which === 'home' ? s.homeWins : s.awayWins) : null, won: !!id && s.winner === id, wait: waits?.[i] };
    }) as BkCard['sides'],
  });
  return (
    <BroadcastBracket
      pair={pair.map(s => card(s))} target={card(target, feederWaits([target.home, target.away], pair, nameOf))}
      teams={byId} season={season} league={lg}
    />
  );
}
