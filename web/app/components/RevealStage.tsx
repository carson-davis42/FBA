import type { ReactNode } from 'react';
import type { LeagueId, Team } from '../../engine/shared/types';
import { TeamMark } from './TeamMark';
import { TeamName } from './TeamName';
import { teamTheme, teamVars } from './teamColors';
import './reveal.css';

/**
 * Selection Sunday style stage shared by every bracket reveal: a spotlight on the team just revealed, the controls, and the bracket
 * (children) that fills in a spot at a time. `shown` is how many of `total` spots are filled.
 */
export function RevealStage({ kicker, spotlight, wait, shown, total, onNext, onAll, onEnter, children }: {
  kicker: string; spotlight: ReactNode | null; wait: string; shown: number; total: number; onNext: () => void; onAll: () => void; onEnter: () => void; children: ReactNode;
}) {
  const done = shown >= total;
  return (
    <div className="card reveal-stage">
      <p className="reveal-kicker">{kicker}</p>
      <div className="reveal-spotlight" role="status" aria-live="polite">
        {spotlight ?? <p className="reveal-wait">{wait}</p>}
      </div>
      <div className="reveal-controls">
        {done
          ? <button className="btn primary" onClick={onEnter}>Enter the bracket</button>
          : <button className="btn primary" onClick={onNext}>{shown === 0 ? 'Start the reveal' : 'Reveal next spot'}</button>}
        {!done && <button className="btn" onClick={onAll}>Reveal all</button>}
        <span className="muted">{shown} of {total} spots revealed</span>
      </div>
      {children}
    </div>
  );
}

/** The spotlight card: the team in its colours, how it got in, and its seed tag. `animateKey` replays the entrance for each new team. */
export function RevealCard({ team, season, league, how, seed, animateKey }: { team: Team; season: number; league: LeagueId; how: string; seed: string; animateKey: number }) {
  return (
    <div key={animateKey} className="reveal-card" style={teamVars(teamTheme(team, league, season))}>
      <TeamMark team={team} season={season} size={84} decorative />
      <div>
        <strong className="reveal-name">{team.name}</strong>
        <span className="reveal-how">{how}</span>
      </div>
      <span className="reveal-seed big">{seed}</span>
    </div>
  );
}

/** One side of a first-round match: the team once revealed, a "?" until then. */
export function RevealSlot({ team, season, league, seed, latest }: { team: Team | undefined; season: number; league: LeagueId; seed: string; latest: boolean }) {
  return team
    ? (
      <div className={`reveal-slot filled${latest ? ' latest' : ''}`} style={teamVars(teamTheme(team, league, season))}>
        <TeamName team={team} season={season} variant="abbr" size={18} />
        <span className="reveal-seed">{seed}</span>
      </div>
    )
    : <div className="reveal-slot empty" aria-label="Not yet revealed"><span>?</span></div>;
}

/** The two sides of a match, boxed. */
export function RevealMatch({ label, children }: { label: string; children: ReactNode }) {
  return <div className="reveal-match" aria-label={label}>{children}</div>;
}
