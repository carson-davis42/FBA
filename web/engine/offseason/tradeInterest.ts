import type { DraftPick, Position, RosterEntry } from '../shared/types';
import { draftRoster } from './fbaDraft';

/** A team that would want to move up to the pick on the clock. */
export interface TradeSuitor {
  teamId: string;
  /** Its next pick: the one it would trade away. */
  slot: number;
  /** Positions it needs that a top prospect still on the board plays, best prospect first. */
  wants: { position: Position; prospectId: string }[];
}

/** How many of the best prospects left count as worth trading up for. */
export const TOP_PROSPECTS = 5;

/**
 * The teams that would trade up for the pick on the clock: teams picking later with an open position (the draft's own rule for a need) that one of the
 * best prospects left plays. The more of those positions, the keener the team; ties go to the team picking soonest. `remaining` is in rank order.
 */
export function tradeSuitors(
  picks: readonly DraftPick[], clockSlot: number, remaining: readonly { playerId: string; position: Position }[],
  rosters: Record<string, RosterEntry[]>, season: number,
): TradeSuitor[] {
  const top = remaining.slice(0, TOP_PROSPECTS);
  const out: TradeSuitor[] = [];
  for (const [teamId, entries] of Object.entries(rosters)) {
    const next = picks.filter(p => p.owner === teamId && !p.playerId && p.slot > clockSlot).map(p => p.slot).sort((a, b) => a - b)[0];
    if (next === undefined) continue;
    const needs = new Set(draftRoster(entries, season).filter(r => r.need).map(r => r.position));
    const wants: TradeSuitor['wants'] = [];
    for (const p of top) if (needs.has(p.position) && !wants.some(w => w.position === p.position)) wants.push({ position: p.position, prospectId: p.playerId });
    if (wants.length > 0) out.push({ teamId, slot: next, wants });
  }
  return out.sort((a, b) => b.wants.length - a.wants.length || a.slot - b.slot);
}
