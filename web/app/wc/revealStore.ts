/**
 * The bracket is saved when the groups finish, then shown one spot at a time. This remembers, in this browser, how many spots have been
 * shown, so closing the app part way through resumes there instead of giving the bracket away. No entry means there is nothing to reveal.
 */
const KEY = (season: number): string => `fba.wc.reveal.S${season}`;

/** How many of the 32 spots have been shown, or null when no reveal is under way. */
export function loadBracketReveal(season: number): number | null {
  try {
    const n = JSON.parse(localStorage.getItem(KEY(season)) ?? 'null') as number | null;
    return typeof n === 'number' && n >= 0 ? n : null;
  } catch {
    return null;
  }
}

export function saveBracketReveal(season: number, n: number): void {
  try { localStorage.setItem(KEY(season), JSON.stringify(n)); } catch { /* storage unavailable: the bracket just shows in full after a reload */ }
}

/** Forgets the reveal once the bracket has been entered. */
export function clearBracketReveal(season: number): void {
  try { localStorage.removeItem(KEY(season)); } catch { /* nothing to forget */ }
}
