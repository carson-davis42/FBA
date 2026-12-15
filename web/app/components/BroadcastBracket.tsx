import { Link } from 'react-router-dom';
import type { LeagueId, Team } from '../../engine/shared/types';
import { TeamMark } from './TeamMark';
import { teamTheme, teamVars } from './teamColors';
import './broadcastBracket.css';

/** One side of a match: the team (or, before it is known, what feeds the slot), its seed tag and its score. */
export interface BkSide { teamId: string | null; seed?: string; score?: number | string | null; won?: boolean; wait?: string }
/** One match of the snippet: a status strip on top, two sides, and a footer naming the round. */
export interface BkCard { id: string; head: string; sides: [BkSide, BkSide]; foot: string; here?: boolean; link?: { label: string; to: string } }

/** What a still-empty side of a slot says: the match that feeds it. */
export const feederText = (home: string | null, away: string | null, abbr: (id: string) => string, id: string): string =>
  home && away ? `Winner of ${abbr(home)} vs ${abbr(away)}` : `Winner of ${id}`;

/**
 * A small bracket laid out like a broadcast graphic: the match (or the two matches) that feed a slot on the left, joined by a line with a
 * circle to the slot their winners meet in on the right. Used on the game pages of every league.
 */
export function BroadcastBracket({ pair, target, teams, season, league, label = 'Bracket' }: { pair: BkCard[]; target: BkCard; teams: Map<string, Team>; season: number; league: LeagueId; label?: string }) {
  const row = (s: BkSide, key: string) => {
    const team = s.teamId ? teams.get(s.teamId) : undefined;
    return team ? (
      <div key={key} className="bk-row" style={teamVars(teamTheme(team, league, season))}>
        <span className="bk-seed">{s.seed ?? ''}</span>
        <TeamMark team={team} season={season} size={20} decorative />
        <span className="bk-name">{team.name}</span>
        {s.score !== null && s.score !== undefined && <span className={`bk-score${s.won ? ' won' : ''}`}>{s.score}</span>}
      </div>
    ) : (
      <div key={key} className="bk-row bk-empty"><span className="bk-wait">{s.wait ?? 'To be decided'}</span></div>
    );
  };
  const card = (c: BkCard) => (
    <div key={c.id} className={`bk-card${c.here ? ' bk-here' : ''}`} aria-label={c.id}>
      <div className="bk-head">{c.head}</div>
      {row(c.sides[0], 'a')}
      {row(c.sides[1], 'b')}
      <div className="bk-foot">
        {c.foot}{c.here ? ' · this game' : ''}
        {c.link && <> · <Link to={c.link.to}>{c.link.label}</Link></>}
      </div>
    </div>
  );
  return (
    <section className="wc-snippet" aria-label={label}>
      <div className="bk-grid">
        <div className="bk-pair">{pair.map(card)}</div>
        <div className="bk-join" aria-hidden="true"><i /></div>
        <div className="bk-target">{card(target)}</div>
      </div>
    </section>
  );
}

/**
 * What the still-empty sides of a slot say. A slot with one team known waits on the one feeder whose winner is not in it yet, so each
 * empty side names the feeder that has not been decided (in bracket order).
 */
export function feederWaits(sides: (string | null)[], feeders: { id: string; home: string | null; away: string | null; winner: string | null }[], abbr: (id: string) => string): (string | undefined)[] {
  const pending = feeders.filter(f => !f.winner || !sides.includes(f.winner));
  let k = 0;
  return sides.map(id => {
    if (id) return undefined;
    const f = pending[k++];
    return f ? feederText(f.home, f.away, abbr, f.id) : undefined;
  });
}
