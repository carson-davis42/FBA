import { useMemo, useState } from 'react';
import { teamsInSeason } from '../../engine/shared/teams';
import { useParams } from 'react-router-dom';
import { marketRows, type MarketType, openPositions } from '../../engine/roster/market';
import { closeFreeAgency, freeAgencyBlockers, releasePlayer } from '../../engine/roster/moves';
import { payroll, positionFill, POSITIONS } from '../../engine/roster/rules';
import { currentStepIndex, markCurrentDone } from '../../engine/shared/calendar';
import type { CalendarFile, D2FbaRatingsFile, DraftFile, ExtendPassedFile, FranchisesFile, PlayerBiosFile, Position, Team, TeamsFile } from '../../engine/shared/types';
import { useDoc, useSaving } from '../api';
import { useAutosaveDoc } from '../useAutosaveDoc';
import { ExpiringContracts } from '../components/ExpiringContracts';
import { ExtendDialog } from '../components/ExtendDialog';
import { InterestedTeams } from '../components/InterestedTeams';
import { PageHeader } from '../components/PageHeader';
import { PayrollBar } from '../components/PayrollBar';
import { PositionFill } from '../components/PositionFill';
import { RestrictedFreeAgents } from '../components/RestrictedFreeAgents';
import { RosterTable } from '../components/RosterTable';
import { SignPanel } from '../components/SignPanel';
import { SortTh } from '../components/SortTh';
import { TeamName } from '../components/TeamName';
import { teamTheme, teamVars } from '../components/teamColors';
import { useSort, type SortValue } from '../components/useSort';
import { commitDocs, commitMove, newBatchId } from '../roster/commit';
import { useRosterState } from '../roster/useRosterState';
import { useSeasonPhase } from '../season/useSeasonPhase';
import './roster.css';
import { PlayerName } from '../components/PlayerName';
import { byName } from '../../engine/shared/teamAbbr';

const TYPES: MarketType[] = ['FA', 'Rookie', 'D2', 'Expired'];

type MarketRow = ReturnType<typeof marketRows>[number];
const marketValue = (r: MarketRow, key: string): SortValue => (key === 'name' ? r.name : key === 'position' ? r.position : key === 'age' ? r.age : r.rating);

function MarketTable({ rows, selected, onSelect, teams, season, fbaRatings, onFbaRating }: {
  rows: MarketRow[]; selected: string | null; onSelect: (id: string) => void; teams: Team[]; season: number;
  fbaRatings: Record<string, string>; onFbaRating: (playerId: string, value: string) => void;
}) {
  const { rows: sorted, sortProps } = useSort(rows, marketValue);
  return (
    <div className="table-wrap tall">
      <table className="stat-table market">
        <thead>
          <tr>
            <SortTh label="Pos" {...sortProps('position', 'asc')} />
            <SortTh label="Player" {...sortProps('name', 'asc')} />
            <SortTh label="Age" className="num" {...sortProps('age', 'asc')} />
            <SortTh label="Rating" className="num" {...sortProps('rating')} />
            <th>FBA rating</th>
            <th>Type</th>
            <th>From</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map(r => {
            const from = r.type !== 'D2' && r.from ? teams.find(t => t.teamId === r.from) : undefined;
            return (
              <tr key={r.playerId} className={selected === r.playerId ? 'selected' : ''} onClick={() => onSelect(r.playerId)}>
                <td>{r.position}</td>
                <td><PlayerName id={r.playerId} name={r.name} /></td>
                <td className="num">{r.age ?? '—'}</td>
                <td className="num">{r.rating ?? '—'}{r.scale === 'D2' ? ' D2' : ''}</td>
                <td className="num" onClick={ev => ev.stopPropagation()}>
                  {r.scale === 'D2' && (
                    <input type="number" min={1} max={99} className="fba-rating-input" aria-label={`FBA rating for ${r.name}`} placeholder="FBA" style={{ width: '4.5em' }}
                      value={fbaRatings[r.playerId] ?? ''} onChange={ev => onFbaRating(r.playerId, ev.target.value)} />
                  )}
                </td>
                <td><span className={`tag tag-${r.type.toLowerCase()}`}>{r.type}</span></td>
                <td>{from ? <TeamName team={from} season={season} variant="abbr" size={18} /> : r.from ?? '—'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function FreeAgencyPage() {
  const { league = '' } = useParams();
  const { state, versions, error } = useRosterState();
  const phase = useSeasonPhase();
  const { data: rawTeams } = useDoc<TeamsFile>('leagues/fba/teams.json');
  const stateSeason = state?.season;
  const teams = useMemo(() => (rawTeams && stateSeason !== undefined ? teamsInSeason(rawTeams, stateSeason) : undefined), [rawTeams, stateSeason]);
  const { data: cal, version: calVersion } = useDoc<CalendarFile>('calendar.json');
  const [pos, setPos] = useState<Position | 'ALL'>('ALL');
  const [type, setType] = useState<MarketType | 'ALL'>('ALL');
  const [teamId, setTeamId] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  // The team picked from the interested list for the selected player (reset when another player is selected).
  const [signTeam, setSignTeam] = useState('');
  const [extending, setExtending] = useState<{ teamId: string; playerId: string } | null>(null);
  const [closeError, setCloseError] = useState('');
  const passedPath = stateSeason === undefined ? '' : `leagues/fba/S${stateSeason}/extendPassed.json`;
  const passedDoc = useDoc<ExtendPassedFile>(stateSeason === undefined ? null : passedPath);
  // The FBA rating typed for each D2 player on the list, saved as it is typed.
  const ratingsPath = stateSeason === undefined ? '' : `leagues/fba/S${stateSeason}/d2FbaRatings.json`;
  const ratingsDoc = useDoc<D2FbaRatingsFile>(stateSeason === undefined ? null : ratingsPath);
  const ratingsSaved = useAutosaveDoc<D2FbaRatingsFile>(ratingsPath, ratingsDoc.data ?? (stateSeason === undefined ? undefined : { league: 'fba', season: stateSeason, ratings: {} }), ratingsDoc.version);
  const fbaRatings = useMemo(() => Object.fromEntries(Object.entries(ratingsSaved.doc?.ratings ?? {}).map(([id, v]) => [id, String(v)])), [ratingsSaved.doc]);
  const setFbaRating = (playerId: string, value: string) => {
    const n = Number(value);
    ratingsSaved.update(cur => {
      const ratings = { ...cur.ratings };
      if (value === '') delete ratings[playerId];
      else if (Number.isInteger(n) && n >= 1 && n <= 99) ratings[playerId] = n;
      else return cur;
      return { ...cur, ratings };
    });
  };
  // What the interested-teams ranking reads about a player (his college and past teams); loaded once with the page.
  const franchisesDoc = useDoc<FranchisesFile>('leagues/fba/franchises.json');
  const biosDoc = useDoc<PlayerBiosFile>('leagues/fba/playerBios.json');
  const draftDoc = useDoc<DraftFile>(stateSeason === undefined ? null : `leagues/fba/S${stateSeason}/draft.json`);
  const jcTeamsDoc = useDoc<TeamsFile>('leagues/fbajc/teams.json');
  const [passBusy, setPassBusy] = useState(false);
  const [passError, setPassError] = useState('');
  const saving = useSaving();

  if (league !== 'fba') return <p className="error">Free agency is only for the FBA.</p>;
  if (error) return <p className="error">Couldn't load rosters: {error.message}</p>;
  if (!state || !teams || !cal || (!passedDoc.data && !passedDoc.missing && !passedDoc.error)) return <p className="muted">Loading…</p>;
  const passed = new Set(passedDoc.data?.passed ?? []);
  const interestContext = { franchises: franchisesDoc.data ?? null, bios: biosDoc.data ?? null, draft: draftDoc.data ?? null, jcTeams: jcTeamsDoc.data ?? null };
  const letGo = async (t: string, playerId: string) => {
    const result = releasePlayer(state, { league: 'fba', teamId: t, playerId, kind: 'released' }, { batchId: newBatchId(), phase });
    if (!result.ok) { setPassError(result.problems.join('; ')); return; }
    setPassBusy(true);
    setPassError('');
    try {
      await commitMove(result, versions);
      if (selected === playerId) setSelected(null);
    } catch (e) {
      setPassError((e as Error).message);
    } finally {
      setPassBusy(false);
    }
  };
  const setPassed = async (playerId: string, pass: boolean) => {
    const next = pass ? [...passed, playerId] : [...passed].filter(id => id !== playerId);
    setPassBusy(true);
    setPassError('');
    try {
      await commitDocs(pass ? 'Not extending a player' : 'Reconsider an extension', [{ path: passedPath, doc: { league: 'fba', season: state.season, passed: next } satisfies ExtendPassedFile }], { ...versions, [passedPath]: passedDoc.version });
    } catch (e) {
      setPassError((e as Error).message);
    } finally {
      setPassBusy(false);
    }
  };

  const team = teamId ? state.fba.teams[teamId] : undefined;
  const pickedTeam = teams.teams.find(t => t.teamId === teamId);
  const needs = team ? openPositions(team) : [];
  // A position every team has filled has no room left, so its free agents are not listed (they go to, or stay in, D2).
  const full = positionFill(state.fba.teams, state.season).filter(p => p.open === 0).map(p => p.position);
  const rows = marketRows(state).filter(r =>
    !full.includes(r.position) && (pos === 'ALL' || r.position === pos) && (type === 'ALL' || r.type === type) && (!team || needs.length === 0 || needs.includes(r.position)),
  );
  const blockers = freeAgencyBlockers(state);
  const closed = state.freeAgents.locked;

  const close = async () => {
    const result = closeFreeAgency(state, { batchId: newBatchId() });
    if (!result.ok) return;
    const i = currentStepIndex(cal);
    const extra = i >= 0 && cal.steps[i].id === 'free-agency-offseason' ? [{ path: 'calendar.json', doc: markCurrentDone(cal) }] : [];
    try {
      await commitMove(result, { ...versions, 'calendar.json': calVersion }, extra);
    } catch (e) {
      setCloseError((e as Error).message);
    }
  };

  return (
    <section>
      <PageHeader kicker="FBA" title={`S${state.season} free agency`} />
      {closed && <p className="muted">Free agency is closed. Unsigned players moved to D2 Reserves.</p>}
      <PositionFill teams={state.fba.teams} season={state.season} />
      <div className="form-row filters card">
        <label>Team
          <select value={teamId} onChange={e => setTeamId(e.target.value)}>
            <option value="">All teams</option>
            {byName(teams.teams).map(t => <option key={t.teamId} value={t.teamId}>{t.name}</option>)}
          </select>
        </label>
        <label>Position
          <select value={pos} onChange={e => setPos(e.target.value as Position | 'ALL')}>
            <option value="ALL">All</option>
            {POSITIONS.map(p => <option key={p} value={p}>{p}</option>)}
          </select>
        </label>
        <label>Type
          <select value={type} onChange={e => setType(e.target.value as MarketType | 'ALL')}>
            <option value="ALL">All</option>
            {TYPES.map(t => <option key={t} value={t}>{t}</option>)}
          </select>
        </label>
      </div>

      {team && (
        <div className="card headed team-panel" style={pickedTeam ? teamVars(teamTheme(pickedTeam, "fba")) : undefined}>
          <h3>{pickedTeam ? <TeamName team={pickedTeam} season={state.season} /> : null} · {needs.length ? `Open: ${needs.join(', ')}` : 'No open positions'}</h3>
          <PayrollBar total={payroll(team, state.season)} />
          <div className="table-wrap"><RosterTable league="fba" entries={team} players={state.players.players} /></div>
        </div>
      )}

      {selected && !closed && (
        <SignPanel key={`${selected}-${signTeam}`} state={state} teams={teams} playerId={selected} fbaRating={fbaRatings[selected] ?? ''} defaultTeam={signTeam || teamId} onClose={() => setSelected(null)} versions={versions} phase={phase} interest={interestContext} />
      )}
      {selected && !closed && <InterestedTeams key={selected} state={state} teams={teams.teams} playerId={selected} onSign={setSignTeam} context={interestContext} />}

      {full.length > 0 && <p className="muted">No spots left at {full.join(', ')}: free agents there are hidden.</p>}

      <MarketTable rows={rows} selected={selected} onSelect={id => { setSelected(id); setSignTeam(''); }} teams={teams.teams} season={state.season} fbaRatings={fbaRatings} onFbaRating={setFbaRating} />

      {extending && <ExtendDialog key={extending.playerId} state={state} teamId={extending.teamId} playerId={extending.playerId} onClose={() => setExtending(null)} versions={versions} />}
      {passError && <p className="error">Save failed: {passError}</p>}
      <RestrictedFreeAgents state={state} teams={teams.teams} teamId={teamId} busy={passBusy || saving} onResign={(t, p) => { setSelected(p); setSignTeam(t); }} onLetGo={letGo} />
      <ExpiringContracts state={state} teams={teams.teams} teamId={teamId} passed={passed} busy={passBusy || saving} onExtend={(t, p) => setExtending({ teamId: t, playerId: p })} onPass={setPassed} />

      {!closed && (
        <div className="card close-fa">
          <h3>Close free agency</h3>
          {blockers.length ? <ul className="problems">{blockers.map(b => <li key={b}>{b}</li>)}</ul> : <p className="ok">✓ Every team is set. Unsigned players will move to D2 Reserves.</p>}
          {closeError && <p className="error">Save failed: {closeError}</p>}
          <button className="btn primary" disabled={blockers.length > 0 || saving} onClick={close}>Close free agency</button>
        </div>
      )}
    </section>
  );
}
