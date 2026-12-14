/**
 * The All-Star events are rolled and saved in one go, then watched a piece at a time. This remembers, in this browser, how much has been
 * watched, so closing the app part way through resumes there instead of showing the finished result.
 */
import type { AllStarFile } from '../../engine/shared/types';

export type RevealEvent = '5pt' | 'dunk' | 'ysg' | 'asg';

export interface Progress {
  /** Rolls shown (the contests) or possessions shown (the All-Star Game). */
  n?: number;
  /** Young-Star tournament: the games played through, the one open, and the possessions shown in each. */
  done?: number[];
  open?: number | null;
  shown?: Record<number, number>;
}

/** In the order they are run. */
const EVENTS: { event: RevealEvent; step: 'fivePoint' | 'dunk' | 'ysg' | 'asg' }[] = [
  { event: '5pt', step: 'fivePoint' }, { event: 'dunk', step: 'dunk' }, { event: 'ysg', step: 'ysg' }, { event: 'asg', step: 'asg' },
];

const KEY = (season: number, event: RevealEvent): string => `fba.allstar.reveal.S${season}.${event}`;

/** A short code for a saved result (key order doesn't matter), so progress never carries over to a different roll. */
export function fingerprint(result: unknown): string {
  const stable = (v: unknown): string => (Array.isArray(v) ? `[${v.map(stable).join(',')}]`
    : v && typeof v === 'object' ? `{${Object.keys(v).sort().map(k => `${k}:${stable((v as Record<string, unknown>)[k])}`).join(',')}}` : String(v));
  let hash = 5381;
  for (const c of stable(result)) hash = ((hash * 33) ^ c.charCodeAt(0)) >>> 0;
  return hash.toString(36);
}

/** How far this result has been watched, or null when it isn't part way through being watched. */
export function loadReveal(season: number, event: RevealEvent, result: unknown): Progress | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY(season, event)) ?? 'null') as { fp?: string; progress?: Progress } | null;
    return saved && saved.fp === fingerprint(result) ? saved.progress ?? {} : null;
  } catch {
    return null;
  }
}

export function saveReveal(season: number, event: RevealEvent, result: unknown, progress: Progress): void {
  try {
    localStorage.setItem(KEY(season, event), JSON.stringify({ fp: fingerprint(result), progress }));
  } catch { /* storage unavailable: the result just shows in full after a reload */ }
}

export function clearReveal(season: number, event: RevealEvent): void {
  try { localStorage.removeItem(KEY(season, event)); } catch { /* nothing to clear */ }
}

/** The earliest event still being watched: the weekend stays on it until it has been seen through. */
export function watchingStep(season: number, doc: AllStarFile | null): (typeof EVENTS)[number]['step'] | null {
  const hit = EVENTS.find(e => {
    const result = doc?.[e.step];
    return !!result && loadReveal(season, e.event, result) !== null;
  });
  return hit?.step ?? null;
}
