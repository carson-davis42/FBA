import { useMemo } from 'react';
import type { Team, WorldCupFile } from '../../engine/shared/types';
import { groupTable } from '../../engine/wc/worldcup';
import { RevealCard, RevealMatch, RevealSlot, RevealStage } from '../components/RevealStage';

interface Spot { teamId: string; seed: string; group: string; place: number; w: number; l: number; pf: number; pa: number }

/** The 32 spots of the round of 32 in bracket order (match 1 home, match 1 away, match 2 home ...), each with how its team got there. */
export function bracketSpots(wc: WorldCupFile): Spot[] {
  const rows = new Map<string, Spot>();
  for (const g of Object.keys(wc.groups)) {
    groupTable(wc, g).rows.forEach((r, i) => rows.set(r.teamId, { teamId: r.teamId, seed: `${g}${i + 1}`, group: g, place: i, w: r.w, l: r.l, pf: r.pf, pa: r.pa }));
  }
  return wc.knockout.filter(k => k.round === 'R32').flatMap(k => [k.home, k.away]).filter((id): id is string => id !== null).map(id => rows.get(id)!);
}

/**
 * Selection Sunday for the World Cup: the round of 32 starts empty and each click puts the next team into its spot,
 * announced with how it qualified. `shown` is how many spots are filled.
 */
export function BracketReveal({ wc, byId, season, shown, onNext, onAll, onEnter }: {
  wc: WorldCupFile; byId: Map<string, Team>; season: number; shown: number; onNext: () => void; onAll: () => void; onEnter: () => void;
}) {
  const spots = useMemo(() => bracketSpots(wc), [wc]);
  const matches = wc.knockout.filter(k => k.round === 'R32');
  const last = shown > 0 ? spots[shown - 1] : null;
  const lastTeam = last ? byId.get(last.teamId) : undefined;

  const half = (title: string, from: number) => (
    <div className="reveal-half">
      <h4>{title}</h4>
      {matches.slice(from, from + 8).map((m, k) => (
        <RevealMatch key={m.id} label={m.id}>
          {[0, 1].map(s => {
            const i = (from + k) * 2 + s;
            return <RevealSlot key={s} team={i < shown && spots[i] ? byId.get(spots[i].teamId) : undefined} season={season} league="fbawc" seed={spots[i]?.seed ?? ''} latest={i === shown - 1} />;
          })}
        </RevealMatch>
      ))}
    </div>
  );

  return (
    <RevealStage
      kicker={`S${season} World Cup · Bracket reveal`}
      spotlight={last && lastTeam ? <RevealCard team={lastTeam} season={season} league="fbawc" animateKey={shown} seed={last.seed} how={`Group ${last.group} ${last.place === 0 ? 'winner' : 'runner-up'} · ${last.w}-${last.l} · ${last.pf}-${last.pa}`} /> : null}
      wait="The groups are done. 32 teams, 16 matches. Who goes where?"
      shown={shown} total={spots.length} onNext={onNext} onAll={onAll} onEnter={onEnter}
    >
      <div className="reveal-bracket">
        {half('Top half', 0)}
        {half('Bottom half', 8)}
      </div>
    </RevealStage>
  );
}
