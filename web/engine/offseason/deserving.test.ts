import { describe, expect, it } from 'vitest'
import { parseBio } from '../history/career'
import type { AwardCountsFile, HallOfFameFile, PlayerBio } from '../shared/types'
import { availability, deserving, eraFactor, fbaSeasons, rankCandidates, rankNominees } from './deserving'
import type { Candidate } from './hallOfFame'

const cand = (n: number, name: string, season = 70): Candidate => ({ playerId: `p0000${n}`, name, retired: { season, league: 'fba', teamId: 'BOS', position: 'PG' } as Candidate['retired'] })
const baseline = (counts: [number, string, number][]): AwardCountsFile => ({
  league: 'fba', throughSeason: 78, counts: counts.map(([n, key, count]) => ({ playerId: `p0000${n}`, key: key as never, count })),
})
const bios: Record<string, PlayerBio> = {}
const bio = (n: number, entries: string[]) => { bios[`p0000${n}`] = { playerId: `p0000${n}`, born: 'Born-S40', entries } as PlayerBio }
const bioOf = (id: string) => bios[id] ?? null
const hof = null as HallOfFameFile | null

describe('fbaSeasons', () => {
  it('counts FBA stints only, a pres. stint to the retirement season, and ";" ranges separately', () => {
    const c = parseBio({ born: 'Born-S40', entries: ['Duke-S60-S63', 'BOS-S64-S66', 'DEN-S67-pres.', 'ATL-S50-S51;S53'] })
    expect(fbaSeasons(c, 70)).toBe(3 + 4 + 2 + 1)
  })
})

describe('deserving', () => {
  it('weights awards by prestige and splits personal from team honours', () => {
    const c = parseBio({ born: 'Born-S40', entries: ['BOS-S60-S64'] })
    // S60-S64 had no MIP yet, so the personal points are scaled up a little (see eraFactor); the raw points are kept.
    const d = deserving({ MVP: 2, ALL_STAR: 3, CHAMPION: 1, CSHIP_APP: 1 }, c, 64)
    expect(d).toMatchObject({ raw: 2 * 10 + 3 * 2, team: 5 + 2, seasons: 5 })
    expect(d.personal).toBeGreaterThan(d.raw)
    expect(d.personal).toBeLessThan(d.raw * 1.2)
  })
})

describe('rankCandidates', () => {
  it('puts personal awards before team awards before length of career, and keeps the incoming order for exact ties', () => {
    bio(1, ['BOS-S50-S52']); bio(2, ['BOS-S40-S60']); bio(3, ['BOS-S50-S58']); bio(4, ['BOS-S50-S52']); bio(5, ['BOS-S50-S52'])
    const list = [cand(1, 'Champ'), cand(2, 'Iron Man'), cand(3, 'Star'), cand(4, 'Twin A'), cand(5, 'Twin B')]
    const ranked = rankCandidates(list, baseline([[3, 'MVP', 1], [1, 'CHAMPION', 4], [4, 'CHAMPION', 4], [5, 'CHAMPION', 4]]), [], bioOf, hof)
    // Star: personal 10. Champ, Twin A, Twin B: team 20, 3 seasons each (tie, original order). Iron Man: nothing but 21 seasons.
    expect(ranked.map(r => r.candidate.name)).toEqual(['Star', 'Champ', 'Twin A', 'Twin B', 'Iron Man'])
  })
  it('a long career with no honours ranks below a short career with one personal award', () => {
    bio(1, ['BOS-S30-S60']); bio(2, ['BOS-S58-S59'])
    const ranked = rankCandidates([cand(1, 'Long'), cand(2, 'Short')], baseline([[2, 'YOUNG_STAR', 1]]), [], bioOf, hof)
    expect(ranked.map(r => r.candidate.name)).toEqual(['Short', 'Long'])
  })
})

describe('era adjustment', () => {
  it('counts only the honours that existed: fewer early on, everything from S73', () => {
    expect(availability(73)).toBe(1)
    expect(availability(80)).toBe(1)
    expect(availability(58)).toBeLessThan(availability(73))
    expect(availability(10)).toBeLessThan(availability(58))
    expect(availability(10)).toBeGreaterThanOrEqual(0.25)
    expect(eraFactor([])).toBe(1)
    expect(eraFactor([10, 80])).toBeCloseTo((availability(10) + 1) / 2)
  })
  it('does not mark down a player from before the All-Star game and the other honours', () => {
    const early = parseBio({ born: 'Born-S10', entries: ['BOS-S20-S24'] })
    const late = parseBio({ born: 'Born-S60', entries: ['BOS-S74-S78'] })
    // One MVP each: the early player won the best prize on offer in his time, so he is not behind.
    expect(deserving({ MVP: 1 }, early, 24).personal).toBeGreaterThan(deserving({ MVP: 1 }, late, 78).personal)
    expect(deserving({ MVP: 1 }, late, 78).personal).toBe(10)
  })
})

describe('rankNominees', () => {
  const card = (n: number | null, name: string, retiredSeason = 'S78') => ({ name, playerId: n === null ? null : `p0000${n}`, retiredSeason, lines: [] })
  it('ranks nominees by deserving, keeps their stored index, puts unlinked cards last, and re-ranks when one is added', () => {
    bio(1, ['BOS-S70-S72']); bio(2, ['BOS-S74-S78']); bio(3, ['BOS-S74-S78'])
    const counts = baseline([[2, 'MVP', 1], [3, 'MVP', 2], [1, 'CHAMPION', 1]])
    const two = rankNominees([card(1, 'Ring'), card(2, 'One MVP'), card(null, 'Free Name')], counts, [], bioOf, hof, 80)
    expect(two.map(r => [r.card.name, r.index, r.rank])).toEqual([['One MVP', 1, 1], ['Ring', 0, 2], ['Free Name', 2, 3]])
    const three = rankNominees([card(1, 'Ring'), card(2, 'One MVP'), card(null, 'Free Name'), card(3, 'Two MVP')], counts, [], bioOf, hof, 80)
    expect(three.map(r => [r.card.name, r.rank])).toEqual([['Two MVP', 1], ['One MVP', 2], ['Ring', 3], ['Free Name', 4]])
    // A card with no id is ranked once its name finds exactly one player.
    const found = rankNominees([card(1, 'Ring'), card(null, 'Name Match')], counts, [], bioOf, hof, 80, c => (c.name === 'Name Match' ? 'p00003' : null))
    expect(found.map(r => r.card.name)).toEqual(['Name Match', 'Ring'])
  })
})
