import { Link } from 'react-router-dom';
import type { KnockoutGame, KnockoutRound, Team, WorldCupFile } from '../../engine/shared/types';
import { TeamName } from '../components/TeamName';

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

/** A small bracket for a knockout game's page: where this game sits, who the other game is, and the slot the winners meet in. */
export function GameBracketSnippet({ wc, teams, season, slotId }: { wc: WorldCupFile; teams: Team[]; season: number; slotId: string }) {
  const around = bracketAround(wc, slotId);
  if (!around) return null;
  const byId = new Map(teams.map(t => [t.teamId, t]));
  const abbr = (id: string) => byId.get(id)?.abbr ?? id;
  const { pair, target, current } = around;

  const name = (id: string) => { const t = byId.get(id); return t ? <TeamName team={t} season={season} variant="abbr" size={16} /> : <span>{id}</span>; };
  const winnerOf = (g: KnockoutGame): string | null => (g.game ? (g.game.homePts > g.game.awayPts ? g.game.home : g.game.away) : null);
  /** What a side of the next slot says before its team is known: the game that feeds it. */
  const feeder = (g: KnockoutGame): string => (g.home && g.away ? `Winner of ${abbr(g.home)} vs ${abbr(g.away)}` : `Winner of ${g.id}`);

  const card = (g: KnockoutGame, side: (which: 'home' | 'away') => React.ReactNode, here: boolean) => (
    <div className={`card wc-match wc-snip-match${here ? ' wc-snip-here' : ''}`} aria-label={g.id}>
      <span className="wc-snip-round">{ROUND_LABEL[g.round]}{here ? ' · this game' : ''}</span>
      {side('home')}
      {side('away')}
      {g.game && <Link className="wc-glink" to={`/league/fbawc/game/${g.game.gameNo}`}>Box score</Link>}
    </div>
  );
  const played = (g: KnockoutGame) => (which: 'home' | 'away') => {
    const id = g[which];
    const won = !!g.game && !!id && winnerOf(g) === id;
    return (
      <div className={`wc-side${won ? ' wc-winner' : ''}`}>
        {id ? name(id) : <span className="muted">TBD</span>}
        <span className="wc-score">{g.game ? g.game[which === 'home' ? 'homePts' : 'awayPts'] : ''}</span>
      </div>
    );
  };
  // The next slot: its home is fed by the first game of the pair, its away by the second.
  const targetSide = (which: 'home' | 'away') => {
    const id = target[which];
    const from = pair[which === 'home' ? 0 : 1];
    return (
      <div className="wc-side">
        {id ? name(id) : <span className="muted">{from ? feeder(from) : 'TBD'}</span>}
        <span className="wc-score">{target.game ? target.game[which === 'home' ? 'homePts' : 'awayPts'] : ''}</span>
      </div>
    );
  };

  return (
    <section className="card wc-snippet" aria-label="Bracket">
      <h3>Bracket</h3>
      <div className="wc-snip-grid">
        <div className="wc-snip-pair">{pair.map(g => <div key={g.id}>{card(g, played(g), g.id === current)}</div>)}</div>
        <div className="wc-snip-link" aria-hidden="true" />
        <div className="wc-snip-target">{card(target, targetSide, target.id === current)}</div>
      </div>
    </section>
  );
}
