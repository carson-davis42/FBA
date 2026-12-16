import { useState, type ReactNode } from 'react';
import { BracketView } from './BracketView';
import type { Projection } from '../../engine/jc/bracketology';
import { revealPlan } from '../../engine/jc/reveal';
import type { Bracket, JcPostseasonFile, Team } from '../../engine/shared/types';
import { RevealCard } from '../components/RevealStage';

type Field = NonNullable<JcPostseasonFile['field']>;

/**
 * The field shown the way Selection Sunday shows it: region by region and seed by seed, then the bubble lists, then the NIT.
 * `count` is how many steps are shown; `onCount` stores progress and `onDone` runs when the last step is shown.
 */
export function SelectionReveal({ field, p, teamCell, count, onCount, nit = null, teams = [], season = 0, describe }: {
  field: Field; p: Projection; teamCell: (id: string) => ReactNode; count: number; onCount: (n: number) => void;
  /** The NIT bracket, filled in a spot at a time after March Madness. */
  nit?: Bracket | null;
  /** The college teams, for the spotlight card. */
  teams?: Team[];
  /** How a team got in (its conference and whether it won it), for the spotlight card. */
  describe?: (id: string) => string;
  season?: number;
}) {
  const plan = revealPlan(field, nit);
  const shown = plan.slice(0, count);
  const [picked, setPicked] = useState<number | null>(null);
  // Nothing moves on its own: every spot waits for a click, so the field is read out at the pace you want.
  const done = count >= plan.length;
  const next = () => { setPicked(null); onCount(count + 1); };
  const revealedSpots = new Set(shown.flatMap(s => (s.kind === 'spot' ? [s.id] : [])));
  const revealedNit = new Set(shown.flatMap(s => (s.kind === 'nit' ? [s.id] : [])));
  const sections = new Set(shown.flatMap(s => (s.kind === 'bubble' ? [s.section] : [])));
  const last = shown[shown.length - 1];
  // The bracket follows the reveal: the region being revealed is shown, unless a tab was picked since.
  const following = last && last.kind === 'spot' ? last.region : -2;
  const view = picked ?? following;
  // The real bracket with every team that has not been revealed yet left open (seeds stay).
  const spotOf = new Map(p.playIn.map(g => [g.teams[1], g.teams[0]] as const));
  const known = (id: string | null): boolean => id !== null && revealedSpots.has(spotOf.get(id) ?? id);
  const masked = {
    ...p.mm,
    games: p.mm.games.map(g => ({ ...g, home: known(g.home) ? g.home : null, away: known(g.away) ? g.away : null })),
  };
  // The NIT bracket with every team not yet revealed left open, shown region by region after March Madness.
  const [nitPicked, setNitPicked] = useState<number | null>(null);
  const lastId = last && last.kind !== 'bubble' ? last.id : null;
  const nitView = nitPicked ?? (last && last.kind === 'nit' ? (nit?.games.find(g => g.home === lastId || g.away === lastId)?.region ?? 0) : 0);
  const maskedNit = nit ? { ...nit, games: nit.games.map(g => ({ ...g, home: g.home && revealedNit.has(g.home) ? g.home : null, away: g.away && revealedNit.has(g.away) ? g.away : null })) } : null;
  // The spotlight: the team just revealed, its seed and how it got in.
  const spotTeam = lastId ? teams.find(t => t.teamId === lastId) : undefined;
  const spotSeed = !last || !spotTeam ? '' : last.kind === 'spot'
    ? `${p.seeds[lastId!] ?? ''}`
    : `${nit?.games.map(g => (g.home === lastId ? g.homeSeed : g.away === lastId ? g.awaySeed : null)).find(x => x !== null && x !== undefined) ?? ''}`;
  // A play-in spot is listed under its first team; both teams playing for it are named together.
  const playIn = last?.kind === 'spot' ? p.playIn.find(g => g.teams[0] === last.id) : undefined;
  const spotTeams = (playIn ? playIn.teams : lastId ? [lastId] : []).flatMap(id => teams.filter(t => t.teamId === id));
  const current = (id: string): string => (last && last.kind === 'nit' && last.id === id ? 'jc-reveal-now' : '');
  const groups: [string, Projection['power']][] = [['Power conferences', p.power], ['Other conferences', p.other]];

  return (
    <section aria-label="Selection Sunday">
      <div className="jc-actions jc-reveal-controls">
        <button className="btn primary" disabled={done} onClick={next}>{count === 0 ? 'Reveal bracket' : 'Next spot'}</button>
        <button className="btn" onClick={() => onCount(plan.length)}>Skip to the end</button>
        <span className="muted">{count} of {plan.length}</span>
      </div>
      {/* The stage is one big click target: the card just revealed, and the hint that another click brings the next. */}
      <div className={`jc-reveal-stage${done ? ' is-done' : ''}`} role="button" tabIndex={done ? -1 : 0} aria-disabled={done || undefined}
        onClick={() => { if (!done) next(); }}
        onKeyDown={e => { if (!done && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); next(); } }}>
        {spotTeam && last ? (
          <div className="reveal-spotlight" role="status" aria-live="polite">
            <div className={playIn ? 'jc-reveal-pair' : undefined}>
              {spotTeams.map(t => (
                <RevealCard key={t.teamId} team={t} season={season} league="fbajc" animateKey={count} seed={spotSeed}
                  how={`${last.kind === 'spot' ? `March Madness · Region ${last.region + 1}` : 'NIT'}${playIn ? ' · First Four' : ''} · ${describe ? describe(t.teamId) : ''}`} />
              ))}
            </div>
          </div>
        ) : <p className="jc-reveal-empty">{done ? 'Every spot is in.' : 'The field is set.'}</p>}
        {!done && <span className="jc-reveal-hint">Click to reveal {count === 0 ? 'the first spot' : 'the next spot'}</span>}
      </div>
      <p className="muted">The field is read out spot by spot, region by region, then the bubble and the NIT. Nothing moves until you click.</p>
      <h2>March Madness field</h2>
      <div className="jc-tabs">
        <button type="button" className="btn" aria-pressed={view === -2} onClick={() => setPicked(-2)}>First Four</button>
        {[0, 1, 2, 3].map(r => <button key={r} type="button" className="btn" aria-pressed={view === r} onClick={() => setPicked(r)}>Region {r + 1}</button>)}
        <button type="button" className="btn" aria-pressed={view === -1} onClick={() => setPicked(-1)}>Final Four</button>
      </div>
      <BracketView bracket={masked} teamCell={teamCell} empty={'—'}
        filter={g => (view === -2 ? g.round === 0 : view === -1 ? g.round >= 5 : g.region === view && g.round >= 1 && g.round < 5)} />
      {sections.has('in') && (
        <>
          <h2>First Four In</h2>
          <div className="jc-regions">
            {groups.map(([name, b]) => <div key={name} className="card jc-field"><h3>{name}</h3><ol>{b.firstFourIn.map(id => <li key={id}>{teamCell(id)}</li>)}</ol></div>)}
          </div>
        </>
      )}
      {sections.has('eight') && (
        <>
          <h2>Last Eight In</h2>
          <div className="jc-regions">
            {groups.flatMap(([name, b]) => [
              <div key={`${name} top`} className="card jc-field"><h3>{name}, 1-4</h3><ol>{b.lastEight.top.flatMap(g => g.teams).map(id => <li key={id}>{teamCell(id)}</li>)}</ol></div>,
              <div key={`${name} bottom`} className="card jc-field"><h3>{name}, 5-8</h3><ol start={5}>{b.lastEight.bottom.flatMap(g => g.teams).map(id => <li key={id}>{teamCell(id)}</li>)}</ol></div>,
            ])}
          </div>
        </>
      )}
      {sections.has('out') && (
        <>
          <h2>First Four Out</h2>
          <div className="jc-regions">
            {groups.map(([name, b]) => <div key={name} className="card jc-field"><h3>{name}</h3><ol>{b.firstFourOut.map(id => <li key={id}>{teamCell(id)}</li>)}</ol></div>)}
          </div>
        </>
      )}
      {revealedNit.size > 0 && maskedNit && (
        <>
          <h2>NIT bracket</h2>
          <div className="jc-tabs">
            {[0, 1, 2, 3].map(r => <button key={r} type="button" className="btn" aria-pressed={nitView === r} onClick={() => setNitPicked(r)}>Region {r + 1}</button>)}
            <button type="button" className="btn" aria-pressed={nitView === -1} onClick={() => setNitPicked(-1)}>Final Four</button>
          </div>
          <BracketView bracket={maskedNit} teamCell={teamCell} empty={'—'}
            filter={g => (nitView === -1 ? g.round >= 4 : g.region === nitView && g.round < 4)} />
        </>
      )}
      {revealedNit.size > 0 && !maskedNit && (
        <>
          <h2>NIT field</h2>
          <div className="card jc-field">
            <ol>{field.nit.teams.filter(id => revealedNit.has(id)).map(id => <li key={id} className={current(id)}>{teamCell(id)}</li>)}</ol>
          </div>
        </>
      )}
    </section>
  );
}
