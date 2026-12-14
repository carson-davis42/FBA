import { type CSSProperties, useId, useState } from 'react';
import type { Team } from '../../engine/shared/types';
import { TeamMark } from '../components/TeamMark';
import { motionAllowed } from './DiceReveal';
import './coinFlip.css';

export interface CoinSide {
  /** The captain struck on this side. */
  name: string;
  team: Team | undefined;
}

/** Full turns before the coin settles. */
const TURNS = 7;
/** Discs stacked between the two faces, so the coin has an edge when it is side on. */
const RIM = Array.from({ length: 11 }, (_, i) => i - 5);

function Face({ side, season, back }: { side: CoinSide; season: number; back?: boolean }) {
  const id = useId();
  // Long names shrink to stay on the upper arc.
  const size = Math.min(17, Math.floor(280 / Math.max(side.name.length, 1)) + 1);
  return (
    <div className={`coin-face${back ? ' back' : ''}`}>
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <defs>
          <path id={`${id}top`} d="M 24 100 A 76 76 0 0 1 176 100" />
          <path id={`${id}bottom`} d="M 18 100 A 82 82 0 0 0 182 100" />
        </defs>
        <circle className="coin-ring" cx="100" cy="100" r="92" />
        <circle className="coin-ring thin" cx="100" cy="100" r="62" />
        <text className="coin-engraved" fontSize={size}><textPath href={`#${id}top`} startOffset="50%">{side.name.toUpperCase()}</textPath></text>
        <text className="coin-engraved" fontSize="11"><textPath href={`#${id}bottom`} startOffset="50%">{(side.team?.name ?? '★ ★ ★').toUpperCase()}</textPath></text>
      </svg>
      <span className="coin-logo">{side.team ? <TeamMark team={side.team} season={season} size={96} silent /> : '★'}</span>
    </div>
  );
}

/**
 * A coin with a captain (and their team's logo) on each side, tossed and spinning until `winner`'s side faces up.
 * With reduced motion it is simply shown already landed.
 */
export function CoinFlip({ sides, winner, season, onDone }: { sides: [CoinSide, CoinSide]; winner: 0 | 1; season: number; onDone: () => void }) {
  const [animate] = useState(motionAllowed);
  const [landed, setLanded] = useState(!animate);
  const spin = { '--coin-end': `${TURNS * 360 + winner * 180}deg` } as CSSProperties;
  return (
    <div className="coin-stage">
      <div className={`coin-toss${animate ? ' flipping' : ''}`}>
        <div className={`coin${animate ? ' flipping' : ''}`} style={spin} role="img" aria-label={`Coin with ${sides[0].name} on one side and ${sides[1].name} on the other`}
          onAnimationEnd={e => e.target === e.currentTarget && setLanded(true)}>
          {RIM.map(z => <div key={z} className="coin-rim" style={{ transform: `translateZ(${z}px)` }} />)}
          <Face side={sides[0]} season={season} />
          <Face side={sides[1]} season={season} back />
        </div>
      </div>
      <p className="coin-result" role="status">{landed ? `${sides[winner].name} wins the flip and picks first!` : 'The coin is in the air…'}</p>
      <button className={landed ? 'btn primary' : 'btn'} onClick={onDone}>{landed ? 'Start drafting' : 'Skip'}</button>
    </div>
  );
}
