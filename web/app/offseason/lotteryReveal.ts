/**
 * The lottery is drawn and saved in one go, then opened an envelope at a time. This remembers, in this browser, how many have been opened,
 * so closing the app part way through resumes there instead of giving the result away.
 */
import type { LotteryFile } from '../../engine/shared/types';
import { fingerprint } from '../allstar/revealStore';

const KEY = (season: number): string => `fba.lottery.reveal.S${season}`;

/** How many envelopes of this result have been opened, or null when it isn't part way through. */
export function loadLotteryReveal(doc: LotteryFile): number | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY(doc.season)) ?? 'null') as { fp?: string; n?: number } | null;
    return saved && saved.fp === fingerprint(doc) ? saved.n ?? 0 : null;
  } catch {
    return null;
  }
}

/** Saves the count, or forgets the lottery once every envelope is open. */
export function saveLotteryReveal(doc: LotteryFile, n: number): void {
  try {
    if (n >= doc.lottery.length) localStorage.removeItem(KEY(doc.season));
    else localStorage.setItem(KEY(doc.season), JSON.stringify({ fp: fingerprint(doc), n }));
  } catch { /* storage unavailable: the result just shows in full after a reload */ }
}
