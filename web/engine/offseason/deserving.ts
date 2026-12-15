import { awardTotalsAll, liveCareer, type Career } from '../history/career'
import type { AwardCountsFile, AwardKey, HallOfFameFile, HofCard, PlayerBio, SummaryFile } from '../shared/types'
import type { Candidate } from './hallOfFame'

/** Points per honour a player earned for himself. Bigger prizes weigh more; the exact weights are a judgement call. */
export const PERSONAL_POINTS: Partial<Record<AwardKey, number>> = {
  MVP: 10, FINALS_MVP: 8, DPOY: 6, PPK: 5, LP: 5, MC: 5, ALL_FBA_1: 5, ALL_FBA_2: 3, ROTY: 3, MIP: 2, ALL_STAR: 2, ASG_MVP: 2,
  YOUNG_STAR: 1, YSG_MVP: 1, FIVE_POINT: 1, DUNK: 1,
}
/** Points per honour that belongs to the team he was on. */
export const TEAM_POINTS: Partial<Record<AwardKey, number>> = { CHAMPION: 5, CONF_CHAMPION: 2, CSHIP_APP: 2 }

/**
 * The first season each personal honour could be won, from the season records (the first season any winner is recorded) and the rule
 * changes (Young-Star S60, MIP S73). A player is not marked down for honours that did not exist in his time: see `eraFactor`.
 */
export const AWARD_FIRST_SEASON: Partial<Record<AwardKey, number>> = {
  MVP: 1, FINALS_MVP: 1, ROTY: 25, ALL_FBA_1: 48, ALL_FBA_2: 48, ASG_MVP: 48, ALL_STAR: 48,
  DPOY: 57, PPK: 57, LP: 57, MC: 57, FIVE_POINT: 59, DUNK: 59, YOUNG_STAR: 60, YSG_MVP: 60, MIP: 73,
}
const PERSONAL_TOTAL = Object.values(PERSONAL_POINTS).reduce((t, p) => t + (p ?? 0), 0)
/** Even the thinnest era keeps at least this share, so one old MVP is not multiplied without limit. */
export const MIN_AVAILABILITY = 0.25

/** The share (0 to 1) of all personal honour points that could be won in a season. */
export function availability(season: number): number {
  let open = 0
  for (const [k, p] of Object.entries(PERSONAL_POINTS)) if ((AWARD_FIRST_SEASON[k as AwardKey] ?? 1) <= season) open += p ?? 0
  return Math.max(MIN_AVAILABILITY, open / PERSONAL_TOTAL)
}

/** How much of the honours were on offer over these seasons (1 for a player whose whole career had every honour, less for earlier eras). */
export function eraFactor(seasons: number[]): number {
  return seasons.length === 0 ? 1 : seasons.reduce((t, s) => t + availability(s), 0) / seasons.length
}

/** `personal` is era-adjusted (`raw` divided by the era factor), so a player from before the All-Star game or the DPOY award is not at a disadvantage. */
export interface Deserving { personal: number; raw: number; era: number; team: number; seasons: number }

/** Each season spent in the FBA by the career's FBA stints (a "pres." stint counts to the retirement season). */
export function fbaSeasonList(career: Career, retiredSeason: number): number[] {
  const out: number[] = []
  for (const s of career.stints) {
    if (s.kind !== 'fba') continue
    const ranges = s.range.split(';').map(r => r.trim())
    for (const r of ranges) {
      const m = /^(?:S(\d+)|FFL)(?:\s*-\s*(?:S(\d+)|pres\.))?$/.exec(r)
      if (!m || m[1] === undefined) continue
      const from = Number(m[1])
      const to = /-\s*pres\./.test(r) ? retiredSeason : m[2] !== undefined ? Number(m[2]) : from
      for (let s = from; s <= to; s++) out.push(s)
    }
  }
  return out
}

export const fbaSeasons = (career: Career, retiredSeason: number): number => fbaSeasonList(career, retiredSeason).length

export function deserving(totals: Partial<Record<AwardKey, number>>, career: Career, retiredSeason: number): Deserving {
  const sum = (points: Partial<Record<AwardKey, number>>) => Object.entries(points).reduce((t, [k, p]) => t + (totals[k as AwardKey] ?? 0) * (p ?? 0), 0)
  const list = fbaSeasonList(career, retiredSeason)
  const raw = sum(PERSONAL_POINTS)
  const era = eraFactor(list)
  return { personal: Math.round((raw / era) * 10) / 10, raw, era, team: sum(TEAM_POINTS), seasons: list.length }
}

export interface RankedCandidate { candidate: Candidate; score: Deserving }

/**
 * Candidates from most to least deserving: personal awards first, then team awards, then seasons in the FBA. Equal on all three keeps the
 * order they came in (newest retirement first, then name).
 */
export function rankCandidates(
  list: Candidate[], baseline: AwardCountsFile | null, summaries: SummaryFile[], bioOf: (playerId: string) => PlayerBio | null, hof: HallOfFameFile | null,
): RankedCandidate[] {
  const totals = awardTotalsAll(baseline, summaries)
  const ranked = list.map(candidate => ({
    candidate,
    score: deserving(totals.get(candidate.playerId) ?? {}, liveCareer(bioOf(candidate.playerId), candidate.playerId, summaries, hof), candidate.retired.season),
  }))
  return ranked
    .map((r, i) => ({ r, i }))
    .sort((a, b) => b.r.score.personal - a.r.score.personal || b.r.score.team - a.r.score.team || b.r.score.seasons - a.r.score.seasons || a.i - b.i)
    .map(x => x.r)
}

export interface RankedNominee { card: HofCard; /** Position in the nominee list as stored (what the edit, remove and induct moves take). */ index: number; rank: number; score: Deserving | null }

/**
 * The nominees from most to least deserving, by the same measure as the candidates. A nominee with no linked player has nothing to
 * measure and ranks last, in the order added. Ranks follow the list as it stands, so adding a nominee re-ranks everyone.
 */
export function rankNominees(
  nominees: HofCard[], baseline: AwardCountsFile | null, summaries: SummaryFile[], bioOf: (playerId: string) => PlayerBio | null, hof: HallOfFameFile | null, currentSeason: number,
  /** Finds the player for a card with no id (by his unique name); defaults to none. */ resolve: (card: HofCard) => string | null = c => c.playerId,
): RankedNominee[] {
  const totals = awardTotalsAll(baseline, summaries)
  const scored = nominees.map((card, index) => {
    const retired = /^S(\d+)$/.exec(card.retiredSeason.trim())
    const id = card.playerId ?? resolve(card)
    const score = id
      ? deserving(totals.get(id) ?? {}, liveCareer(bioOf(id), id, summaries, hof), retired ? Number(retired[1]) : currentSeason)
      : null
    return { card, index, score }
  })
  const key = (r: { score: Deserving | null }) => (r.score ? [r.score.personal, r.score.team, r.score.seasons] : [-1, -1, -1])
  return scored
    .sort((a, b) => { const x = key(a), y = key(b); return y[0] - x[0] || y[1] - x[1] || y[2] - x[2] || a.index - b.index })
    .map((r, i) => ({ ...r, rank: i + 1 }))
}
