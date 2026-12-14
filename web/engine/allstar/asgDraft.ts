import { randInt, type Rng } from '../d2/random';
import { POSITIONS } from '../roster/rules';
import type { AllStarFile, Position } from '../shared/types';
import { allStarFail, type AllStarResult, type FbaPlayer } from './common';

export const ASG_PICKS = 26;

export function startAsgDraft(doc: AllStarFile, rng: Rng): AllStarResult {
  if (!doc.selections) return allStarFail(['Save the selections first']);
  if (doc.asgDraft) return allStarFail(['The All-Star draft has already started']);
  const first = randInt(rng, 0, 1) as 0 | 1;
  return { ok: true, doc: { ...doc, asgDraft: { first, snake: true, picks: [] } }, label: 'Start All-Star draft (coin flip)' };
}

/** Who makes pick k: the captains alternate, or (a snake draft) reverse every round: A B B A A B B A … */
const teamOfPick = (first: 0 | 1, k: number, snake = false): 0 | 1 =>
  ((first + (snake ? (k % 2) ^ (Math.floor(k / 2) % 2) : k)) % 2) as 0 | 1;

/** Each team's members in draft order: its captain first, then its picks. */
export function asgTeams(doc: AllStarFile): [string[], string[]] {
  const captains = doc.selections?.captains ?? [];
  const teams: [string[], string[]] = [captains[0] ? [captains[0]] : [], captains[1] ? [captains[1]] : []];
  const d = doc.asgDraft;
  d?.picks.forEach((id, k) => teams[teamOfPick(d.first, k, d.snake)].push(id));
  return teams;
}

export function asgOnClock(doc: AllStarFile): 0 | 1 | null {
  const d = doc.asgDraft;
  if (!d || d.picks.length >= ASG_PICKS) return null;
  return teamOfPick(d.first, d.picks.length, d.snake);
}

/** Positions a team must still fill with its first 4 picks so captain + those picks are one per position. */
export function asgNeeds(doc: AllStarFile, team: 0 | 1, list: FbaPlayer[]): Position[] {
  const members = asgTeams(doc)[team];
  if (members.length >= 5) return [];
  const have = new Set(members.map(id => list.find(p => p.playerId === id)?.position));
  return POSITIONS.filter(p => !have.has(p));
}

export interface PositionCap { position: Position; /** Players this team has there. */ have: number; /** The most it may end up with. */ max: number; }

/**
 * A team's count and cap at each position: the All-Stars at a position are split evenly between the two teams. When there is an odd number,
 * one team gets the extra player; with several odd positions each team takes half of the extras, so both can still fill 14 spots.
 */
export function asgPositionCaps(doc: AllStarFile, team: 0 | 1, list: FbaPlayer[]): PositionCap[] {
  const position = new Map(list.map(p => [p.playerId, p.position]));
  const all = new Set([...(doc.selections?.allStars ?? []), ...(doc.selections?.captains ?? [])]);
  const mine = asgTeams(doc)[team];
  const counts = POSITIONS.map(pos => ({
    position: pos, total: [...all].filter(id => position.get(id) === pos).length, have: mine.filter(id => position.get(id) === pos).length,
  }));
  const extras = Math.floor(counts.filter(c => c.total % 2 === 1).length / 2);
  const taken = counts.filter(c => c.total % 2 === 1 && c.have > Math.floor(c.total / 2)).length;
  return counts.map(({ position: pos, total, have }) => {
    const half = Math.floor(total / 2);
    const extra = total % 2 === 1 && (have > half || taken < extras);
    return { position: pos, have, max: half + (extra ? 1 : 0) };
  });
}

export function asgAvailable(doc: AllStarFile, list: FbaPlayer[]): FbaPlayer[] {
  const team = asgOnClock(doc);
  if (team === null || !doc.selections) return [];
  const taken = new Set([...doc.selections.captains, ...(doc.asgDraft?.picks ?? [])]);
  const needs = asgNeeds(doc, team, list);
  const open = new Set(asgPositionCaps(doc, team, list).filter(c => c.have < c.max).map(c => c.position));
  const eligible = doc.selections.allStars
    .filter(id => !taken.has(id))
    .map(id => list.find(p => p.playerId === id)!)
    .filter(p => p && (needs.length === 0 || needs.includes(p.position)));
  const underCap = eligible.filter(p => open.has(p.position));
  // A draft begun before the caps could leave a team with nobody under them; it may then take anyone, so it can finish.
  return (underCap.length ? underCap : eligible)
    .sort((a, b) => b.rating - a.rating || a.name.localeCompare(b.name));
}

export function asgPick(doc: AllStarFile, playerId: string, list: FbaPlayer[]): AllStarResult {
  if (asgOnClock(doc) === null) return allStarFail(['The All-Star draft is not open']);
  if (!asgAvailable(doc, list).some(p => p.playerId === playerId)) {
    return allStarFail(["That player can't be picked now (already taken, not an All-Star, the team still needs a starter at another position, or it is full at that position)"]);
  }
  const d = doc.asgDraft!;
  return { ok: true, doc: { ...doc, asgDraft: { ...d, picks: [...d.picks, playerId] } }, label: `All-Star draft pick ${d.picks.length + 1}` };
}
