import { useMemo } from 'react';
import { bracketColumns, isDivisional, seedLabels } from '../../engine/playoffs/bracket';
import type { SeasonLeague } from '../../engine/season/schedule';
import { groupLabel } from '../../engine/shared/leagues';
import type { PlayoffsFile, Team } from '../../engine/shared/types';
import { RevealCard, RevealMatch, RevealSlot, RevealStage } from '../components/RevealStage';

interface Spot { teamId: string; seedLabel: string; group: string; seriesId: string }

/** The first-round spots in bracket order, conference by conference (the FBA) or league by league (the D2): each series' home side, then its away side. */
export function playoffSpots(lg: SeasonLeague, pf: PlayoffsFile): Spot[] {
  const divisional = isDivisional(pf.seeds);
  const labels = seedLabels(pf.seeds);
  const byId = new Map(pf.series.map(s => [s.id, s]));
  return pf.seeds.flatMap(seed => bracketColumns(lg, seed.group, divisional)[0].flatMap(id => {
    const s = byId.get(id);
    if (!s || !s.home || !s.away) return [];
    const mk = (teamId: string, n: number | null): Spot => ({ teamId, seedLabel: labels.get(teamId) ?? `#${n}`, group: seed.group, seriesId: id });
    return [mk(s.home, s.homeSeed), mk(s.away, s.awaySeed)];
  }));
}

/**
 * Selection Sunday for the playoffs: the first round starts empty and each click puts the next team into its spot, announced with how it
 * got there. `record` says a team's regular-season record.
 */
export function PlayoffReveal({ lg, pf, teams, season, record, shown, onNext, onAll, onEnter }: {
  lg: SeasonLeague; pf: PlayoffsFile; teams: Map<string, Team>; season: number; record: (id: string) => string;
  shown: number; onNext: () => void; onAll: () => void; onEnter: () => void;
}) {
  const spots = useMemo(() => playoffSpots(lg, pf), [lg, pf]);
  const last = shown > 0 ? spots[shown - 1] : null;
  const lastTeam = last ? teams.get(last.teamId) : undefined;
  const league = lg === 'fba' ? 'fba' : 'fbad2';
  const groups = [...new Set(spots.map(s => s.group))];
  const groupName = (g: string) => (lg === 'fba' ? (g === 'E' ? 'East' : 'West') : groupLabel('fbad2', g));
  const total = spots.length;

  return (
    <RevealStage
      kicker={`S${season} ${lg === 'fba' ? 'FBA' : 'FBAD2'} playoffs · Bracket reveal`}
      spotlight={last && lastTeam ? <RevealCard team={lastTeam} season={season} league={league} animateKey={shown} seed={last.seedLabel} how={`${groupName(last.group)} · ${record(last.teamId)}`} /> : null}
      wait={`The regular season is over. ${total} teams, ${total / 2} first-round series. Who plays whom?`}
      shown={shown} total={total} onNext={onNext} onAll={onAll} onEnter={onEnter}
    >
      <div className="reveal-bracket">
        {groups.map(g => (
          <div key={g} className="reveal-half">
            <h4>{groupName(g)}</h4>
            {spots.filter(s => s.group === g).reduce<Spot[][]>((acc, s, i) => { if (i % 2 === 0) acc.push([]); acc[acc.length - 1].push(s); return acc; }, []).map(pair => (
              <RevealMatch key={pair[0].seriesId} label={pair[0].seriesId}>
                {pair.map(sp => {
                  const i = spots.indexOf(sp);
                  return <RevealSlot key={sp.teamId} team={i < shown ? teams.get(sp.teamId) : undefined} season={season} league={league} seed={sp.seedLabel} latest={i === shown - 1} />;
                })}
              </RevealMatch>
            ))}
          </div>
        ))}
      </div>
    </RevealStage>
  );
}
