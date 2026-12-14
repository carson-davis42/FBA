import { type CSSProperties, useEffect, useRef, useState } from 'react';
import { total } from '../../engine/allstar/dice';
import type { Dice, Team } from '../../engine/shared/types';
import { TeamMark } from '../components/TeamMark';
import { teamTheme } from '../components/teamColors';
import type { Contest } from '../../engine/allstar/contestDraw';
import { motionAllowed } from './DiceReveal';
import { Die3D } from './Die3D';
import './contestStage.css';

export interface Contestant {
  name: string;
  team: Team | undefined;
}

/** How long the dice tumble, and how long the shots or the dunk then take. */
const DICE_MS = 1200;
const ACTION_MS = 1500;
/** Balls in a five-point rack. */
const RACK = 5;

/** How many of the rack drop for a roll (dice 2 to 12). */
export const makes = (points: number): number => Math.max(0, Math.min(RACK, Math.round(((points - 2) / 10) * RACK)));

function shout(contest: Contest, points: number): string {
  if (contest === '5pt') return points >= 11 ? 'ON FIRE!' : points >= 9 ? 'Splash!' : points >= 6 ? 'Good round' : points >= 4 ? 'Rimming out…' : 'Ice cold';
  return points >= 11 ? 'POSTERIZED!' : points >= 9 ? 'MONSTER SLAM!' : points >= 6 ? 'Flush!' : points >= 4 ? 'Barely in' : 'CLANK!';
}

/** A dunk at or below this total is shown as a miss off the rim (it still scores what was rolled). */
const DUNK_MISS = 3;

function Confetti() {
  return (
    <div className="confetti" aria-hidden="true">
      {Array.from({ length: 48 }, (_, i) => (
        <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 12) * 0.12}s`, background: ['#f2c14e', '#e4432f', '#2f7bea', '#1fa35b', '#ffffff'][i % 5] }} />
      ))}
    </div>
  );
}

function Token({ who, season, className }: { who: Contestant; season: number; className?: string }) {
  return (
    <span className={`token ${className ?? ''}`} style={who.team ? { borderColor: teamTheme(who.team, 'fba', season).primary } as CSSProperties : undefined}>
      {who.team ? <TeamMark team={who.team} season={season} size={44} silent /> : <b>{who.name.slice(0, 1)}</b>}
    </span>
  );
}

/** The champion, with confetti. */
export function Champion({ contest, who, season }: { contest: Contest; who: Contestant; season: number }) {
  return (
    <div className="stage champion">
      {motionAllowed() && <Confetti />}
      <span className="trophy" aria-hidden="true">🏆</span>
      <Token who={who} season={season} className="big" />
      <p>{who.name} wins the {contest === '5pt' ? '5pt' : 'dunk'} contest!</p>
    </div>
  );
}

/**
 * One roll acted out: two dice tumble and settle, then the shooter fires the rack or the dunker goes to the rim.
 * `onLanded` is called when it is over. Mount with a new key for each roll.
 */
function Roll({ contest, dice, who, season, rolling, onLanded }: { contest: Contest; dice: Dice; who: Contestant; season: number; rolling: boolean; onLanded: () => void }) {
  const [animate] = useState(() => rolling && motionAllowed());
  const [phase, setPhase] = useState<'dice' | 'action' | 'over'>(animate ? 'dice' : 'over');
  const done = useRef(onLanded);
  done.current = onLanded;
  useEffect(() => {
    if (!animate) return;
    const act = setTimeout(() => setPhase('action'), DICE_MS);
    const end = setTimeout(() => { setPhase('over'); done.current(); }, DICE_MS + ACTION_MS);
    return () => { clearTimeout(act); clearTimeout(end); };
  }, [animate]);
  const points = total(dice);
  const moving = phase === 'action';
  const miss = contest === 'dunk' && points <= DUNK_MISS;
  return (
    <div className={`stage ${contest === '5pt' ? 'five' : 'dunk'} phase-${phase}${points >= 9 ? ' hot' : ''}`}>
      <p className="stage-name">{who.name}</p>
      <div className="hoop" aria-hidden="true"><span className="board" /><span className="rim" /><span className="net" /></div>
      {contest === '5pt' ? (
        <>
          <span className="shooter"><Token who={who} season={season} /></span>
          {Array.from({ length: RACK }, (_, i) => (
            <span key={i} aria-hidden="true" className={`ball${i === RACK - 1 ? ' money' : ''}${moving ? (i < makes(points) ? ' made' : ' missed') : ''}${phase === 'over' ? ' gone' : ''}`}
              style={{ animationDelay: `${i * 130}ms`, '--rack': i } as CSSProperties} />
          ))}
        </>
      ) : (
        <span className={`dunker${moving ? (miss ? ' missing' : ' dunking') : ''}${phase === 'over' ? ' landed' : ''}`}>
          <Token who={who} season={season} />
          <span className="ball held" aria-hidden="true" />
        </span>
      )}
      <div className="stage-dice">
        <Die3D value={dice[0]} rolling={phase === 'dice'} />
        <Die3D value={dice[1]} rolling={phase === 'dice'} delay={90} />
      </div>
      {phase !== 'dice' && <p className="stage-score" key={phase}><b>+{points}</b> <span>{shout(contest, points)}</span></p>}
      {moving && points >= 11 && <Confetti />}
    </div>
  );
}

export function ContestStage({ contest, season, roll, rolling, at, onLanded, champion }: {
  contest: Contest; season: number;
  /** The newest roll shown, with who made it; none before the first roll. */
  roll?: { dice: Dice; who: Contestant };
  rolling: boolean; at: number; onLanded: () => void;
  /** Set once everything has been shown. */
  champion?: Contestant;
}) {
  if (champion) return <Champion contest={contest} who={champion} season={season} />;
  if (!roll) {
    return (
      <div className={`stage ${contest === '5pt' ? 'five' : 'dunk'} waiting`}>
        <div className="hoop" aria-hidden="true"><span className="board" /><span className="rim" /><span className="net" /></div>
        <p className="stage-name">{contest === '5pt' ? 'Racks are loaded' : 'The rim is waiting'}: roll the dice!</p>
      </div>
    );
  }
  return <Roll key={at} contest={contest} dice={roll.dice} who={roll.who} season={season} rolling={rolling} onLanded={onLanded} />;
}
