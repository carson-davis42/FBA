import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { SeasonLeague } from '../../engine/season/schedule';
import type { SimGame } from '../../engine/season/sim';
import type { SeasonState } from '../../engine/season/state';
import type { GameResult, MetaFile, PlayersFile } from '../../engine/shared/types';
import { groupClinch } from '../../engine/wc/clinch';
import { wcRankings } from '../../engine/wc/rankings';
import { nextQualifyingGame, recordQualifyingGame, type QualifyingState } from '../../engine/wc/qualifying';
import { simWcGame, type NextWcGame, type WcResult } from '../../engine/wc/state';
import { wcWrites } from '../../engine/wc/writes';
import { groupTable, nextGroupGame, nextKnockoutGame, recordGroupGame, recordKnockoutGame, type WorldCupState } from '../../engine/wc/worldcup';
import { useDoc } from '../api';
import { ClinchLegend, RankCell } from '../components/Clinch';
import { PageHeader } from '../components/PageHeader';
import { GameBracketSnippet } from './GameBracketSnippet';
import type { NextLink } from '../season/nextGame';
import { TeamName } from '../components/TeamName';
import { commitDocs } from '../roster/commit';
import { FinalView } from '../season/GameViews';
import { LiveGame } from '../season/LiveGame';
import '../pages/season.css';
import './wc.css';
import { useWcDocs, type WcDocs } from './useWcDocs';

/** Generated players ("<team>:<position>") get readable names, so the shared game views can print them. */
function viewState(docs: WcDocs, season: number): SeasonState {
  const players: PlayersFile = docs.players ?? { nextId: 1, players: {} };
  const names: PlayersFile['players'] = { ...players.players };
  for (const teamId of Object.keys(docs.rosters?.teams ?? {})) {
    const abbr = docs.teams?.teams.find(t => t.teamId === teamId)?.abbr ?? teamId;
    for (const pos of ['PG', 'SG', 'SF', 'PF', 'C']) {
      const id = `${teamId}:${pos}`;
      if (!names[id]) names[id] = { id, name: `${abbr} ${pos}`, birthSeason: null } as PlayersFile['players'][string];
    }
  }
  return { league: 'fbawc' as unknown as SeasonLeague, season, teams: docs.teams!, rosters: docs.rosters!, players: { ...players, players: names } } as unknown as SeasonState;
}

interface Found { result: GameResult; label: string }

/** A played game of the current season by number: a qualifying game (odd seasons) or a World Cup group or knockout game (even seasons). */
export function findWcGame(docs: WcDocs, season: number, n: number): Found | null {
  if (season % 2 !== 0) {
    const g = docs.qualifying?.games[n - 1];
    return g ? { result: g, label: 'Qualifying' } : null;
  }
  const wc = docs.worldCup;
  const group = wc?.groupGames[n - 1];
  if (group) return { result: group, label: 'Group stage' };
  const ko = wc?.knockout.find(k => k.game?.gameNo === n);
  return ko?.game ? { result: ko.game, label: `Knockout · ${ko.id}` } : null;
}

/** The standings of the group this game belongs to, as they stand now (a live game is not counted until the final buzzer). Null for qualifying and knockout games. */
function GameGroupStandings({ docs, season, n }: { docs: WcDocs; season: number; n: number }) {
  const wc = docs.worldCup;
  const slot = wc?.schedule.find(s => s.gameNo === n);
  const group = wc && slot ? Object.keys(wc.groups).find(g => wc.groups[g].includes(slot.home)) : undefined;
  if (!wc || !group || season % 2 !== 0) return null;
  const byId = new Map(docs.teams!.teams.map(t => [t.teamId, t]));
  const clinch = groupClinch(wc, group);
  const table = groupTable(wc, group);
  return (
    <section className="card wc-group" aria-label={`Group ${group} standings`}>
      <h3>Group {group} standings</h3>
      <div className="table-wrap">
        <table>
          <thead><tr><th>#</th><th>Team</th><th>W-L</th><th>PF-PA</th></tr></thead>
          <tbody>
            {table.rows.map((r, i) => {
              const t = byId.get(r.teamId);
              const playing = slot && (r.teamId === slot.home || r.teamId === slot.away);
              return (
                <tr key={r.teamId} className={playing ? 'wc-playing' : undefined}>
                  <RankCell kind={clinch[r.teamId] ?? null} league="fbawc">{i + 1}</RankCell>
                  <td>{t ? <TeamName team={t} season={season} to={`/league/fbawc/team/${r.teamId}`} /> : r.teamId}</td>
                  <td>{r.w}-{r.l}</td>
                  <td>{r.pf}-{r.pa}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <ClinchLegend kinds={Object.values(clinch)} league="fbawc" />
    </section>
  );
}

/** What sits beside the play-by-play: the group table for a group game, the bracket around the game for a knockout game. */
function GameAside({ docs, season, n }: { docs: WcDocs; season: number; n: number }) {
  const wc = docs.worldCup;
  if (season % 2 !== 0 || !wc) return null;
  if (wc.schedule.some(s => s.gameNo === n)) return <GameGroupStandings docs={docs} season={season} n={n} />;
  let slotId = wc.knockout.find(k => k.game?.gameNo === n)?.id ?? null;
  if (!slotId && docs.calendar && docs.rosters) {
    const next = nextKnockoutGame({ calendar: docs.calendar, rosters: docs.rosters, worldCup: wc });
    if (typeof next !== 'string' && next.gameNo === n) slotId = wc.knockout[next.slotIndex].id;
  }
  return slotId ? <GameBracketSnippet wc={wc} teams={docs.teams!.teams} season={season} slotId={slotId} /> : null;
}

export function WcGamePage() {
  const { gameNo = '' } = useParams();
  return <WcGame key={gameNo} />;
}

function WcGame() {
  const { gameNo = '' } = useParams();
  const n = Number(gameNo);
  const meta = useDoc<MetaFile>('meta.json');
  const season = meta.data?.currentSeason ?? null;
  const docs = useWcDocs(season);
  const [sim, setSim] = useState<SimGame | null>(null);
  const [message, setMessage] = useState('');
  const [nextLink, setNextLink] = useState<NextLink | null>(null);

  const calendar = docs.calendar;
  const odd = season !== null && season % 2 !== 0;
  const qState: QualifyingState | null = calendar && docs.qualifying && docs.rosters ? { calendar, rosters: docs.rosters, qualifying: docs.qualifying } : null;
  const wState: WorldCupState | null = calendar && docs.worldCup && docs.rosters ? { calendar, rosters: docs.rosters, worldCup: docs.worldCup } : null;

  type Live = { next: NextWcGame; record: (s: SimGame) => WcResult<QualifyingState | WorldCupState> };
  const live = (): Live | null => {
    if (odd) {
      const next = qState ? nextQualifyingGame(qState) : null;
      return qState && next && typeof next !== 'string' && next.gameNo === n ? { next, record: s => recordQualifyingGame(qState, s) } : null;
    }
    if (!wState) return null;
    const group = nextGroupGame(wState);
    if (typeof group !== 'string' && group.gameNo === n) return { next: group, record: s => recordGroupGame(wState, s) };
    if (wState.worldCup!.knockout.length > 0) {
      const ko = nextKnockoutGame(wState);
      if (typeof ko !== 'string' && ko.gameNo === n) return { next: ko, record: s => recordKnockoutGame(wState, s) };
    }
    return null;
  };
  const ready = docs.ready && !!calendar && !!docs.teams && !!docs.rosters;
  const current = ready && !sim ? live() : null;

  useEffect(() => {
    if (!current || sim) return;
    const made = simWcGame(docs.rosters!, current.next, Math.random);
    if (typeof made === 'string') setMessage(made);
    else setSim(made);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!current, sim]);

  if (docs.error) return <p className="error">{docs.error.message}</p>;
  if (season === null || !ready) return <p className="muted">Loading…</p>;
  const view = viewState(docs, season);
  // Where each country stands in the Rankings tab (by country rating), shown small under its name like FotMob's FIFA ranking.
  const ranks = new Map(wcRankings(docs.teams!.teams.map(t => t.teamId), docs.rosters!.teams).map(r => [r.teamId, r.rank]));
  // A country's record is every game it has played this season: group stage and knockouts (qualifying games in odd seasons).
  const played: GameResult[] = odd ? docs.qualifying?.games ?? [] : [...(docs.worldCup?.groupGames ?? []), ...(docs.worldCup?.knockout.flatMap(k => (k.game ? [k.game] : [])) ?? [])];
  const recordOf = (id: string) => {
    let w = 0, l = 0;
    for (const g of played) {
      if (g.home !== id && g.away !== id) continue;
      if ((g.home === id ? g.homePts : g.awayPts) > (g.home === id ? g.awayPts : g.homePts)) w++; else l++;
    }
    return `${w}-${l}`;
  };
  const rankOf = (id: string) => [recordOf(id), ranks.has(id) ? `Rank #${ranks.get(id)}` : null].filter(Boolean).join(' · ');
  const found = findWcGame(docs, season, n);
  const back = { to: odd ? '/league/fbawc/qualifying?tab=scores' : '/league/fbawc/worldcup', label: odd ? 'back to qualifying ▸' : 'back to the World Cup ▸' };

  if (found && !sim) {
    return (
      <div className="stack">
        <p className="page-kicker">{found.label}</p>
        <FinalView state={view} r={found.result} sub={rankOf} />
        <GameAside docs={docs} season={season} n={n} />
        <p><Link className="btn" to={back.to}>{back.label.replace('back', 'Back')}</Link></p>
      </div>
    );
  }
  if (!sim) {
    return (
      <section className="stack">
        <PageHeader kicker="World Cup" title={`Game ${gameNo}`} />
        <p className="muted">{message || "This game hasn't been played, and it isn't up next."}</p>
        <p><Link className="btn" to={back.to}>{back.label.replace('back', 'Back')}</Link></p>
      </section>
    );
  }
  const liveNow = live();
  const save = async () => {
    const r = liveNow ? liveNow.record(sim) : null;
    if (!r) throw new Error("This isn't the next game any more");
    if (!r.ok) throw new Error(r.problems.join('; '));
    await commitDocs(r.label, wcWrites(r), docs.versions);
    // The game after this one, from the state just saved: more group games, then the knockout rounds.
    const after = r.state as QualifyingState & WorldCupState;
    const up = odd ? nextQualifyingGame(after) : (() => {
      const g = nextGroupGame(after);
      return typeof g !== 'string' || !after.worldCup!.knockout.length ? g : nextKnockoutGame(after);
    })();
    setNextLink(typeof up === 'string'
      ? { to: odd ? '/league/fbawc/qualifying' : '/league/fbawc/worldcup', label: odd ? 'Back to qualifying ▸' : 'Back to the World Cup ▸', note: odd ? 'Qualifying is finished.' : !after.worldCup!.knockout.length ? 'The group stage is finished. Reveal the bracket next.' : after.worldCup!.champion ? 'The World Cup is over.' : up }
      : { to: `/league/fbawc/game/${up.gameNo}`, label: 'Next game ▸' });
  };
  return <LiveGame state={view} sim={sim} save={save} back={back} sub={rankOf} aside={<GameAside docs={docs} season={season} n={n} />} next={nextLink} />;
}
