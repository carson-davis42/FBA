import { useEffect, useRef, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import type { Team } from '../../engine/shared/types';
import { teamTheme, teamVars } from '../components/teamColors';
import { TeamMark } from '../components/TeamMark';
import { DraftSchool } from './DraftSchool';
import './draftStage.css';

export interface StageSuitor { teamId: string; team: Team | undefined; teamName: string; abbr: string; slot: number; wants: { position: string; player: string }[]; /** The trade page with the pick on the clock already in it. */ href: string }

export interface StagePick { slot: number; team: Team | undefined; teamName: string; from: string | null }

/**
 * The live draft's main stage: who is on the clock, in their colours, how far the draft has come, the positions they need, the pick just
 * made and who is on deck.
 */
export function DraftStage({ season, clock, total, needs, last, next, suitors }: {
  season: number;
  clock: StagePick;
  total: number;
  needs: string[];
  last: { slot: number; teamName: string; playerName: string } | null;
  next: StagePick[];
  /** Teams that would trade up for the pick, keenest first. */
  suitors: StageSuitor[];
}) {
  const theme = clock.team ? teamTheme(clock.team, 'fba', season) : undefined;
  return (
    <section className="draft-stage" style={theme ? teamVars(theme) : undefined} aria-label="Draft stage">
      {/* Keyed by the pick, so the entrance plays again each time a new team comes on the clock. */}
      <div className="stage-main" key={clock.slot}>
        <div className="stage-top">
          <span className="stage-brand">S{season} FBA Draft</span>
          <span>Pick {clock.slot} of {total}</span>
        </div>
        <div className="stage-progress" aria-hidden="true"><i style={{ width: `${(100 * (clock.slot - 1)) / Math.max(1, total)}%` }} /></div>
        <div className="stage-body">
          {clock.team && <div className="stage-logo"><TeamMark team={clock.team} season={season} size={128} decorative /></div>}
          <div className="stage-text">
            <p className="stage-live"><span className="stage-dot" aria-hidden="true" />On the clock: #{clock.slot} {clock.teamName}{clock.from && ` (from ${clock.from})`}</p>
            <h2 className="stage-team">{clock.teamName}</h2>
            <p className="stage-needs">
              {needs.length === 0 ? 'No open positions' : <>Needs {needs.map(p => <span key={p} className="stage-need">{p}</span>)}</>}
            </p>
          </div>
          <aside className="stage-trade" aria-label="Trade interest">
            <h3>Trade interest</h3>
            {suitors.length === 0
              ? <p className="stage-trade-none">No team is looking to move up.</p>
              : (
                <ul>
                  {suitors.map(s => (
                    <li key={s.teamId}>
                      <Link to={s.href} title={`Trade pick #${clock.slot} to ${s.teamName}: ${s.wants.map(w => `${w.position} ${w.player}`).join(', ')}`} aria-label={`Trade pick #${clock.slot} to ${s.teamName}`}>
                        {s.team && <TeamMark team={s.team} season={season} size={30} decorative />}
                        <span className="stage-trade-team"><b>{s.abbr}</b> <i>#{s.slot}</i></span>
                        <span className="stage-trade-wants">{s.wants.map(w => <em key={w.position}>{w.position}</em>)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
          </aside>
          <div className="stage-number" aria-hidden="true">{clock.slot}</div>
        </div>
      </div>
      <div className="stage-foot">
        {last && <p className="stage-last"><span>Last pick</span> #{last.slot} {last.teamName} took <strong>{last.playerName}</strong></p>}
        {next.length > 0 && (
          <div className="stage-deck">
            <span>On deck</span>
            <ol>
              {next.map(p => (
                <li key={p.slot} title={p.teamName}>
                  <b>#{p.slot}</b>
                  {p.team && <TeamMark team={p.team} season={season} size={28} decorative />}
                  <span>{p.team?.abbr ?? p.teamName}</span>
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </section>
  );
}

export interface Reveal {
  slot: number; team: Team | undefined; teamName: string; playerId: string; playerName: string; position: string;
  school: string;
}

const CONFETTI = Array.from({ length: 70 }, (_, i) => i);

/** "The pick is in": a full-screen announcement in the drafting team's colours, closed by its button or Escape. */
export function PickReveal({ season, pick, onClose }: { season: number; pick: Reveal; onClose: () => void }) {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    button.current?.focus();
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [pick.slot]);
  const theme = pick.team ? teamTheme(pick.team, 'fba', season) : undefined;
  // Drawn on the body: the page's entrance animation would otherwise hold a fixed overlay inside the content column.
  return createPortal(
    <div className="draftpick" role="dialog" aria-modal="true" aria-label="The pick is in" style={theme ? teamVars(theme) : undefined}>
      <div className="draftpick-confetti" aria-hidden="true">
        {CONFETTI.map(i => (
          <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${1 + (i % 14) * 0.11}s`, animationDuration: `${2.4 + (i % 5) * 0.35}s`, '--spin': `${(i % 2 ? 1 : -1) * (360 + (i % 7) * 90)}deg` } as CSSProperties} />
        ))}
      </div>
      <div className="draftpick-card">
        <p className="draftpick-in">The pick is in</p>
        {pick.team && <div className="draftpick-logo"><TeamMark team={pick.team} season={season} size={120} decorative /></div>}
        <p className="draftpick-lead">With the #{pick.slot} pick in the S{season} draft, the {pick.teamName} select</p>
        <p className="draftpick-name">{pick.playerName}</p>
        <p className="draftpick-meta">{pick.position} · {pick.school}</p>
        <DraftSchool season={season - 1} playerId={pick.playerId} />
        <button ref={button} type="button" className="btn big" onClick={onClose}>Continue</button>
      </div>
    </div>,
    document.body,
  );
}
