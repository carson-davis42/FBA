import { Link } from 'react-router-dom';
import type { LeagueId, Team } from '../../engine/shared/types';
import { TeamMark } from './TeamMark';
import { bannerTheme, teamTheme, teamVars } from './teamColors';
import './broadcastBracket.css';

/** One side of a match: the team (or, before it is known, what feeds the slot), its seed tag and its score. */
export interface BkSide { teamId: string | null; seed?: string; /** Poll rank and season record, where a league has them. */ rank?: number; record?: string; score?: number | string | null; won?: boolean; wait?: string }
/** One match of the snippet: a status strip on top, two sides, and a footer naming the round. */
export interface BkCard { id: string; head: string; sides: [BkSide, BkSide]; foot: string; here?: boolean; link?: { label: string; to: string } }

/** What a still-empty side of a slot says: the match that feeds it. */
export const feederText = (home: string | null, away: string | null, nameOf: (id: string) => string, id: string): string =>
  home && away ? `Winner of ${nameOf(home)} vs ${nameOf(away)}` : `Winner of ${id}`;

/**
 * A small bracket laid out like a broadcast graphic: the match (or the two matches) that feed a slot on the left, joined by a line with a
 * circle to the slot their winners meet in on the right. Used on the game pages of every league.
 */
export function BroadcastBracket({ pair, target, more = [], teams, season, league, label = 'Bracket', title }: {
  pair: BkCard[]; target: BkCard; /** Further groups drawn under the first, so four games lead into two. */ more?: { pair: BkCard[]; target: BkCard }[];
  teams: Map<string, Team>; season: number; league: LeagueId; label?: string; /** The tournament's name, across the top. */ title?: string;
}) {
  const row = (s: BkSide, key: string) => {
    const team = s.teamId ? teams.get(s.teamId) : undefined;
    return team ? (
      <div key={key} className="bk-row" style={teamVars(bannerTheme(teamTheme(team, league, season)))}>
        {s.seed && <span className="bk-seed">{s.seed}</span>}
        <span className="bk-logo"><TeamMark team={team} season={season} size={24} decorative /></span>
        <span className="bk-name">{s.rank !== undefined && <small className="bk-rank">{s.rank}</small>}{team.name}{s.record && <small className="bk-record">{s.record}</small>}</span>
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
      {title && <h3 className="bk-title">{title}</h3>}
      {[{ pair, target }, ...more].map(g => (
        <div className="bk-grid" key={g.target.id}>
          <div className="bk-pair">{g.pair.map(card)}</div>
          <div className="bk-join" aria-hidden="true"><i /></div>
          <div className="bk-target">{card(g.target)}</div>
        </div>
      ))}
    </section>
  );
}

/**
 * What the still-empty sides of a slot say. A slot with one team known waits on the one feeder whose winner is not in it yet, so each
 * empty side names the feeder that has not been decided (in bracket order).
 */
export function feederWaits(sides: (string | null)[], feeders: { id: string; home: string | null; away: string | null; winner: string | null }[], nameOf: (id: string) => string): (string | undefined)[] {
  const pending = feeders.filter(f => !f.winner || !sides.includes(f.winner));
  let k = 0;
  return sides.map(id => {
    if (id) return undefined;
    const f = pending[k++];
    return f ? feederText(f.home, f.away, nameOf, f.id) : undefined;
  });
}
