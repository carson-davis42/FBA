import { useMemo } from 'react';
import type { Team, WorldCupFile } from '../../engine/shared/types';
import { groupTable } from '../../engine/wc/worldcup';
import { TeamMark } from '../components/TeamMark';
import { TeamName } from '../components/TeamName';
import { teamTheme, teamVars } from '../components/teamColors';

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
  const done = shown >= spots.length;
  const last = shown > 0 ? spots[shown - 1] : null;
  const lastTeam = last ? byId.get(last.teamId) : undefined;

  const slot = (mi: number, s: number) => {
    const i = mi * 2 + s;
    const spot = spots[i];
    const team = i < shown && spot ? byId.get(spot.teamId) : undefined;
    return team
      ? (
        <div key={s} className={`reveal-slot filled${i === shown - 1 ? ' latest' : ''}`} style={teamVars(teamTheme(team, 'fbawc', season))}>
          <TeamName team={team} season={season} variant="abbr" size={18} />
          <span className="reveal-seed">{spot.seed}</span>
        </div>
      )
      : <div key={s} className="reveal-slot empty" aria-label="Not yet revealed"><span>?</span></div>;
  };
  const half = (title: string, from: number) => (
    <div className="reveal-half">
      <h4>{title}</h4>
      {matches.slice(from, from + 8).map((m, k) => (
        <div key={m.id} className="reveal-match" aria-label={m.id}>
          {slot(from + k, 0)}
          {slot(from + k, 1)}
        </div>
      ))}
    </div>
  );

  return (
    <div className="card reveal-stage">
      <p className="reveal-kicker">S{season} World Cup · Bracket reveal</p>
      <div className="reveal-spotlight" role="status" aria-live="polite">
        {last && lastTeam ? (
          <div key={shown} className="reveal-card" style={teamVars(teamTheme(lastTeam, 'fbawc', season))}>
            <TeamMark team={lastTeam} season={season} size={84} decorative />
            <div>
              <strong className="reveal-name">{lastTeam.name}</strong>
              <span className="reveal-how">Group {last.group} {last.place === 0 ? 'winner' : 'runner-up'} · {last.w}-{last.l} · {last.pf}-{last.pa}</span>
            </div>
            <span className="reveal-seed big">{last.seed}</span>
          </div>
        ) : (
          <p className="reveal-wait">The groups are done. 32 teams, 16 matches. Who goes where?</p>
        )}
      </div>
      <div className="reveal-controls">
        {done
          ? <button className="btn primary" onClick={onEnter}>Enter the bracket</button>
          : <button className="btn primary" onClick={onNext}>{shown === 0 ? 'Start the reveal' : 'Reveal next spot'}</button>}
        {!done && <button className="btn" onClick={onAll}>Reveal all</button>}
        <span className="muted">{shown} of {spots.length} spots revealed</span>
      </div>
      <div className="reveal-bracket">
        {half('Top half', 0)}
        {half('Bottom half', 8)}
      </div>
    </div>
  );
}
