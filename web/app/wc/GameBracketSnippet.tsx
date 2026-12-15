import { Link } from 'react-router-dom';
import type { KnockoutGame, KnockoutRound, Team, WorldCupFile } from '../../engine/shared/types';
import { TeamMark } from '../components/TeamMark';
import { teamTheme, teamVars } from '../components/teamColors';
import { bracketSpots } from './BracketReveal';

const ORDER: KnockoutRound[] = ['R32', 'R16', 'QF', 'SF', 'F'];
const ROUND_LABEL: Record<KnockoutRound, string> = { R32: 'Round of 32', R16: 'Round of 16', QF: 'Quarter-final', SF: 'Semi-final', F: 'Final' };

/** The knockout slots around one game: the game and the other game feeding the same next slot, plus that next slot. For the Final, the two semi-finals feeding it. */
export function bracketAround(wc: WorldCupFile, slotId: string): { pair: KnockoutGame[]; target: KnockoutGame; current: string } | null {
  const slot = wc.knockout.find(k => k.id === slotId);
  if (!slot) return null;
  const find = (id: string) => wc.knockout.find(k => k.id === id);
  const at = ORDER.indexOf(slot.round);
  const no = Number(slotId.split('-')[1]);
  if (slot.round === 'F') {
    const pair = [find('SF-1'), find('SF-2')].filter((k): k is KnockoutGame => !!k);
    return { pair, target: slot, current: slot.id };
  }
  const sibling = find(`${slot.round}-${no % 2 === 1 ? no + 1 : no - 1}`);
  const target = find(`${ORDER[at + 1]}-${Math.ceil(no / 2)}`);
  if (!sibling || !target) return null;
  return { pair: no % 2 === 1 ? [slot, sibling] : [sibling, slot], target, current: slot.id };
}

/** A small bracket for a knockout game's page, laid out like a broadcast graphic: the two games that feed a slot on the left, the slot their winners meet in on the right. */
export function GameBracketSnippet({ wc, teams, season, slotId }: { wc: WorldCupFile; teams: Team[]; season: number; slotId: string }) {
  const around = bracketAround(wc, slotId);
  if (!around) return null;
  const byId = new Map(teams.map(t => [t.teamId, t]));
  const seeds = new Map(bracketSpots(wc).map(sp => [sp.teamId, sp.seed]));
  const abbr = (id: string) => byId.get(id)?.abbr ?? id;
  const { pair, target, current } = around;

  const winnerOf = (g: KnockoutGame): string | null => (g.game ? (g.game.homePts > g.game.awayPts ? g.game.home : g.game.away) : null);
  /** What a side of the next slot says before its team is known: the game that feeds it. */
  const feeder = (g: KnockoutGame): string => (g.home && g.away ? `Winner of ${abbr(g.home)} vs ${abbr(g.away)}` : `Winner of ${g.id}`);

  const row = (g: KnockoutGame, which: 'home' | 'away', from?: KnockoutGame) => {
    const id = g[which];
    const team = id ? byId.get(id) : undefined;
    const score = g.game ? g.game[which === 'home' ? 'homePts' : 'awayPts'] : null;
    const won = !!id && winnerOf(g) === id;
    return team && id ? (
      <div className="bk-row" style={teamVars(teamTheme(team, 'fbawc', season))}>
        <span className="bk-seed">{seeds.get(id) ?? ''}</span>
        <TeamMark team={team} season={season} size={20} decorative />
        <span className="bk-name">{team.name}</span>
        {score !== null && <span className={`bk-score${won ? ' won' : ''}`}>{score}</span>}
      </div>
    ) : (
      <div className="bk-row bk-empty"><span className="bk-wait">{from ? feeder(from) : 'To be decided'}</span></div>
    );
  };
  const status = (g: KnockoutGame): string => (g.game ? (g.game.ot ? 'Final · OT' : 'Final') : g.home && g.away ? 'To play' : 'To be decided');
  const card = (g: KnockoutGame, feeders?: KnockoutGame[]) => (
    <div key={g.id} className={`bk-card${g.id === current ? ' bk-here' : ''}`} aria-label={g.id}>
      <div className="bk-head">{status(g)}</div>
      {row(g, 'home', feeders?.[0])}
      {row(g, 'away', feeders?.[1])}
      <div className="bk-foot">
        {ROUND_LABEL[g.round]}{g.id === current ? ' · this game' : ''}
        {g.game && <> · <Link to={`/league/fbawc/game/${g.game.gameNo}`}>Box score</Link></>}
      </div>
    </div>
  );

  return (
    <section className="wc-snippet" aria-label="Bracket">
      <div className="bk-grid">
        <div className="bk-pair">{pair.map(g => card(g))}</div>
        <div className="bk-join" aria-hidden="true"><i /></div>
        <div className="bk-target">{card(target, pair)}</div>
      </div>
    </section>
  );
}
