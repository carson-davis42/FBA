import { useEffect, useRef, useState } from 'react';
import type { Team } from '../../engine/shared/types';
import { TeamMark } from '../components/TeamMark';
import { teamTheme } from '../components/teamColors';
import { motionAllowed } from './DiceReveal';
import './bingoMachine.css';

/** The globe's size in px; the chute and tray hang below it. */
const GLOBE = 340;
const CENTRE = GLOBE / 2;
/** Where the released ball ends up, resting in the tray. */
const TRAY_Y = GLOBE + 108;
/** How hard the air pushes the balls around, and how fast they may go (px per second). */
const GRAVITY = 520;
const BLOW = 2600;
const TOP_SPEED = 430;
/** The released ball's trip: to the mouth of the chute, then down it to the tray. */
const TO_MOUTH_MS = 550;
const DOWN_MS = 750;

interface Ball { id: string; x: number; y: number; vx: number; vy: number; turn: number; }

type Phase = 'mixing' | 'dropping' | 'out';

/** Balls start in rows from the bottom of the globe. */
function startingBalls(ids: string[], r: number): Ball[] {
  const spots: { x: number; y: number }[] = [];
  for (let y = GLOBE - r - 4; y > r && spots.length < ids.length; y -= r * 1.8) {
    for (let x = r; x <= GLOBE - r && spots.length < ids.length; x += r * 2.05) {
      if (Math.hypot(x - CENTRE, y - CENTRE) <= CENTRE - r - 4) spots.push({ x, y });
    }
  }
  return ids.map((id, i) => ({
    id, ...(spots[i] ?? { x: CENTRE, y: CENTRE }), vx: (Math.random() - 0.5) * 300, vy: -Math.random() * 300, turn: Math.random() * 360,
  }));
}

/** One frame of the balls tumbling: gravity, a blast of air from the bottom, the glass wall, and each other. */
function step(balls: Ball[], r: number, dt: number): void {
  const wall = CENTRE - r - 4;
  for (const b of balls) {
    b.vy += GRAVITY * dt;
    if (b.y > GLOBE * 0.72) {
      b.vy -= BLOW * Math.random() * dt * 2;
      b.vx += (Math.random() - 0.5) * BLOW * dt;
    }
    const speed = Math.hypot(b.vx, b.vy);
    if (speed > TOP_SPEED) { b.vx *= TOP_SPEED / speed; b.vy *= TOP_SPEED / speed; }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.turn += b.vx * dt * 2;
  }
  for (let i = 0; i < balls.length; i++) {
    for (let j = i + 1; j < balls.length; j++) {
      const a = balls[i], b = balls[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 0.01;
      if (d >= r * 2) continue;
      const nx = dx / d, ny = dy / d;
      const push = (r * 2 - d) / 2;
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
      const closing = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (closing >= 0) continue;
      a.vx += closing * nx; a.vy += closing * ny;
      b.vx -= closing * nx; b.vy -= closing * ny;
    }
  }
  for (const b of balls) {
    const dx = b.x - CENTRE, dy = b.y - CENTRE;
    const d = Math.hypot(dx, dy);
    if (d <= wall) continue;
    const nx = dx / d, ny = dy / d;
    b.x = CENTRE + nx * wall;
    b.y = CENTRE + ny * wall;
    const out = b.vx * nx + b.vy * ny;
    if (out > 0) { b.vx -= 1.85 * out * nx; b.vy -= 1.85 * out * ny; }
  }
}

/**
 * A bingo machine with a ball for each team still to be drawn. STOP sends `drawn`'s ball down the chute, and `onRevealed` says it has landed.
 * With reduced motion the balls sit still and STOP reveals the ball at once. Remount (with a new key) for the next draw.
 */
export function BingoMachine({ teams, drawn, season, onRevealed }: { teams: Team[]; drawn: Team; season: number; onRevealed: () => void }) {
  const [animate] = useState(motionAllowed);
  const [phase, setPhase] = useState<Phase>('mixing');
  const r = Math.max(15, Math.min(32, Math.floor(CENTRE * Math.sqrt(0.4 / Math.max(teams.length, 1)))));
  const [balls] = useState(() => startingBalls(teams.map(t => t.teamId), r));
  const nodes = useRef(new Map<string, HTMLDivElement>());
  const phaseNow = useRef<Phase>('mixing');
  const released = useRef<{ x: number; y: number; at: number } | null>(null);
  const done = useRef(onRevealed);
  done.current = onRevealed;

  const place = (b: Ball) => {
    const node = nodes.current.get(b.id);
    if (node) node.style.transform = `translate(${b.x - r}px, ${b.y - r}px) rotate(${b.turn}deg)`;
  };

  useEffect(() => {
    balls.forEach(place);
    if (!animate) return;
    let frame = 0;
    let last: number | null = null;
    const tick = (now: number) => {
      const dt = Math.min(0.032, last === null ? 0.016 : (now - last) / 1000);
      last = now;
      const winner = balls.find(b => b.id === drawn.teamId);
      const drop = released.current;
      step(drop ? balls.filter(b => b !== winner) : balls, r, dt);
      if (drop && winner) {
        if (drop.at === 0) drop.at = now;
        const t = now - drop.at;
        if (t < TO_MOUTH_MS) {
          const k = (t / TO_MOUTH_MS) ** 2;
          winner.x = drop.x + (CENTRE - drop.x) * k;
          winner.y = drop.y + (GLOBE - r - drop.y) * k;
        } else {
          const k = Math.min(1, (t - TO_MOUTH_MS) / DOWN_MS) ** 2;
          winner.x = CENTRE;
          winner.y = GLOBE - r + (TRAY_Y - GLOBE + r) * k;
        }
        winner.turn += 360 * dt;
        if (t >= TO_MOUTH_MS + DOWN_MS && phaseNow.current === 'dropping') {
          winner.turn = 0;
          phaseNow.current = 'out';
          setPhase('out');
          done.current();
        }
      }
      balls.forEach(place);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [animate, balls, drawn.teamId, r]);

  const stop = () => {
    const winner = balls.find(b => b.id === drawn.teamId);
    if (!animate) {
      if (winner) { winner.x = CENTRE; winner.y = TRAY_Y; winner.turn = 0; place(winner); }
      phaseNow.current = 'out';
      setPhase('out');
      done.current();
      return;
    }
    released.current = { x: winner?.x ?? CENTRE, y: winner?.y ?? CENTRE, at: 0 };
    phaseNow.current = 'dropping';
    setPhase('dropping');
  };

  return (
    <div className="bingo">
      <div className="bingo-stage" role="img" aria-label={`Bingo machine with ${teams.length} team balls`} style={{ width: GLOBE, height: TRAY_Y + 46 }}>
        <div className="bingo-globe" style={{ width: GLOBE, height: GLOBE }} />
        <div className="bingo-chute" />
        <div className="bingo-tray" style={{ top: TRAY_Y + 18 }} />
        {teams.map(t => (
          <div key={t.teamId} ref={el => { if (el) nodes.current.set(t.teamId, el); else nodes.current.delete(t.teamId); }}
            className={`bingo-ball${phase === 'out' && t.teamId === drawn.teamId ? ' winner' : ''}`}
            style={{ width: r * 2, height: r * 2, borderColor: teamTheme(t, 'fba', season).primary }}>
            <TeamMark team={t} season={season} size={Math.round(r * 1.35)} silent />
          </div>
        ))}
      </div>
      <p className="bingo-result" role="status">{phase === 'out' ? `${drawn.name} are up!` : phase === 'dropping' ? 'A ball is coming down…' : 'The balls are mixing…'}</p>
      {phase !== 'out' && <button className="btn primary bingo-stop" disabled={phase === 'dropping'} onClick={stop}>STOP</button>}
    </div>
  );
}
