import type { CSSProperties } from 'react';

/** Which of the nine cells of a face hold a pip, for 1 to 6. */
const PIPS = [[4], [2, 6], [2, 4, 6], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
/** The cube's faces (front 1, top 2, right 3, left 4, bottom 5, back 6) and the turn that brings each value to the front. */
const FACES: { value: number; place: string }[] = [
  { value: 1, place: 'rotateY(0deg)' }, { value: 2, place: 'rotateX(90deg)' }, { value: 3, place: 'rotateY(90deg)' },
  { value: 4, place: 'rotateY(-90deg)' }, { value: 5, place: 'rotateX(-90deg)' }, { value: 6, place: 'rotateY(180deg)' },
];
const UP: Record<number, [number, number]> = { 1: [0, 0], 2: [-90, 0], 3: [0, -90], 4: [0, 90], 5: [90, 0], 6: [0, 180] };

/** A die with pips, showing `value`; `rolling` sends it tumbling through several turns before it settles there. */
export function Die3D({ value, rolling, delay = 0 }: { value: number; rolling: boolean; delay?: number }) {
  const [x, y] = UP[value];
  const style = { '--x': `${x}deg`, '--y': `${y}deg`, animationDelay: `${delay}ms` } as CSSProperties;
  return (
    <span className={`die-drop${rolling ? ' rolling' : ''}`} style={{ animationDelay: `${delay}ms` }} role="img" aria-label={`Die showing ${value}`}>
      <span className={`die${rolling ? ' rolling' : ''}`} style={style}>
        {FACES.map(f => (
          <span key={f.value} className="die-face" style={{ transform: `${f.place} translateZ(var(--half))` }}>
            {Array.from({ length: 9 }, (_, i) => <i key={i} className={PIPS[f.value - 1].includes(i) ? 'pip' : undefined} />)}
          </span>
        ))}
      </span>
    </span>
  );
}
