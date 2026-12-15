import { clearReveal, loadReveal, saveReveal } from '../components/revealProgress';

const KEY = (season: number): string => `fba.wc.reveal.S${season}`;

/** How many of the 32 spots have been shown, or null when no reveal is under way. */
export const loadBracketReveal = (season: number): number | null => loadReveal(KEY(season));
export const saveBracketReveal = (season: number, n: number): void => saveReveal(KEY(season), n);
/** Forgets the reveal once the bracket has been entered. */
export const clearBracketReveal = (season: number): void => clearReveal(KEY(season));
