import { beforeAll, describe, expect, it } from 'vitest';
import { mulberry32 } from '../../engine/d2/random';
import { playConfRound, regularRanking, startConfTournaments } from '../../engine/jc/confTourney';
import { jcStandings } from '../../engine/jc/standings';
import type { JcResult, JcState } from '../../engine/jc/state';
import { jcPlayedFixture } from '../../engine/jc/testFixtures';
import { overallRecords } from './overall';

const must = (r: JcResult): JcState => {
  if (!r.ok) throw new Error(r.problems.join('; '));
  return r.state;
};

const table = (s: JcState) => jcStandings({ teams: s.teams, games: s.results?.games ?? [], ranking: regularRanking(s), drawKeys: s.schedule!.drawKeys })
  .flatMap(t => t.rows.map(r => `${t.conference} ${r.teamId} ${r.w}-${r.l} ${r.confW}-${r.confL}`));

let started: JcState;
let afterRound: JcState;
beforeAll(() => {
  started = must(startConfTournaments(jcPlayedFixture()));
  afterRound = must(playConfRound(started, mulberry32(3)));
}, 300000);

describe('overall records', () => {
  it('counts a conference tournament game towards the two teams\' records', () => {
    const g = afterRound.postseason!.conf.flatMap(b => b.games).find(x => x.result)!.result!;
    const [winner, loser] = g.homePts > g.awayPts ? [g.home, g.away] : [g.away, g.home];
    const before = overallRecords(started);
    const now = overallRecords(afterRound);
    const split = (s: string) => s.split('-').map(Number);
    const [bw, bl] = split(before.get(winner)!);
    expect(now.get(winner)).toBe(`${bw + 1}-${bl}`);
    const [lw, ll] = split(before.get(loser)!);
    expect(now.get(loser)).toBe(`${lw}-${ll + 1}`);
  });

  it('leaves the regular-season standings alone', () => {
    expect(table(afterRound)).toEqual(table(started));
  });
});
