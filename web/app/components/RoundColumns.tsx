import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import './roundColumns.css';

/** One round: its header and one cell per game slot, in bracket order (null keeps an empty slot so later games stay lined up). */
export interface RoundColumn { key: string | number; label: string; slots: (ReactNode | null)[]; className?: string }

/** A first-round slot's height when it can't be measured (a game card and its padding). */
const SLOT_FALLBACK = 76;

/**
 * A bracket drawn as columns, one per round, every game centred between the two it came from. Clicking a round's header makes it the first
 * column: the rounds before it fold away to the left, and its games close up to the spacing of first-round games (the later rounds close up
 * with them). A bar above steps back a round or shows the whole bracket; clicking the round in focus again shows it all too.
 */
export function RoundColumns({ rounds, className = '', ariaLabel, role }: { rounds: RoundColumn[]; className?: string; ariaLabel?: string; role?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [focus, setFocus] = useState(0);
  const [slot, setSlot] = useState(SLOT_FALLBACK);
  const at = Math.min(focus, Math.max(0, rounds.length - 1));
  // The first-round slot height, from the tallest card there, so the spacing matches the drawn cards.
  useLayoutEffect(() => {
    const cards = [...(box.current?.querySelectorAll<HTMLElement>('.cols-col.first-round .col-slot > *') ?? [])];
    const tallest = Math.max(0, ...cards.map(c => c.offsetHeight));
    if (tallest > 0) setSlot(tallest + 6);
  }, [rounds]);
  const show = (i: number) => {
    setFocus(i);
    const el = box.current;
    if (el && typeof el.scrollTo === 'function') el.scrollTo({ left: 0, behavior: 'smooth' });
  };
  return (
    <div className="cols-wrap">
      {at > 0 && (
        <div className="cols-bar" role="group" aria-label="Bracket rounds">
          <button type="button" className="btn" onClick={() => show(at - 1)}>‹ {rounds[at - 1].label}</button>
          {at > 1 && <button type="button" className="btn" onClick={() => show(0)}>Whole bracket</button>}
          <span className="muted">Showing from the {rounds[at].label}</span>
        </div>
      )}
      <div className={`bracket cols ${className}`.trim()} ref={box} style={{ '--slot': `${slot}px` } as CSSProperties} role={role} aria-label={ariaLabel}>
        {rounds.map((r, i) => {
          const gone = i < at;
          const span = gone ? 1 : 2 ** (i - at);
          const classes = ['cols-col', r.className, i === rounds.length - 1 && 'last', i === at && 'first', i === 0 && 'first-round', gone && 'gone'];
          return (
            <div key={r.key} className={classes.filter(Boolean).join(' ')} aria-hidden={gone || undefined}>
              <h3 className="col-head">
                <button
                  type="button" tabIndex={gone ? -1 : undefined} aria-pressed={i === at && at > 0}
                  title={i === at ? (at > 0 ? 'Show the whole bracket' : undefined) : 'Start the bracket at this round'}
                  onClick={() => show(i === at ? 0 : i)}
                >
                  {r.label}
                </button>
              </h3>
              <div className="col-slots">
                {r.slots.map((cell, k) => (
                  <div key={k} className="col-slot" style={{ '--span': span } as CSSProperties}>
                    {cell ?? <div className="series-box empty" aria-hidden="true" />}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
