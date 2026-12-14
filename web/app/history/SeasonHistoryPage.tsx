import { DIVISIONS_SEASON } from '../../engine/shared/divisions';
import { isDivisional, seedLabels } from '../../engine/playoffs/bracket';
import { useState, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AWARD_LABEL } from '../../engine/awards/races';
import { resolveHistoryTeam } from '../../engine/shared/franchises';
import type { FranchisesFile, PastAllFbaSlot, PlayersFile, SummaryFile, SummaryStanding, Team, TeamsFile } from '../../engine/shared/types';
import { useDoc, useHistory } from '../api';
import { Badge } from '../components/Badge';
import { clinchKind, ClinchLegend, RankCell } from '../components/Clinch';
import { Hero } from '../components/Hero';
import { SubNav } from '../components/SubNav';
import { TeamMark } from '../components/TeamMark';
import { teamTheme } from '../components/teamColors';
import { Bracket } from '../playoffs/Bracket';
import { FinalsCard } from './FinalsCard';
import { DayLine, EventDates, SpanLine } from './HistoryDates';
import { PastBracket } from './PastBracket';
import { PlayerLink, SkippedWarning } from './PlayerLink';
import { TeamAbbr, TeamFull } from './useTeams';
import './history.css';
import '../pages/season.css';

type Tab = 'standings' | 'playoffs' | 'awards' | 'allstar';
const TABS: { id: Tab; label: string }[] = [
  { id: 'standings', label: 'Standings' },
  { id: 'playoffs', label: 'Playoffs' },
  { id: 'awards', label: 'Awards' },
  { id: 'allstar', label: 'All-Star' },
];

const signed = (x: number) => (x > 0 ? `+${x}` : String(x));

interface Columns { showConf: boolean; showDiff: boolean; showSeed: boolean }

function StandingsTable({ rows, teams, season, showConf, showDiff, showSeed, labels }: { rows: SummaryStanding[]; teams: Team[]; season: number; labels: Map<string, string> } & Columns) {
  return (
    <div className="table-wrap">
      <table className="stat-table standings">
        <thead>
          <tr>
            <th className="rank">Rank</th><th>Team</th><th className="n">W</th><th className="n">L</th><th className="n">W%</th>
            {showConf && <th className="n">Conf</th>}
            {showDiff && <th className="n">Diff</th>}
            {showSeed && <th className="n">Seed</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map(r => (
            <tr key={r.teamId}>
              <RankCell kind={clinchKind({ ...r, division: season >= DIVISIONS_SEASON })} league="fba">{r.rank}</RankCell>
              <td>
                <TeamFull teams={teams} teamId={r.teamId} name={r.name} season={season} />
                {r.playoff?.champion && <span className="champ-glyph" role="img" aria-label="FBA champion">🏆</span>}
              </td>
              <td className="n">{r.w}</td>
              <td className="n">{r.l}</td>
              <td className="n">{r.w + r.l === 0 ? '—' : (r.w / (r.w + r.l)).toFixed(3)}</td>
              {showConf && <td className="n">{r.confW !== null && r.confL !== null ? `${r.confW}-${r.confL}` : ''}</td>}
              {showDiff && <td className="n">{r.diff === null ? '' : signed(r.diff)}</td>}
              {showSeed && <td className="n">{labels.get(r.teamId) ?? r.seed ?? ''}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Standings({ season, teams }: { season: SummaryFile; teams: Team[] }) {
  const rows = season.standings;
  if (!rows || rows.length === 0) return <p className="muted">No standings recorded</p>;
  const some = (f: (r: SummaryStanding) => boolean) => rows.some(f);
  const flags: Columns = {
    showConf: some(r => r.confW !== null && r.confL !== null),
    showDiff: some(r => r.diff !== null),
    showSeed: some(r => r.seed !== null),
  };
  // A division playoff names its qualifiers A1, GL2, WC1… instead of numbering them.
  const labels = seedLabels(season.bracket?.seeds ?? []);
  const byRank = (group: string) => rows.filter(r => r.group === group).sort((a, b) => a.rank - b.rank);
  return (
    <div className="stack">
      <h2 className="section-title">Eastern Conference</h2>
      <StandingsTable rows={byRank('E')} teams={teams} season={season.season} labels={labels} {...flags} />
      <h2 className="section-title">Western Conference</h2>
      <StandingsTable rows={byRank('W')} teams={teams} season={season.season} labels={labels} {...flags} />
      <ClinchLegend kinds={rows.map(r => clinchKind({ ...r, division: season.season >= DIVISIONS_SEASON }))} league="fba" />
    </div>
  );
}

function Playoffs({ season, teams, players, franchises }: { season: SummaryFile; teams: Team[]; players: PlayersFile; franchises: FranchisesFile | null }) {
  const champion = season.champions.find(c => c.title === 'FBA Champion');
  const navigate = useNavigate();
  return (
    <div className="stack">
      <DayLine label="Finals" date={champion?.date} />
      <SpanLine span={season.span} />
      <EventDates events={season.events} />
      {season.bracket ? (
        <Bracket league="fba" series={season.bracket.series} teams={new Map(teams.map(t => [t.teamId, t]))} season={season.season} group={null} open={null} divisional={isDivisional(season.bracket.seeds)} labels={seedLabels(season.bracket.seeds)}
          onOpen={id => id && navigate(`/history/fba/season/${season.season}/series/${id}`)} />
      ) : season.pastBracket ? (
        <PastBracket bracket={season.pastBracket} teams={teams} season={season.season} franchises={franchises} gameLink={id => `/history/fba/season/${season.season}/game/${id}`} />
      ) : champion ? (
        <FinalsCard champion={champion} teams={teams} franchises={franchises} season={season.season} />
      ) : (
        <p className="muted">No playoffs recorded</p>
      )}
      {champion?.finalsMvp && <p>Finals MVP: <PlayerLink id={champion.finalsMvp} players={players} /></p>}
    </div>
  );
}

function AllFbaTable({ title, slots, players, teams, season }: { title: string; slots: PastAllFbaSlot[]; players: PlayersFile; teams: Team[]; season: number }) {
  return (
    <section className="card headed">
      <div className="card-head"><h3>{title}</h3></div>
      <div className="table-wrap">
        <table className="stat-table">
          <tbody>
            {slots.map((s, k) => (
              <tr key={k}>
                <td>{s.slot}</td>
                <td>
                  <PlayerLink id={s.playerId} players={players} />
                  {s.playerId && s.teamId && <TeamAbbr teams={teams} teamId={s.teamId} season={season} />}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Awards({ season, players, teams }: { season: SummaryFile; players: PlayersFile; teams: Team[] }) {
  const awards = season.awards ?? [];
  const all = season.allFba;
  const hasAllFba = !!all && (all.team1.length > 0 || all.team2.length > 0);
  if (awards.length === 0 && !hasAllFba) return <p className="muted">No awards recorded</p>;
  return (
    <div className="stack">
      {awards.length > 0 && (
        <ul className="winner-list card headed">
          {awards.map(a => (
            <li key={a.award}>
              {AWARD_LABEL[a.award]}: <PlayerLink id={a.playerId} players={players} />
              {a.teamId !== '?' && <TeamAbbr teams={teams} teamId={a.teamId} season={season.season} />}
            </li>
          ))}
        </ul>
      )}
      {all && hasAllFba && (
        <div className="grid-2">
          <AllFbaTable title="All-FBA Team 1" slots={all.team1} players={players} teams={teams} season={season.season} />
          <AllFbaTable title="All-FBA Team 2" slots={all.team2} players={players} teams={teams} season={season.season} />
        </div>
      )}
    </div>
  );
}

function PlayerList({ ids, players }: { ids: string[]; players: PlayersFile }) {
  return (
    <>
      {ids.map((id, k) => (
        <span key={id}>{k > 0 && ', '}<PlayerLink id={id} players={players} /></span>
      ))}
    </>
  );
}

function AllStar({ season, players }: { season: SummaryFile; players: PlayersFile }) {
  const st = season.allStar;
  const rows: { key: string; node: ReactNode }[] = [];
  if (st) {
    if (st.asgWinner) rows.push({ key: 'asg', node: <>All-Star Game: {st.asgWinner}{st.asgLoser ? ` def. ${st.asgLoser}` : ''}</> });
    if (st.asgMvp) rows.push({ key: 'asgMvp', node: <>All-Star Game MVP: <PlayerLink id={st.asgMvp} players={players} /></> });
    if (st.ysgWinner) rows.push({ key: 'ysg', node: <>Young-Star champions: {st.ysgWinner}</> });
    if (st.ysgMvp) rows.push({ key: 'ysgMvp', node: <>Young-Star MVP: <PlayerLink id={st.ysgMvp} players={players} /></> });
    if (st.fivePoint) rows.push({ key: 'five', node: <>5-point contest: <PlayerLink id={st.fivePoint} players={players} /></> });
    if (st.dunk) rows.push({ key: 'dunk', node: <>Dunk contest: <PlayerLink id={st.dunk} players={players} /></> });
    if (st.allStars.length > 0) rows.push({ key: 'stars', node: <>All-Stars: <PlayerList ids={st.allStars} players={players} /></> });
    if (st.youngStars.length > 0) rows.push({ key: 'young', node: <>Young Stars: <PlayerList ids={st.youngStars} players={players} /></> });
  }
  if (rows.length === 0) return <p className="muted">No All-Star results recorded</p>;
  return <div className="card headed">{rows.map(r => <p key={r.key}>{r.node}</p>)}</div>;
}

export function SeasonHistoryPage() {
  const { season: param = '' } = useParams();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>('standings');
  const { seasons, errors, error } = useHistory('fba');
  const players = useDoc<PlayersFile>('players.json');
  const fbaTeams = useDoc<TeamsFile>('leagues/fba/teams.json');
  const d2Teams = useDoc<TeamsFile>('leagues/fbad2/teams.json');
  const franchises = useDoc<FranchisesFile>('leagues/fba/franchises.json');
  const failure = error ?? players.error ?? fbaTeams.error ?? d2Teams.error;
  if (failure) return <p className="error">Couldn't load the history: {failure.message}</p>;
  if (!seasons || !players.data || !fbaTeams.data || !d2Teams.data || !(franchises.data || franchises.missing || franchises.error)) return <p className="muted">Loading…</p>;
  const n = /^\d+$/.test(param) ? Number(param) : NaN;
  const season = seasons.find(s => s.season === n);
  if (!season) return <p className="muted">Not found</p>;
  const teams = [...fbaTeams.data.teams, ...d2Teams.data.teams];
  const ordered = [...seasons].sort((a, b) => b.season - a.season);
  const champion = season.champions.find(c => c.title === 'FBA Champion');
  const fr = franchises.data ?? null;
  const champTeam = champion ? resolveHistoryTeam(fbaTeams.data.teams, fr, champion.champion, season.season, champion.teamId)?.team : undefined;
  const champRow = champTeam ? season.standings?.find(r => r.teamId === champTeam.teamId) : undefined;
  const mvp = season.awards?.find(a => a.award === 'MVP');
  const roster = players.data.players;
  const name = (id: string | null | undefined) => (id ? roster[id]?.name : undefined);
  const heroStats: { label: string; value: string }[] = [];
  if (champRow) heroStats.push({ label: 'Record', value: `${champRow.w}-${champRow.l}` });
  if (name(champion?.finalsMvp)) heroStats.push({ label: 'Finals MVP', value: name(champion?.finalsMvp) as string });
  if (name(mvp?.playerId)) heroStats.push({ label: 'MVP', value: name(mvp?.playerId) as string });
  return (
    <section className="stack">
      <Hero
        kicker={`Season ${season.season}`}
        title={champion ? champion.champion : `S${season.season} FBA season`}
        theme={champTeam ? teamTheme(champTeam, 'fba', season.season) : undefined}
        logo={champTeam ? <TeamMark team={champTeam} season={season.season} size={72} /> : undefined}
        stats={heroStats}
      >
        {champion && <Badge kind="champion">FBA Champions</Badge>}
      </Hero>
      <SkippedWarning errors={errors} />
      <label>
        Season{' '}
        <select aria-label="Season" value={season.season} onChange={e => navigate(`/history/fba/season/${e.target.value}`)}>
          {ordered.map(s => <option key={s.season} value={s.season}>S{s.season}</option>)}
        </select>
      </label>
      <SubNav label="Season sections" items={TABS.map(t => ({ label: t.label, id: t.id }))} active={tab} onSelect={id => setTab(id as Tab)} />
      <div className="stack" id={`panel-${tab}`} role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === 'standings' && <Standings season={season} teams={teams} />}
        {tab === 'playoffs' && <Playoffs season={season} teams={fbaTeams.data.teams} players={players.data} franchises={fr} />}
        {tab === 'awards' && <Awards season={season} players={players.data} teams={teams} />}
        {tab === 'allstar' && <AllStar season={season} players={players.data} />}
      </div>
    </section>
  );
}
