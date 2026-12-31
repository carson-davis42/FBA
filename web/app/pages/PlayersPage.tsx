import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { isLeagueId, LEAGUE_LABEL } from '../../engine/shared/leagues';
import { playerRows, type PlayerRow } from '../../engine/shared/playerRows';
import { teamsInSeason } from '../../engine/shared/teams';
import type { CalendarFile, D2FbaRatingsFile, FreeAgent, FreeAgentsFile, LeagueId, MetaFile, PlayersFile, Position, QualifyingFile, ResultsFile, RostersFile, Team, TeamsFile, WorldCupFile } from '../../engine/shared/types';
import { docFailure, docSettled, useDoc } from '../api';
import { PageHeader } from '../components/PageHeader';
import { PlayerName } from '../components/PlayerName';
import { SortTh } from '../components/SortTh';
import { TeamName } from '../components/TeamName';
import { useSort, type SortValue } from '../components/useSort';
import { FBA_EMBLEM } from '../history/PlayerEmblem';
import { jcGate } from '../jc/JcGate';
import { NamesNeeded } from '../jc/NamesNeeded';
import { useJcDocs } from '../jc/useJcDocs';
import { useWcRosters } from '../wc/useWcRosters';
import './roster.css';

const CLASS_ORDER = ['Fr', 'So', 'Jr', 'Sr'];
const POSITIONS: Position[] = ['PG', 'SG', 'SF', 'PF', 'C'];

/** Default order: rating high to low, then PPG high to low, then name; players without a rating or PPG last. */
const byDefault = (a: PlayerRow, b: PlayerRow): number =>
  (a.rating === null ? 1 : 0) - (b.rating === null ? 1 : 0)
  || (b.rating ?? 0) - (a.rating ?? 0)
  || (a.ppg === null ? 1 : 0) - (b.ppg === null ? 1 : 0)
  || (b.ppg ?? 0) - (a.ppg ?? 0)
  || a.name.localeCompare(b.name);

const value = (r: PlayerRow, key: string, teamName: (id: string) => string): SortValue => {
  switch (key) {
    case 'name': return r.name;
    case 'team': return teamName(r.teamId);
    case 'position': return r.position;
    case 'rating': return r.rating;
    case 'age': return r.age;
    case 'gp': return r.gp;
    case 'ppg': return r.ppg;
    case 'pts': return r.pts;
    case 'contract': return r.contractAmount;
    case 'class': return r.classYear === null ? null : CLASS_ORDER.indexOf(r.classYear);
    case 'stars': return r.stars;
    default: return null;
  }
};

/** The stand-in team of a free agent: the FBA logo, since he plays for nobody. */
export const FREE_AGENT_TEAM: Team = { ...FBA_EMBLEM, teamId: 'FA', name: 'Free agents', abbr: 'FA' };

/** The free agents the Players tab lists: everyone in the pool with an FBA rating, rookies included (an unrated rookie waits for his rating). */
/** The stand-in team of a D2 player the commissioner has given an FBA rating on the free-agency list: unsigned, but ranked among the FBA players. */
export const D2_PROSPECT_TEAM: Team = { ...FBA_EMBLEM, teamId: 'D2', name: 'D2 players (unsigned)', abbr: 'D2' };

/** D2 players with a typed FBA rating, as rows the Players tab ranks with the rest (those already on an FBA roster or in the pool are listed there). */
export function d2Prospects(d2: RostersFile | undefined, ratings: Record<string, number> | undefined, taken: Set<string>): FreeAgent[] {
  if (!d2 || !ratings) return [];
  return Object.values(d2.teams).flat().flatMap(e =>
    e.playerId && ratings[e.playerId] !== undefined && !taken.has(e.playerId)
      ? [{ playerId: e.playerId, position: e.position, age: e.age, rating: ratings[e.playerId], rookie: false, note: '' } satisfies FreeAgent] : []);
}

export function listedFreeAgents(pool: FreeAgent[]): FreeAgent[] {
  return pool.filter(p => !p.rookie || p.rating !== null);
}

interface PlayersData {
  league: LeagueId;
  season: number;
  teams: TeamsFile;
  rosters: RostersFile;
  results: ResultsFile | null;
  players: PlayersFile;
  /** FBA only: the free agents to list after the rostered players. */
  freeAgents?: FreeAgent[];
  /** FBA only: D2 players with a typed FBA rating, ranked as if signed. */
  d2Rated?: FreeAgent[];
}

/** Filters, sorting and the table for one league's loaded season. */
function PlayersView({ league, season, teams: teamsFile, rosters, results, players, freeAgents = [], d2Rated = [] }: PlayersData) {
  const [teamId, setTeamId] = useState('');
  const [pos, setPos] = useState<Position | ''>('');
  const [q, setQ] = useState('');
  const all = useMemo(() => {
    const rostered = playerRows({ league, rosters, results, players });
    const done = new Set(rostered.map(r => r.playerId));
    const free: PlayerRow[] = freeAgents.filter(p => !done.has(p.playerId)).map(p => ({
      playerId: p.playerId, name: players.players[p.playerId]?.name ?? 'Unnamed', teamId: FREE_AGENT_TEAM.teamId, position: p.position, rating: p.rating, age: p.age,
      gp: 0, pts: 0, ppg: null, contractAmount: null, contractEnd: null, classYear: null, stars: null,
    }));
    const d2: PlayerRow[] = d2Rated.filter(p => !done.has(p.playerId)).map(p => ({
      playerId: p.playerId, name: players.players[p.playerId]?.name ?? 'Unnamed', teamId: D2_PROSPECT_TEAM.teamId, position: p.position, rating: p.rating, age: p.age,
      gp: 0, pts: 0, ppg: null, contractAmount: null, contractEnd: null, classYear: null, stars: null,
    }));
    return [...rostered, ...free, ...d2].sort(byDefault);
  }, [league, rosters, results, players, freeAgents, d2Rated]);
  const teamList = useMemo(() => [...teamsFile.teams, ...(freeAgents.length > 0 ? [FREE_AGENT_TEAM] : []), ...(d2Rated.length > 0 ? [D2_PROSPECT_TEAM] : [])], [teamsFile.teams, freeAgents.length, d2Rated.length]);
  const teamName = useMemo(() => {
    const m = new Map(teamList.map(t => [t.teamId, t.name]));
    return (id: string) => m.get(id) ?? id;
  }, [teamList]);
  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return all.filter(r => (teamId === '' || r.teamId === teamId) && (pos === '' || r.position === pos) && (needle === '' || r.name.toLowerCase().includes(needle)));
  }, [all, teamId, pos, q]);
  const get = useMemo(() => (r: PlayerRow, key: string) => value(r, key, teamName), [teamName]);
  const { rows, sortProps } = useSort(filtered, get);

  const fba = league === 'fba';
  const jc = league === 'fbajc';
  const wc = league === 'fbawc';
  const teamLabel = jc ? 'School' : wc ? 'Country' : 'Team';
  const withPlayers = new Set(all.map(r => r.teamId));
  const teamOptions = teamList.filter(t => !wc || withPlayers.has(t.teamId)).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <section className={jc ? 'jc-page' : undefined}>
      <PageHeader kicker={LEAGUE_LABEL[league]} title="Players" />
      <p className="muted league-sub">S{season} rosters · {rows.length} {rows.length === 1 ? 'player' : 'players'}</p>
      <div className="form-row filters card">
        <label>{teamLabel}
          <select value={teamId} onChange={e => setTeamId(e.target.value)}>
            <option value="">{wc ? 'All countries' : jc ? 'All schools' : 'All teams'}</option>
            {teamOptions.map(t => <option key={t.teamId} value={t.teamId}>{t.name}</option>)}
          </select>
        </label>
        <label>Position
          <select value={pos} onChange={e => setPos(e.target.value as Position | '')}>
            <option value="">All positions</option>
            {POSITIONS.map(p => <option key={p} value={p}>{p}</option>)}
          </select>
        </label>
        <label>Search
          <input type="search" placeholder="Player name" value={q} onChange={e => setQ(e.target.value)} />
        </label>
      </div>
      <div className="table-wrap tall">
        <table className="stat-table">
          <thead>
            <tr>
              <th className="num">#</th>
              <SortTh label="Player" {...sortProps('name', 'asc')} />
              <SortTh label={teamLabel} {...sortProps('team', 'asc')} />
              <SortTh label="Pos" {...sortProps('position', 'asc')} />
              {jc && <SortTh label="Class" {...sortProps('class', 'asc')} />}
              {jc && <SortTh label="Stars" className="num" {...sortProps('stars')} />}
              <SortTh label="Rating" className="num" {...sortProps('rating')} />
              {!jc && <SortTh label="Age" className="num" {...sortProps('age', 'asc')} />}
              <SortTh label="GP" className="num" {...sortProps('gp')} />
              <SortTh label="PPG" className="num" {...sortProps('ppg')} />
              <SortTh label="Pts" className="num" {...sortProps('pts')} />
              {fba && <SortTh label="Contract" className="num" {...sortProps('contract')} />}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const team = teamList.find(t => t.teamId === r.teamId);
              const isFa = r.teamId === FREE_AGENT_TEAM.teamId || r.teamId === D2_PROSPECT_TEAM.teamId;
              const to = isFa ? undefined : `/league/${league}/team/${r.teamId}`;
              return (
                <tr key={r.playerId}>
                  <td className="num">{i + 1}</td>
                  <td><PlayerName id={r.playerId} name={r.name} /></td>
                  <td>{team ? <TeamName team={team} season={season} variant={wc ? 'full' : 'abbr'} size={18} to={to} /> : <Link to={to ?? '#'}>{r.teamId}</Link>}</td>
                  <td>{r.position}</td>
                  {jc && <td>{r.classYear ?? '—'}</td>}
                  {jc && <td className="num">{r.stars === null ? '—' : '★'.repeat(r.stars)}</td>}
                  <td className="num">{r.rating ?? '—'}</td>
                  {!jc && <td className="num">{r.age ?? '—'}</td>}
                  <td className="num">{r.gp > 0 ? r.gp : '—'}</td>
                  <td className="num">{r.ppg === null ? '—' : r.ppg.toFixed(1)}</td>
                  <td className="num">{r.gp > 0 ? r.pts : '—'}</td>
                  {fba && <td className="num">{r.contractAmount === null ? '—' : `$${r.contractAmount}`}{r.contractEnd === null ? '' : ` · S${r.contractEnd}`}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function ProLoader({ league }: { league: 'fba' | 'fbad2' }) {
  const { data: meta } = useDoc<MetaFile>('meta.json');
  const { data: rawTeams, error: teamsError } = useDoc<TeamsFile>(`leagues/${league}/teams.json`);
  const season = meta ? meta.rosterSeason[league] : undefined;
  const rosterDoc = useDoc<RostersFile>(season === undefined ? null : `leagues/${league}/S${season}/rosters.json`);
  const resultsDoc = useDoc<ResultsFile>(season === undefined ? null : `leagues/${league}/S${season}/results.json`);
  const playersDoc = useDoc<PlayersFile>('players.json');
  const faDoc = useDoc<FreeAgentsFile>(season === undefined || league !== 'fba' ? null : `leagues/fba/S${season}/freeAgents.json`);
  const d2Season = meta?.rosterSeason.fbad2;
  const d2Doc = useDoc<RostersFile>(league !== 'fba' || d2Season === undefined ? null : `leagues/fbad2/S${d2Season}/rosters.json`);
  const typedDoc = useDoc<D2FbaRatingsFile>(season === undefined || league !== 'fba' ? null : `leagues/fba/S${season}/d2FbaRatings.json`);
  const teams = useMemo(() => (rawTeams && season !== undefined ? teamsInSeason(rawTeams, season) : undefined), [rawTeams, season]);
  const failure = teamsError ?? docFailure(rosterDoc) ?? docFailure(playersDoc) ?? docFailure(resultsDoc) ?? docFailure(faDoc);
  if (failure) return <p className="error">Couldn't load players: {failure.message}</p>;
  if (!teams || season === undefined || !rosterDoc.data || !playersDoc.data || !(resultsDoc.missing || resultsDoc.data) || (league === 'fba' && !docSettled(faDoc))) return <p className="muted">Loading…</p>;
  return <PlayersView league={league} season={season} teams={teams} rosters={rosterDoc.data} results={resultsDoc.missing ? null : resultsDoc.data ?? null} players={playersDoc.data} freeAgents={faDoc.data ? listedFreeAgents(faDoc.data.players) : []}
    d2Rated={league === 'fba' ? d2Prospects(d2Doc.data, typedDoc.data?.ratings, new Set(faDoc.data?.players.map(p => p.playerId))) : []} />;
}

function JcLoader() {
  const calendar = useDoc<CalendarFile>('calendar.json');
  const season = calendar.data?.season ?? null;
  const docs = useJcDocs(season);
  const kicker = 'Junior College';
  if (season === null) return <section className="jc-page"><PageHeader kicker={kicker} title="Players" /></section>;
  const gate = jcGate(docs, kicker, 'Players');
  if (gate) return <>{gate}</>;
  const s = docs.state!;
  return (
    <>
      <NamesNeeded state={s} onSaved={docs.reload} />
      <PlayersView league="fbajc" season={season} teams={s.teams} rosters={s.rosters} results={s.results} players={s.players} />
    </>
  );
}

function WcLoader() {
  const { season, rosters, settled } = useWcRosters();
  const teamsDoc = useDoc<TeamsFile>('leagues/fbawc/teams.json');
  const playersDoc = useDoc<PlayersFile>('players.json');
  const cupDoc = useDoc<WorldCupFile>(season === undefined ? null : `leagues/fbawc/S${season}/worldcup.json`);
  const qualDoc = useDoc<QualifyingFile>(season === undefined ? null : `leagues/fbawc/S${season}/qualifying.json`);
  const failure = docFailure(teamsDoc) ?? docFailure(playersDoc) ?? docFailure(cupDoc) ?? docFailure(qualDoc);
  const results = useMemo<ResultsFile | null>(() => {
    const games = [
      ...(qualDoc.data?.games ?? []),
      ...(cupDoc.data?.groupGames ?? []),
      ...(cupDoc.data?.knockout ?? []).flatMap(k => (k.game ? [k.game] : [])),
    ];
    return season === undefined || games.length === 0 ? null : { league: 'fbawc', season, locked: false, games };
  }, [season, cupDoc.data, qualDoc.data]);
  if (failure) return <p className="error">Couldn't load players: {failure.message}</p>;
  const ready = settled && docSettled(teamsDoc) && docSettled(playersDoc) && (season === undefined || (docSettled(cupDoc) && docSettled(qualDoc)));
  if (!ready) return <p className="muted">Loading…</p>;
  if (!rosters || season === undefined || !teamsDoc.data || !playersDoc.data) return <p className="muted">No World Cup rosters exist yet.</p>;
  return <PlayersView league="fbawc" season={season} teams={teamsDoc.data} rosters={rosters} results={results} players={playersDoc.data} />;
}

export function PlayersPage() {
  const { league = '' } = useParams();
  if (!isLeagueId(league)) return <p className="error">Unknown league "{league}".</p>;
  if (league === 'fbajc') return <JcLoader />;
  if (league === 'fbawc') return <WcLoader />;
  return <ProLoader league={league} />;
}
