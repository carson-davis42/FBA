/**
 * Bracket reveals show a saved bracket one spot at a time. This remembers, in this browser, how many spots have been shown, so closing
 * the app part way through resumes there instead of giving the bracket away. No entry means there is nothing to reveal.
 */
export function loadReveal(key: string): number | null {
  try {
    const n = JSON.parse(localStorage.getItem(key) ?? 'null') as number | null;
    return typeof n === 'number' && n >= 0 ? n : null;
  } catch {
    return null;
  }
}

export function saveReveal(key: string, n: number): void {
  try { localStorage.setItem(key, JSON.stringify(n)); } catch { /* storage unavailable: the bracket just shows in full after a reload */ }
}

export function clearReveal(key: string): void {
  try { localStorage.removeItem(key); } catch { /* nothing to forget */ }
}
