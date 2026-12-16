import type { KnockoutGame, KnockoutRound, Team, WorldCupFile } from '../../engine/shared/types';
import { BroadcastBracket, feederText, type BkCard } from '../components/BroadcastBracket';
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

/** A small bracket for a knockout game's page: where this game sits, who the other game is, and the slot the winners meet in. */
export function GameBracketSnippet({ wc, teams, season, slotId }: { wc: WorldCupFile; teams: Team[]; season: number; slotId: string }) {
  const around = bracketAround(wc, slotId);
  if (!around) return null;
  const byId = new Map(teams.map(t => [t.teamId, t]));
  const seeds = new Map(bracketSpots(wc).map(sp => [sp.teamId, sp.seed]));
  const nameOf = (id: string) => byId.get(id)?.name ?? id;
  const { pair, target, current } = around;

  const winnerOf = (g: KnockoutGame): string | null => (g.game ? (g.game.homePts > g.game.awayPts ? g.game.home : g.game.away) : null);
  const card = (g: KnockoutGame, feeders?: KnockoutGame[]): BkCard => ({
    id: g.id,
    head: g.game ? (g.game.ot ? 'Final · OT' : 'Final') : g.home && g.away ? 'To play' : 'To be decided',
    sides: (['home', 'away'] as const).map((which, i) => {
      const id = g[which];
      const from = feeders?.[i];
      return {
        teamId: id, seed: id ? seeds.get(id) ?? '' : '',
        score: g.game ? g.game[which === 'home' ? 'homePts' : 'awayPts'] : null,
        won: !!id && winnerOf(g) === id,
        wait: from ? feederText(from.home, from.away, nameOf, from.id) : undefined,
      };
    }) as BkCard['sides'],
    foot: ROUND_LABEL[g.round], here: g.id === current,
    link: g.game ? { label: 'Box score', to: `/league/fbawc/game/${g.game.gameNo}` } : undefined,
  });
  return <BroadcastBracket pair={pair.map(g => card(g))} target={card(target, pair)} teams={byId} season={season} league="fbawc" />;
}
