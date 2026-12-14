import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { lotteryProjection } from '../../engine/offseason/lotteryProjection';
import type { LotteryFile, Team } from '../../engine/shared/types';
import { Badge } from '../components/Badge';
import { TeamMark } from '../components/TeamMark';
import { teamTheme, teamVars } from '../components/teamColors';
import './envelope.css';

/** The last envelopes opened are gold and open slowly. */
const BIG_PICKS = 4;
const OPEN_MS = 900;
const BIG_OPEN_MS = 2200;

type Phase = 'ready' | 'sealed' | 'opening' | 'open';

/** Without motion (the user's setting, or nowhere to ask) an envelope opens at once. */
const still = (): boolean => typeof window.matchMedia !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Fixed scatter, so a re-render doesn't reshuffle the pieces. */
const CONFETTI = Array.from({ length: 70 }, (_, i) => ({
  '--x': `${(i * 37) % 100}%`, '--delay': `${(i % 14) * 0.11}s`, '--fall': `${2.2 + ((i * 7) % 10) / 6}s`, '--spin': `${((i * 53) % 720) - 360}deg`,
}) as CSSProperties);

/**
 * The box of envelopes: click the box to draw the next one, click the envelope to open it. The card inside shows the team that picks there.
 * `shown` is how many have been opened; picks come out last first.
 */
export function EnvelopeReveal({ doc, shown, teams, onOpened, onAll }: {
  doc: LotteryFile; shown: number; teams: Team[]; onOpened: () => void; onAll: () => void;
}) {
  const size = doc.lottery.length;
  const done = shown >= size;
  const [phase, setPhase] = useState<Phase>('ready');
  // The envelope in hand is the next hidden pick; an open card is the pick just revealed.
  const pick = phase === 'open' ? size - shown + 1 : size - shown;
  const big = pick <= BIG_PICKS;
  const left = size - shown - (phase === 'sealed' || phase === 'opening' ? 1 : 0);

  useEffect(() => {
    if (phase !== 'opening') return;
    const t = setTimeout(() => { setPhase('open'); onOpened(); }, big ? BIG_OPEN_MS : OPEN_MS);
    return () => clearTimeout(t);
  }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps

  const open = () => {
    if (!still()) { setPhase('opening'); return; }
    setPhase('open');
    onOpened();
  };

  const byId = useMemo(() => new Map(teams.map(t => [t.teamId, t])), [teams]);
  const sel = doc.picks.find(p => p.slot === pick);
  const owner = sel?.owner ?? doc.lottery[pick - 1];
  const via = sel && sel.originalTeam !== sel.owner ? sel.originalTeam : null;
  const team = byId.get(owner);
  const showCard = phase === 'open' && pick >= 1;
  const canDraw = !done && (phase === 'ready' || phase === 'open');

  return (
    <div className="card envelope-stage">
      <div className={`envelope-table${showCard ? ' showing' : ''}`}>
        {showCard && (
          <div className={`pick-card${big ? ' big' : ''}`} style={team ? teamVars(teamTheme(team, 'fba', doc.season)) : undefined} role="status">
            <span className="pick-card-no">Pick {pick}</span>
            {team && <span className="pick-card-logo"><TeamMark team={team} season={doc.season} size={132} decorative /></span>}
            <strong className="pick-card-name">{team?.name ?? owner}</strong>
            {via && <span className="pick-card-via">via {byId.get(via)?.name ?? via}</span>}
            {team?.fromSeason === doc.draftSeason && <Badge kind="current">Expansion</Badge>}
          </div>
        )}
        {(phase === 'sealed' || phase === 'opening') && (
          <button
            type="button" className={`envelope${big ? ' gold' : ''}${phase === 'opening' ? ' opening' : ''}`} disabled={phase === 'opening'}
            style={{ '--open-ms': `${big ? BIG_OPEN_MS : OPEN_MS}ms` } as CSSProperties} aria-label={`Open the envelope for pick ${pick}`} onClick={open}
          >
            <span className="envelope-back" aria-hidden="true" />
            <span className="envelope-letter" aria-hidden="true">?</span>
            <span className="envelope-front" aria-hidden="true" />
            <span className="envelope-flap" aria-hidden="true" />
            <span className="envelope-seal" aria-hidden="true">{pick}</span>
          </button>
        )}
        {showCard && pick === 1 && team && (
          <div className="confetti" aria-hidden="true" style={teamVars(teamTheme(team, 'fba', doc.season))}>
            {CONFETTI.map((s, i) => <i key={i} style={s} />)}
          </div>
        )}
      </div>
      <button
        type="button" className={`envelope-box${canDraw ? ' ready' : ''}`} disabled={!canDraw}
        aria-label={done ? 'The box is empty' : `Draw the pick ${size - shown} envelope`} onClick={() => setPhase('sealed')}
      >
        <span className="envelope-pile" aria-hidden="true">
          {Array.from({ length: Math.max(0, left) }, (_, i) => <i key={i} className={size - shown - i <= BIG_PICKS ? '' : 'plain'} />)}
        </span>
        <span className="envelope-box-front" aria-hidden="true">S{doc.draftSeason} Lottery</span>
      </button>
      <p className="envelope-hint muted">
        {done ? 'Every envelope is open.' : phase === 'sealed' ? 'Click the envelope to open it.' : phase === 'opening' ? 'Opening…' : `Click the box to draw pick ${size - shown}.`}
      </p>
      {!done && <button type="button" className="btn" onClick={() => { setPhase('open'); onAll(); }}>Reveal all</button>}
    </div>
  );
}

/** The teams whose envelopes are still in the box: chance at pick 1, how it just moved, and the picks still possible. */
export function OddsBoard({ doc, shown, teams }: { doc: LotteryFile; shown: number; teams: Team[] }) {
  const size = doc.lottery.length;
  const rows = useMemo(() => {
    if (shown >= size) return [];
    const revealed = doc.lottery.slice(size - shown).reverse();
    const before = shown > 0 ? new Map(lotteryProjection(doc.odds, revealed.slice(0, -1)).hidden.map(t => [t.teamId, t.pFirst])) : null;
    return lotteryProjection(doc.odds, revealed).hidden.map(t => ({ ...t, delta: before ? (t.pFirst - (before.get(t.teamId) ?? t.pFirst)) * 100 : 0 }));
  }, [doc, shown, size]);
  const byId = useMemo(() => new Map(teams.map(t => [t.teamId, t])), [teams]);
  if (rows.length === 0) return null;
  return (
    <aside className="card odds-board" aria-label="Odds for pick 1">
      <h2>Still in the box</h2>
      <ul>
        {rows.map(t => {
          const team = byId.get(t.teamId);
          const moved = Math.abs(t.delta) >= 0.05;
          return (
            <li key={t.teamId} style={team ? teamVars(teamTheme(team, 'fba', doc.season)) : undefined}>
              <span className="odds-board-team">{team && <TeamMark team={team} season={doc.season} size={22} decorative />}<b>{team?.abbr ?? t.teamId}</b></span>
              <span className="odds-board-pct">{(t.pFirst * 100).toFixed(1)}%</span>
              <span className={`odds-board-move ${moved ? (t.delta > 0 ? 'move-up' : 'move-down') : 'move-flat'}`}>{moved ? (t.delta > 0 ? '▲' : '▼') : '—'}</span>
              <span className="odds-board-range muted">{t.best === t.worst ? `#${t.best}` : `${t.best}–${t.worst}`}</span>
              <span className="odds-board-bar" aria-hidden="true"><i style={{ width: `${t.pFirst * 100}%` }} /></span>
            </li>
          );
        })}
      </ul>
      <p className="muted">Chance at pick 1 · picks still possible</p>
    </aside>
  );
}
