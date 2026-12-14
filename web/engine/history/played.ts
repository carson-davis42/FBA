import type { BracketGame, GameResult, JcPostseasonFile, WorldCupFile } from '../shared/types';
import { pastBracketGames } from '../jc/postseason';

/** One player's totals over some games for one team. The shooting and defence totals stay null when no game recorded them. */
export interface SeriesLine { playerId: string; gp: number; pts: number; att: number | null; def: number | null; stops: number | null; allowed: number | null }

const add = (a: number | null, b: number | undefined): number | null => (b === undefined ? a : (a ?? 0) + b);

/** The box score lines of `teamId` over `games`, added up per player, top scorer first. */
export function teamTotals(games: GameResult[], teamId: string): SeriesLine[] {
  const by = new Map<string, SeriesLine>();
  for (const g of games) {
    const lines = g.home === teamId ? g.box?.home : g.away === teamId ? g.box?.away : undefined;
    for (const l of lines ?? []) {
      const t = by.get(l.playerId) ?? { playerId: l.playerId, gp: 0, pts: 0, att: null, def: null, stops: null, allowed: null };
      by.set(l.playerId, { ...t, gp: t.gp + 1, pts: t.pts + l.pts, att: add(t.att, l.att), def: add(t.def, l.def), stops: add(t.stops, l.stops), allowed: add(t.allowed, l.allowed) });
    }
  }
  return [...by.values()].sort((a, b) => b.pts - a.pts);
}

/** A college tournament game by game number: conference tournaments, the NIT and March Madness. */
export function jcGameByNo(ps: JcPostseasonFile, gameNo: number): { result: GameResult; bracket: NonNullable<JcPostseasonFile['mm']>; game: BracketGame } | null {
  for (const bracket of [...ps.conf, ps.nit, ps.mm]) {
    const game = bracket?.games.find(g => g.result?.gameNo === gameNo);
    if (bracket && game) return { result: game.result!, bracket, game };
  }
  return null;
}

/** The March Madness or NIT game behind a box (R1-1…) of the season record's bracket. */
export function jcGameBySeries(ps: JcPostseasonFile, which: 'mm' | 'nit', seriesId: string): { result: GameResult; bracket: NonNullable<JcPostseasonFile['mm']>; game: BracketGame } | null {
  const bracket = ps[which];
  if (!bracket || bracket.champion === null) return null;
  const game = pastBracketGames(bracket).find(x => x.id === seriesId)?.game;
  return game?.result ? { result: game.result, bracket, game } : null;
}

const WC_ROUND: Record<string, number> = { R32: 1, R16: 2, QF: 3, SF: 4, F: 5 };

/** A World Cup game by its box in the season record's bracket (R1-1…) or by game number (G12). */
export function wcGame(wc: WorldCupFile, id: string): GameResult | null {
  const byNo = /^G(\d+)$/.exec(id);
  if (byNo) {
    const n = Number(byNo[1]);
    return wc.groupGames.find(g => g.gameNo === n) ?? wc.knockout.find(k => k.game?.gameNo === n)?.game ?? null;
  }
  return wc.knockout.find(k => `R${WC_ROUND[k.round]}-${k.id.split('-')[1]}` === id)?.game ?? null;
}
