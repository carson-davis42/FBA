import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { OT_LENGTH, type Possession, QUARTER, REGULATION, type SimGame, winProbability } from '../../engine/season/sim';
import { playerName, type SeasonState } from '../../engine/season/state';
import { groupLabel, LEAGUE_LABEL } from '../../engine/shared/leagues';
import { useSaving } from '../api';
import { WinProbChart } from './WinProbChart';
import { ACCENT_SIDES, BoxTable, bugSide, inHalves, LineScore, periodName, ScoreBug, teamLabel } from './GameViews';
import '../pages/season.css';
import { PlayerName } from '../components/PlayerName';
import { RESTORE_SCROLL } from '../shell/useScrollMemory';

const SPEED_MS = { slow: 700, normal: 250, fast: 40 } as const;
const CLUTCH_MS = 1200;

/**
 * Where Auto can be told to pause. Every league's game is 120 possessions in four stretches of 30, then overtime periods; the college game
 * calls those stretches the 10-minute marks of its two halves.
 */
const UNTIL = { end: 'End of game', quarter: 'End of quarter', half: 'End of 1st half', final10: 'Final 10 possessions' } as const;
const HALVES_QUARTER = 'Next 10-minute mark';
type Until = keyof typeof UNTIL;

/** The number of possessions shown at which Auto pauses, starting from `shown`; null runs to the end of the game. */
function stopAfter(until: Until, shown: number): number | null {
  if (until === 'quarter') {
    const length = shown < REGULATION ? QUARTER : OT_LENGTH;
    const start = shown < REGULATION ? 0 : REGULATION;
    return start + (Math.floor((shown - start) / length) + 1) * length;
  }
  const at = until === 'half' ? 2 * QUARTER : until === 'final10' ? REGULATION - 10 : null;
  return at !== null && shown < at ? at : null;
}

/** Whether there is still somewhere for this choice to stop. */
const passed = (until: Until, shown: number): boolean => (until === 'half' || until === 'final10') && stopAfter(until, shown) === null;

function playText(state: SeasonState, g: SimGame, p: Possession): ReactNode {
  const off = p.offense === 'home' ? g.home : g.away;
  const def = p.offense === 'home' ? g.away : g.home;
  const hid = off.players[p.handler].playerId, did = def.players[p.defender].playerId;
  const who = <PlayerName id={hid} name={playerName(state, hid)} />;
  const guard = <PlayerName id={did} name={playerName(state, did)} />;
  return p.made ? <>{off.teamId}: {who} scores {p.points} over {guard}</> : <>{off.teamId}: {who} is stopped by {guard}</>;
}

export interface LiveGameProps {
  state: SeasonState;
  sim: SimGame;
  /** Saves the finished game; throws an Error with a readable message if it can't. Leave it out for a game that is already saved. */
  save?: () => Promise<void>;
  /** Where the "Saved" link goes. */
  back?: { to: string; label: string };
  /** An exhibition (All-Star) game: `sim.home.teamId` and `sim.away.teamId` are display names, not teams, and `kicker` heads the page. */
  exhibition?: { kicker: string };
  /** The tournament this game belongs to; it takes the conferences' place at the top of the page. */
  event?: string;
  /** A last part for the line at the top of the page, such as how far through a day's watch list this game is. */
  note?: string;
  /** Replaces the regular-season record under a team's name (the playoffs show the series score). */
  sub?: (teamId: string) => string | undefined;
  /** Opens with every possession already shown (looking back at a finished game). */
  startDone?: boolean;
  /** Called once, when the last possession has been shown. */
  onDone?: () => void;
  /** Resumes with this many possessions already shown. */
  initialShown?: number;
  /** Told how many possessions are showing, so progress can be remembered. */
  onShown?: (shown: number) => void;
  /** Shown in the left column, above the play-by-play. */
  aside?: ReactNode;
  /** A link shown once the game is saved, e.g. on to the next game. */
  next?: { to: string; label: string; note?: string } | null;
}

/** The live viewer: possessions revealed one at a time, saved once at the final buzzer. */
export function LiveGame({ state, sim, save, back, exhibition, startDone, onDone, sub, initialShown = 0, onShown, aside, next, event, note }: LiveGameProps) {
  const saving = useSaving();
  const resumed = startDone ? sim.possessions.length : Math.min(initialShown, sim.possessions.length);
  const [shown, setShown] = useState(resumed);
  const tell = useRef(onShown);
  tell.current = onShown;
  useEffect(() => { tell.current?.(shown); }, [shown]);
  const [auto, setAuto] = useState(false);
  const [speed, setSpeed] = useState<keyof typeof SPEED_MS>('normal');
  const [until, setUntil] = useState<Until>('end');
  const [stopAt, setStopAt] = useState<number | null>(null);
  const [saveState, setSaveState] = useState<'live' | 'saving' | 'saved' | 'failed'>('live');
  const [message, setMessage] = useState('');
  const [history, setHistory] = useState<number[]>(() => (resumed > 0 ? Array.from({ length: resumed + 1 }, (_, i) => winProbability(sim, i, Math.random, 40)) : []));
  const done = shown >= sim.possessions.length;
  const halves = inHalves(state);

  useEffect(() => {
    if (!auto || done) return;
    if (stopAt !== null && shown >= stopAt) { setAuto(false); return; }
    const delay = sim.possessions[shown].clutch ? CLUTCH_MS : SPEED_MS[speed];
    const t = setTimeout(() => setShown(s => s + 1), delay);
    return () => clearTimeout(t);
  }, [auto, sim, shown, speed, done, stopAt]);

  const prob = useMemo(() => winProbability(sim, shown, Math.random, 200), [sim, shown]);
  useEffect(() => { setHistory(h => [...h.slice(0, shown), prob]); }, [shown, prob]);

  const runSave = async () => {
    if (!save) return;
    setSaveState('saving');
    setMessage('');
    try {
      await save();
      setSaveState('saved');
    } catch (e) {
      setMessage((e as Error).message);
      setSaveState('failed');
    }
  };

  // Guarded by a ref: useSaving() forces an extra render when the save starts, which would save twice.
  const autoSaved = useRef(false);
  useEffect(() => {
    if (done && saveState === 'live' && !autoSaved.current) {
      autoSaved.current = true;
      void runSave();
    }
  });
  const doneCalled = useRef(false);
  useEffect(() => {
    if (done && !doneCalled.current) {
      doneCalled.current = true;
      onDone?.();
    }
  }, [done, onDone]);

  useEffect(() => {
    if (done || !save) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [done, save]);

  const last = shown > 0 ? sim.possessions[shown - 1] : null;
  const end = last ? last.end : 120;
  const periods = { home: [] as number[], away: [] as number[] };
  const box = { home: sim.home.players.map(() => 0), away: sim.away.players.map(() => 0) };
  for (const p of sim.possessions.slice(0, shown)) {
    while (periods.home.length < p.period) { periods.home.push(0); periods.away.push(0); }
    periods[p.offense][p.period - 1] += p.points;
    box[p.offense][p.handler] += p.points;
  }
  const lines = (side: 'home' | 'away') => sim[side].players.map((pl, k) => ({ playerId: pl.playerId, pts: box[side][k] }));

  // The conference or division the two teams play in (both, when they differ).
  const groups = [...new Set([sim.home.teamId, sim.away.teamId].map(id => state.teams.teams.find(t => t.teamId === id)?.group ?? null))]
    .filter((g): g is string => g !== null).map(g => groupLabel(state.league, g));

  return (
    <section className="stack">
      <p className="page-kicker">{exhibition?.kicker ?? [LEAGUE_LABEL[state.league] ?? state.league, ...(event ? [event] : groups), `S${state.season}`, ...(note ? [note] : [])].join(' · ')}</p>
      <ScoreBug
        away={exhibition ? { label: sim.away.teamId, score: last?.awayScore ?? 0, style: ACCENT_SIDES[1] } : bugSide(state, sim.away.teamId, last?.awayScore ?? 0, { full: true, record: true, sub: sub?.(sim.away.teamId) })}
        home={exhibition ? { label: sim.home.teamId, score: last?.homeScore ?? 0, style: ACCENT_SIDES[0] } : bugSide(state, sim.home.teamId, last?.homeScore ?? 0, { full: true, record: true, sub: sub?.(sim.home.teamId) })}
        middle={done ? `Final${sim.ot ? ` (${sim.ot > 1 ? `${sim.ot}OT` : 'OT'})` : ''}` : `${periodName(last ? last.period : 1, halves)} · ${end - shown} possessions left`}
      />
      <div className="card sim-controls">
        <button className="btn" disabled={done || auto} onClick={() => setShown(s => s + 1)}>Next possession</button>
        <button className="btn" disabled={done} onClick={() => { setStopAt(stopAfter(until, shown)); setAuto(a => !a); }}>{auto ? 'Pause' : 'Auto'}</button>
        <label>Until
          <select value={passed(until, shown) ? 'end' : until} disabled={done} onChange={e => { const u = e.target.value as Until; setUntil(u); setStopAt(stopAfter(u, shown)); }}>
            {(Object.keys(UNTIL) as Until[]).map(u => <option key={u} value={u} disabled={passed(u, shown)}>{halves && u === 'quarter' ? HALVES_QUARTER : UNTIL[u]}</option>)}
          </select>
        </label>
        <label>Speed
          <select value={speed} onChange={e => setSpeed(e.target.value as keyof typeof SPEED_MS)}>
            <option value="slow">Slow</option><option value="normal">Normal</option><option value="fast">Fast</option>
          </select>
        </label>
        <button className="btn primary" disabled={done} onClick={() => setShown(sim.possessions.length)}>Sim to end</button>
        {!done && save && <span className="muted">This game isn't saved until the final buzzer.</span>}
        {saveState === 'saved' && back && <Link to={back.to} state={RESTORE_SCROLL}>Saved · {back.label}</Link>}
        {saveState === 'saved' && next && <Link className="btn primary" to={next.to}>{next.label}</Link>}
        {saveState === 'saved' && next?.note && <span className="muted">{next.note}</span>}
        {saveState === 'failed' && <button className="btn" disabled={saving} onClick={runSave}>Retry save</button>}
      </div>
      {message && <p className="error">{message}</p>}
      <div className="live-grid">
        <div className="stack">
          {aside}
          <div className="card headed">
            <div className="card-head"><h3>Play-by-play</h3></div>
            <ul className="pbp">
              {sim.possessions.slice(Math.max(0, shown - 15), shown).reverse().map(p => (
                <li key={p.i} className={[p.clutch ? 'clutch' : '', p.made ? 'score' : ''].filter(Boolean).join(' ') || undefined}>{periodName(p.period, halves)} · {playText(state, sim, p)}</li>
              ))}
            </ul>
          </div>
        </div>
        <div className="card headed stack">
          <div className="card-head"><h3>Box score</h3></div>
          <LineScore home={teamLabel(state, sim.home.teamId)} away={teamLabel(state, sim.away.teamId)} periods={periods} halves={halves} />
          <BoxTable state={state} title={teamLabel(state, sim.away.teamId)} lines={lines('away')} />
          <BoxTable state={state} title={teamLabel(state, sim.home.teamId)} lines={lines('home')} />
          <div className="card-head"><h3>Win probability</h3></div>
          <WinProbChart state={state} sim={sim} history={history} prob={prob} />
        </div>
      </div>
    </section>
  );
}
