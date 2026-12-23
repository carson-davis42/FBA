import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { boardPath, collegeName, emptyRecruiting } from '../../engine/college/state';
import { draftPath } from '../../engine/offseason/adjustAge';
import {
  backToSchool, boardOrder, candidateProspects, declare, setReturning, declareCandidates, draftToPortal, enterPortal, moveProspectRank, type DraftBoardState,
} from '../../engine/offseason/draftBoard';
import {
  draftPick, draftRoster, draftStepId, finishDraft, finishDraftProblems, onTheClock, startDraft, startDraftProblems, type FbaDraftState,
} from '../../engine/offseason/fbaDraft';
import { ordinal, schoolSeasons, type SchoolSeason } from '../../engine/jc/schoolSeason';
import { groupLabel } from '../../engine/shared/leagues';
import { lotteryPath } from '../../engine/offseason/lottery';
import { DEFAULT_OUTLOOK, prospectOutlook, rankedProspects, type ProspectOutlook } from '../../engine/offseason/prospectOutlook';
import { proRatingsPath } from '../../engine/offseason/proRatings';
import { POSITIONS } from '../../engine/roster/rules';
import { docPath } from '../../engine/roster/state';
import type { WritesResult } from '../../engine/season/moves';
import { currentStepIndex } from '../../engine/shared/calendar';
import type {
  CalendarFile, DraftFile, DraftProspect, FreeAgentsFile, LotteryFile, MetaFile, PlayersFile, Position, RankingFile, RecruitingFile, RostersFile,
  TeamsFile, TransactionsFile,
} from '../../engine/shared/types';
import { useDoc, useSaving, type Versions } from '../api';
import { ClinchLegend, RankCell, clinchLabel } from '../components/Clinch';
import { PageHeader } from '../components/PageHeader';
import { TeamName } from '../components/TeamName';
import { useJcDocs } from '../jc/useJcDocs';
import { commitDocs, newBatchId } from '../roster/commit';
import { tradeSuitors } from '../../engine/offseason/tradeInterest';
import { DraftStage, PickReveal, type Reveal } from './DraftStage';
import { DraftTeamRoster } from './DraftTeamRoster';
import './offseason.css';
import { PlayerName } from '../components/PlayerName';

/**
 * The draft board and the FBA draft (/league/fba/draft). Before the start: the prospects, the early
 * entrants who can still declare and "Start the draft". After it: the pick on the clock, the prospects left and the picks made.
 */
export function FbaDraftPage() {
  const meta = useDoc<MetaFile>('meta.json');
  const n = meta.data?.currentSeason;
  const at = (path: string) => (n === undefined ? null : path);
  const jcRostersPath = n === undefined ? '' : `leagues/fbajc/S${n}/rosters.json`;
  const collegeTxPath = n === undefined ? '' : `leagues/fbajc/S${n}/transactions.json`;
  const dPath = n === undefined ? '' : draftPath(n);
  const fbaPath = n === undefined ? '' : docPath('fba', n);
  const faPath = n === undefined ? '' : docPath('freeAgents', n);
  const fbaTxPath = n === undefined ? '' : docPath('fbaTx', n);
  const boardFile = n === undefined ? '' : boardPath(n - 1);
  const players = useDoc<PlayersFile>(at('players.json'));
  const calendar = useDoc<CalendarFile>(at('calendar.json'));
  const draft = useDoc<DraftFile>(at(dPath));
  const ratings = useDoc<RankingFile>(n === undefined ? null : proRatingsPath(n));
  const lottery = useDoc<LotteryFile>(n === undefined ? null : lotteryPath(n - 1));
  const fba = useDoc<RostersFile>(at(fbaPath));
  const freeAgents = useDoc<FreeAgentsFile>(at(faPath));
  const fbaTx = useDoc<TransactionsFile>(at(fbaTxPath));
  const fbaTeams = useDoc<TeamsFile>(at('leagues/fba/teams.json'));
  const jcRosters = useDoc<RostersFile>(at(jcRostersPath));
  const collegeTeams = useDoc<TeamsFile>(at('leagues/fbajc/teams.json'));
  const board = useDoc<RecruitingFile>(at(boardFile));
  const collegeTx = useDoc<TransactionsFile>(at(collegeTxPath));
  const emptyCollegeTx = useMemo<TransactionsFile | undefined>(() => (n === undefined ? undefined : { league: 'fbajc', season: n, entries: [] }), [n]);
  // The S{n} board is only written by Back to school (slot taken) and Portal; a missing one is created by the first of those.
  const emptyBoard = useMemo<RecruitingFile | undefined>(() => (n === undefined ? undefined : emptyRecruiting(n - 1)), [n]);
  const emptyFbaTx = useMemo<TransactionsFile | undefined>(() => (n === undefined ? undefined : { league: 'fba', season: n, entries: [] }), [n]);
  const emptyFreeAgents = useMemo<FreeAgentsFile | undefined>(() => (n === undefined ? undefined : { league: 'fba', season: n, locked: false, players: [] }), [n]);
  const saving = useSaving();
  const busy = useRef(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'ALL' | Position>('ALL');
  const [listView, setListView] = useState<'declared' | 'rankings'>('declared');
  const [view, setView] = useState<'board' | 'picks'>('board');
  const [needPos, setNeedPos] = useState<Position | null>(null);
  // The pick just made here, announced until it is dismissed.
  const [reveal, setReveal] = useState<Reveal | null>(null);

  // Last season's college results, for each school's record, conference place and honours beside its early entrants. Optional: nothing shows without them.
  const last = useJcDocs(n === undefined ? null : n - 1);
  const lastState = last.state;
  const lastSeasons = useMemo(
    () => (lastState && lastState.results ? schoolSeasons(lastState) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lastState?.results, lastState?.postseason, lastState?.rankings, lastState?.summary, lastState?.teams, lastState?.schedule],
  );

  const required = [players, calendar, collegeTeams];
  const optional = [draft, ratings, lottery, fba, freeAgents, fbaTx, fbaTeams, jcRosters, board, collegeTx];
  const loadError = meta.error ?? required.find(d => d.error)?.error ?? optional.find(d => d.error && !d.missing)?.error;
  if (loadError) return <p className="error">Couldn't load the draft: {loadError.message}</p>;
  if (n === undefined || required.some(d => !d.data) || optional.some(d => !d.data && !d.missing)) return <p className="muted">Loading…</p>;

  const title = <PageHeader kicker="FBA" title={`S${n} draft`} />;
  if (!draft.data) {
    return (
      <section className="stack">
        {title}
        <div className="card">
          <p>Run Adjust Age first.</p>
          <p><Link to="/offseason/adjust-age">Adjust Age ▸</Link></p>
        </div>
      </section>
    );
  }
  if (!fba.data || !jcRosters.data) {
    return <p className="error">Couldn't load the draft: the S{n} rosters are missing.</p>;
  }

  const boardState: DraftBoardState = {
    season: n,
    draft: draft.data,
    rosters: jcRosters.data,
    board: board.data ?? emptyBoard!,
    collegeTeams: collegeTeams.data!,
    players: players.data!,
    collegeTx: collegeTx.data ?? emptyCollegeTx!,
  };
  const draftState: FbaDraftState = {
    season: n,
    calendar: calendar.data!,
    draft: draft.data,
    ratings: ratings.data ?? null,
    lottery: lottery.data ?? null,
    fba: fba.data,
    freeAgents: freeAgents.data ?? emptyFreeAgents!,
    players: players.data!,
    fbaTeams: fbaTeams.data ?? { league: 'fba', teams: [] },
    collegeTeams: collegeTeams.data!,
    tx: fbaTx.data ?? emptyFbaTx!,
  };
  // Documents that don't exist yet are written without a version.
  const versions: Versions = {
    [dPath]: draft.version,
    [jcRostersPath]: jcRosters.version,
    [collegeTxPath]: collegeTx.version,
    [boardFile]: board.version,
    [fbaPath]: fba.version,
    [faPath]: freeAgents.version,
    [fbaTxPath]: fbaTx.version,
    'players.json': players.version,
    'calendar.json': calendar.version,
  };

  const school = (teamId: string) => collegeTeams.data!.teams.find(t => t.teamId === teamId)?.name ?? teamId;
  const proTeam = (teamId: string) => fbaTeams.data?.teams.find(t => t.teamId === teamId)?.name ?? teamId;
  const proAbbr = (teamId: string) => fbaTeams.data?.teams.find(t => t.teamId === teamId)?.abbr ?? teamId;
  const nameOf = (id: string) => collegeName(players.data!, id);
  const proTeamCell = (teamId: string) => {
    const t = fbaTeams.data?.teams.find(x => x.teamId === teamId);
    return t ? <TeamName team={t} season={n} /> : teamId;
  };

  const run = async (make: () => WritesResult): Promise<boolean> => {
    if (busy.current) return false;
    busy.current = true;
    const result = make();
    if (!result.ok) {
      setError(result.problems.join('; '));
      busy.current = false;
      return false;
    }
    setError('');
    try {
      await commitDocs(result.label, result.writes, versions);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      busy.current = false;
    }
  };
  const ctx = () => ({ batchId: newBatchId() });

  const d = draft.data;
  const started = d.started;
  const finished = d.locked;
  const onDraftStep = calendar.data!.steps[currentStepIndex(calendar.data!)]?.id === draftStepId(n);
  const ordered = boardOrder(boardState);
  // Until the draft starts, everyone who could still declare is ranked with those already on the board (the draft scale), so a player can see where
  // he would land before he declares. Early entrants and candidates get a five-level bar from "declare" to "return to school".
  const allCandidates = started ? [] : declareCandidates(boardState);
  // Players set aside as returning to school leave the declare list but stay in the rankings.
  const returningIds = new Set(d.returning ?? []);
  const candidates = allCandidates.filter(c => !returningIds.has(c.playerId));
  const returning = allCandidates.filter(c => returningIds.has(c.playerId));
  const hypothetical = candidateProspects(boardState);
  const outlook = prospectOutlook([...ordered, ...hypothetical], draftState.fba, undefined, d.rankOrder);
  const ranked = rankedProspects(ordered, d.rankOrder);
  // The whole ranking: the board and everyone who could still declare, whatever their status.
  const rankedAll = rankedProspects([...ordered, ...hypothetical], d.rankOrder);
  const declaredIds = new Set(ordered.map(p => p.playerId));
  const outlookTitle = (id: string) => {
    const o = outlook.get(id)!;
    return `${o.signal ? `${clinchLabel(o.signal, 'fba')}: ` : ''}position rank ${o.positionRank} of ${o.spots} ${o.spots === 1 ? 'spot' : 'spots'}; overall rank ${o.overallRank} of ${DEFAULT_OUTLOOK.historyCutoff}`;
  };
  const inTab = (p: DraftProspect) => tab === 'ALL' || p.position === tab;
  const move = (p: DraftProspect, delta: -1 | 1, scope: DraftProspect[] = ordered) => run(() => moveProspectRank(boardState, p.playerId, delta, id => scope.some(x => x.playerId === id && inTab(x))));
  const drafted = new Set(d.picks.flatMap(p => (p.playerId ? [p.playerId] : [])));
  // Once the draft is on, the prospects stay in their ranking order (the commissioner's order included); the same order carries into free agency and the D2 pool.
  const remaining = ranked.filter(p => !drafted.has(p.playerId));

  const prospectTable = (rows: DraftProspect[], actions: (p: DraftProspect) => React.ReactNode) => (
    <div className="table-wrap tall">
      <table className="stat-table" aria-label="Prospects">
        <thead>
          <tr><th>Name</th><th>Pos</th><th>School</th><th>Class</th><th className="num">Rank</th><th className="num">Pos rank</th>{!started && <th className="num">College</th>}{!started && <th><span className="muted">Move</span></th>}<th /></tr>
        </thead>
        <tbody>
          {rows.map(p => (
            <tr key={p.playerId}>
              <td><PlayerName id={p.playerId} name={nameOf(p.playerId)} /></td>
              <td>{p.position}</td>
              <td>{school(p.college)}</td>
              <td>{p.classYear}</td>
              {(() => {
                const o = outlook.get(p.playerId);
                const kind = !started && !p.senior ? o?.signal ?? null : null;
                return (
                  <>
                    <RankCell kind={kind} league="fba" title={kind ? outlookTitle(p.playerId) : undefined}>{o?.overallRank ?? '—'}</RankCell>
                    <td className="num">{o?.positionRank ?? '—'}</td>
                  </>
                );
              })()}
              {!started && <td className="num">{p.collegeRating ?? '—'}</td>}
              {!started && (
                <td className="rank-move">
                  <button type="button" className="btn" disabled={saving || p.playerId === rows[0]?.playerId} aria-label={`Move ${nameOf(p.playerId)} up`} onClick={() => move(p, -1)}>↑</button>
                  <button type="button" className="btn" disabled={saving || p.playerId === rows[rows.length - 1]?.playerId} aria-label={`Move ${nameOf(p.playerId)} down`} onClick={() => move(p, 1)}>↓</button>
                </td>
              )}
              <td>{actions(p)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  /** Everyone ranked on the draft scale, declared or not, with arrows to move a player a place up or down. */
  const rankingsTable = () => {
    const rows = rankedAll.filter(inTab);
    return (
      <>
        <p className="muted">Every prospect and every player who could still declare, on the draft scale. The arrows move a player one place and save the order.</p>
        <div className="table-wrap tall">
          <table className="stat-table" aria-label="Draft rankings">
            <thead>
              <tr><th>Name</th><th>Pos</th><th>School</th><th>Class</th><th className="num">Rank</th><th className="num">Pos rank</th><th className="num">College</th><th>Status</th><th><span className="muted">Move</span></th></tr>
            </thead>
            <tbody>
              {rows.map(p => {
                const o = outlook.get(p.playerId);
                const kind = p.senior ? null : o?.signal ?? null;
                return (
                  <tr key={p.playerId}>
                    <td><PlayerName id={p.playerId} name={nameOf(p.playerId)} /></td>
                    <td>{p.position}</td>
                    <td>{school(p.college)}</td>
                    <td>{p.classYear}</td>
                    <RankCell kind={kind} league="fba" title={kind ? outlookTitle(p.playerId) : undefined}>{o?.overallRank ?? '—'}</RankCell>
                    <td className="num">{o?.positionRank ?? '—'}</td>
                    <td className="num">{p.collegeRating ?? '—'}</td>
                    <td>{p.senior ? 'Senior' : declaredIds.has(p.playerId) ? 'Declared' : returningIds.has(p.playerId) ? 'Returning to school' : 'Not declared'}</td>
                    <td className="rank-move">
                      <button type="button" className="btn" disabled={saving || p.playerId === rows[0]?.playerId} aria-label={`Move ${nameOf(p.playerId)} up in the rankings`} onClick={() => move(p, -1, rankedAll)}>↑</button>
                      <button type="button" className="btn" disabled={saving || p.playerId === rows[rows.length - 1]?.playerId} aria-label={`Move ${nameOf(p.playerId)} down in the rankings`} onClick={() => move(p, 1, rankedAll)}>↓</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <ClinchLegend kinds={rankedAll.map(p => (p.senior ? null : outlook.get(p.playerId)?.signal ?? null))} league="fba" />
      </>
    );
  };

  // A drafted player's age: from the rookie on the team's roster, else from his birth season.
  const pickAge = (owner: string, id: string): number | null => {
    const born = players.data!.players[id]?.birthSeason;
    return fba.data!.teams[owner]?.find(e => e.playerId === id)?.age ?? (born === null || born === undefined ? null : n - born);
  };
  const nowSlot = started && !finished ? onTheClock(d)?.slot : undefined;
  const pickTable = (
    <div className="table-wrap tall">
      <table className="stat-table" aria-label="Picks">
        <thead><tr><th className="rank">Pick</th><th>Team</th><th>Player</th></tr></thead>
        <tbody>
          {[...d.picks].sort((a, b) => a.slot - b.slot).filter(p => finished || p.playerId).map(p => {
            const prospect = d.prospects.find(x => x.playerId === p.playerId);
            return (
              <tr key={p.slot} className={p.slot === nowSlot ? 'now' : undefined}>
                <td className="rank">{p.slot}</td>
                <td>{proTeamCell(p.owner)}{p.owner !== p.originalTeam && ` (from ${proAbbr(p.originalTeam)})`}</td>
                <td>
                  {p.playerId && prospect ? <><PlayerName id={p.playerId} name={nameOf(p.playerId)} /> ({pickAge(p.owner, p.playerId) ?? '—'}, {prospect.position}, {school(prospect.college)})</> : <span className="muted">No selection</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  // Every pick of the draft as a row: the ones made, the one on the clock and the ones still to come.
  const allPicksTable = (
    <div className="table-wrap tall">
      <table className="stat-table" aria-label="All picks">
        <thead><tr><th className="rank">Pick</th><th>Team</th><th>Player</th></tr></thead>
        <tbody>
          {[...d.picks].sort((a, b) => a.slot - b.slot).map(p => {
            const prospect = d.prospects.find(x => x.playerId === p.playerId);
            return (
              <tr key={p.slot} className={p.slot === nowSlot ? 'now' : undefined}>
                <td className="rank">{p.slot}</td>
                <td>{proTeamCell(p.owner)}{p.owner !== p.originalTeam && ` (from ${proAbbr(p.originalTeam)})`}</td>
                <td>
                  {p.playerId && prospect
                    ? <><PlayerName id={p.playerId} name={nameOf(p.playerId)} /> ({pickAge(p.owner, p.playerId) ?? '—'}, {prospect.position}, {school(prospect.college)})</>
                    : <span className="muted">{p.slot === nowSlot ? 'On the clock' : '—'}</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  if (finished) {
    return (
      <section className="stack">
        {title}
        <div className="card headed">
          <p>The S{n} draft is finished.</p>
          {error && <p className="error">{error}</p>}
        </div>
        <div className="card">{pickTable}</div>
      </section>
    );
  }

  if (started) {
    const clock = onTheClock(d);
    const finishProblems = finishDraftProblems(draftState);
    const teamById = (teamId: string) => fbaTeams.data?.teams.find(t => t.teamId === teamId);
    const stagePick = (p: (typeof d.picks)[number]) => ({
      slot: p.slot, team: teamById(p.owner), teamName: proTeam(p.owner), from: p.owner !== p.originalTeam ? proAbbr(p.originalTeam) : null,
    });
    const bySlot = [...d.picks].sort((a, b) => a.slot - b.slot);
    const lastPick = bySlot.filter(p => p.playerId).at(-1);
    const announce = async (p: DraftProspect) => {
      if (!clock) return;
      const made: Reveal = {
        slot: clock.slot, team: teamById(clock.owner), teamName: proTeam(clock.owner), playerId: p.playerId, playerName: nameOf(p.playerId), position: p.position,
        school: school(p.college),
      };
      if (await run(() => draftPick(draftState, p.playerId, ctx()))) setReveal(made);
    };
    return (
      <section className="stack">
        {title}
        {reveal && <PickReveal season={n} pick={reveal} onClose={() => setReveal(null)} />}
        {clock
          ? (
            <DraftStage
              season={n}
              clock={stagePick(clock)}
              total={d.picks.length}
              needs={draftRoster(fba.data.teams[clock.owner] ?? [], n).filter(r => r.need).map(r => r.position)}
              last={lastPick ? { slot: lastPick.slot, teamName: proTeam(lastPick.owner), playerName: nameOf(lastPick.playerId!) } : null}
              next={bySlot.filter(p => !p.playerId && p.slot > clock.slot).slice(0, 4).map(stagePick)}
              suitors={tradeSuitors(d.picks, clock.slot, remaining, fba.data.teams, n).slice(0, 4).map(s => ({
                teamId: s.teamId, team: teamById(s.teamId), teamName: proTeam(s.teamId), abbr: proAbbr(s.teamId), slot: s.slot,
                wants: s.wants.map(w => ({ position: w.position, player: nameOf(w.prospectId) })),
                href: `/trade/fba?team=${clock.owner}&team=${s.teamId}&slot=${clock.slot}`,
              }))}
            />
          )
          : <div className="card clock-card"><p className="muted">Every pick is made.</p></div>}
        {view === 'board' && clock && (
          <DraftTeamRoster
            team={fbaTeams.data?.teams.find(t => t.teamId === clock.owner)}
            entries={fba.data.teams[clock.owner] ?? []}
            season={n}
            kicker={`On the clock · Pick #${clock.slot}`}
            nameOf={nameOf}
            banner={false}
          />
        )}
        <div className="chips" role="group" aria-label="Draft view">
          <button type="button" className="chip" aria-pressed={view === 'board'} onClick={() => setView('board')}>Board</button>
          <button type="button" className="chip" aria-pressed={view === 'picks'} onClick={() => setView('picks')}>All picks</button>
        </div>
        {error && <p className="error">{error}</p>}
        {view === 'picks' && <div className="card">{allPicksTable}</div>}
        {view === 'board' && finishProblems.length === 0 && (
          <div className="card toolbar">
            <button className="btn primary" disabled={saving} onClick={() => run(() => finishDraft(draftState, ctx()))}>Finish the draft</button>
          </div>
        )}
        {view === 'board' && (
          <>
            <div className="card">
              <h2>Teams that need a position</h2>
              <div className="chips" role="group" aria-label="Position needed">
                {POSITIONS.map(pos => (
                  <button key={pos} type="button" className="chip" aria-pressed={needPos === pos} onClick={() => setNeedPos(needPos === pos ? null : pos)}>{pos}</button>
                ))}
              </div>
              {needPos === null
                ? <p className="muted">Pick a position to see which teams still need it and where they pick, for trading up.</p>
                : (() => {
                  const rows = (fbaTeams.data?.teams ?? []).flatMap(t => {
                    const entries = fba.data!.teams[t.teamId];
                    if (!entries) return [];
                    const spot = draftRoster(entries, n).find(r => r.position === needPos)!;
                    if (!spot.need) return [];
                    const slots = d.picks.filter(x => x.owner === t.teamId && !x.playerId).map(x => x.slot).sort((a, b) => a - b);
                    return [{ team: t, slots, held: spot.players }];
                  }).sort((a, b) => (a.slots[0] ?? Infinity) - (b.slots[0] ?? Infinity));
                  return rows.length === 0
                    ? <p className="muted">No team needs a {needPos}.</p>
                    : (
                      <div className="table-wrap">
                        <table className="stat-table" aria-label={`Teams that need a ${needPos}`}>
                          <thead><tr><th>Team</th><th>Picks left</th><th>{needPos} now</th></tr></thead>
                          <tbody>
                            {rows.map(r => (
                              <tr key={r.team.teamId} className={r.team.teamId === clock?.owner ? 'now' : undefined}>
                                <td>{proTeamCell(r.team.teamId)}</td>
                                <td>{r.slots.length > 0 ? r.slots.map(x => `#${x}`).join(', ') : <span className="muted">None</span>}</td>
                                <td>{r.held.length === 0 ? <span className="muted">Open</span> : r.held.map(e => `${nameOf(e.playerId!)} (${e.rating ?? '—'}, contract ended)`).join(', ')}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    );
                })()}
            </div>
            <div className="card">
              <h2>Prospects</h2>
              {remaining.length === 0
                ? <p className="muted">No prospects are left.</p>
                : prospectTable(remaining, p => (
                  <button className="btn" disabled={saving || !clock} onClick={() => announce(p)}>Draft</button>
                ))}
            </div>
            <div className="card">
              <h2>Picks so far</h2>
              {d.picks.some(p => p.playerId) ? pickTable : <p className="muted">No picks yet.</p>}
            </div>
          </>
        )}
      </section>
    );
  }

  const bySchool = new Map<string, typeof candidates>();
  for (const c of candidates) bySchool.set(c.teamId, [...(bySchool.get(c.teamId) ?? []), c]);
  const startProblems = startDraftProblems(draftState);
  return (
    <section className="stack">
      {title}
      <p className="muted">
        The prospects for the S{n} draft. Early entrants can go back to school or into the transfer portal until the draft starts. Everyone who could still declare is
        ranked with them on the draft scale (rating plus class boost), so the colour says how a player would fare: from declare down to return to school.
      </p>
      {error && <p className="error">{error}</p>}
      <div className="card">
        <h2>Prospects</h2>
        <div className="chips" role="group" aria-label="Position filter">
          {(['ALL', ...POSITIONS] as const).map(t => (
            <button key={t} type="button" className="chip" aria-pressed={tab === t} onClick={() => setTab(t)}>{t === 'ALL' ? 'All' : t}</button>
          ))}
        </div>
        <div className="chips" role="group" aria-label="Prospects view">
          <button type="button" className="chip" aria-pressed={listView === 'declared'} onClick={() => setListView('declared')}>Declared</button>
          <button type="button" className="chip" aria-pressed={listView === 'rankings'} onClick={() => setListView('rankings')}>Draft rankings</button>
        </div>
        {listView === 'rankings' ? rankingsTable() : ordered.length === 0
          ? <p className="muted">Nobody has declared yet.</p>
          : prospectTable(ranked.filter(inTab), p => (p.senior
            ? null
            : (
              <>
                <button className="btn" disabled={saving} onClick={() => run(() => backToSchool(boardState, p.playerId, ctx()))}>Back to school</button>
                {' '}
                <button className="btn" disabled={saving} onClick={() => run(() => draftToPortal(boardState, p.playerId, ctx()))}>Portal</button>
              </>
            )))}
        <ClinchLegend kinds={ordered.map(p => (p.senior ? null : outlook.get(p.playerId)?.signal ?? null))} league="fba" />
      </div>
      <div className="card">
        <h2>Declare early entrants</h2>
        {candidates.length === 0
          ? <p className="muted">{returning.length > 0 ? 'Everyone else who is eligible is set aside as returning to school.' : 'Nobody else is eligible to declare.'}</p>
          : <p className="muted">Ranked on the draft scale with everyone on the board. The colour is how well the player would fare if he declared.</p>}
        {candidates.length === 0
          ? null
          : [...bySchool.entries()].map(([teamId, list]) => (
            <div key={teamId} className="group">
              <h3>{school(teamId)}</h3>
              {lastSeasons?.get(teamId) && <SchoolSeasonNote season={n - 1} s={lastSeasons.get(teamId)!} nameOf={nameOf} />}
              <ul className="plain-list tight" aria-label={`${school(teamId)} early entrants`}>
                {list.map(c => (
                  <li key={c.playerId}>
                    <PlayerName id={c.playerId} name={nameOf(c.playerId)} />, {c.classYear} {c.position}{c.rating !== null && `, ${c.rating}`}{' '}
                    <CandidateSignal outlook={outlook.get(c.playerId)} title={outlookTitle(c.playerId)} />{' '}
                    <button className="btn" disabled={saving} onClick={() => run(() => declare(boardState, c.playerId, ctx()))}>Declare</button>
                    {' '}
                    <button className="btn" disabled={saving} onClick={() => run(() => enterPortal(boardState, c.playerId, ctx()))}>Portal</button>
                    {' '}
                    <button className="btn" disabled={saving} onClick={() => run(() => setReturning(boardState, c.playerId, true))}>Return to school</button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        <ClinchLegend kinds={candidates.map(c => outlook.get(c.playerId)?.signal ?? null)} league="fba" />
        {returning.length > 0 && (
          <div className="group">
            <h3>Returning to school · {returning.length}</h3>
            <p className="muted">Set aside for now. They can still enter the transfer portal later from the portal page.</p>
            <ul className="plain-list tight" aria-label="Returning to school">
              {returning.map(c => (
                <li key={c.playerId}>
                  <PlayerName id={c.playerId} name={nameOf(c.playerId)} />, {school(c.teamId)}, {c.classYear} {c.position}{c.rating !== null && `, ${c.rating}`}{' '}
                  <button className="btn" disabled={saving} onClick={() => run(() => setReturning(boardState, c.playerId, false))}>Undo</button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <div className="card">
        <h2>Start the draft</h2>
        {onDraftStep && (
          <p>
            <button className="btn primary" disabled={saving || startProblems.length > 0} onClick={() => run(() => startDraft(draftState, ctx()))}>Start the draft</button>
          </p>
        )}
        {startProblems.length > 0 && <ul className="plain-list tight" aria-label="Before the draft can start">{startProblems.map(p => <li key={p} className="muted">{p}</li>)}</ul>}
      </div>
    </section>
  );
}

/** A candidate's five-level signal: the colour swatch, the label and where he would rank if he declared. */
function CandidateSignal({ outlook, title }: { outlook: ProspectOutlook | undefined; title: string }) {
  if (!outlook?.signal) return null;
  return (
    <span className={`signal-chip clinch-${outlook.signal}`} title={title}>
      <span className="clinch-swatch" aria-hidden="true" />
      {clinchLabel(outlook.signal, 'fba')} · #{outlook.overallRank} overall, #{outlook.positionRank} at the position
    </span>
  );
}

/** A school's last season in a line or two: its record, where it finished in the conference, what it won, and its players' honours. */
function SchoolSeasonNote({ season, s, nameOf }: { season: number; s: SchoolSeason; nameOf: (id: string) => string }) {
  const place = `${s.tied ? 'T-' : ''}${ordinal(s.place)} of ${s.confSize} in the ${groupLabel('fbajc', s.conference)}`;
  const players = s.playerHonors.map(h => `${nameOf(h.playerId)}, ${h.honor}`);
  return (
    <p className="muted school-season" aria-label="Last season">
      <strong>S{season}: {s.record}</strong> ({s.confRecord} in conference), {place}
      {s.honors.length > 0 && <> · {s.honors.join(' · ')}</>}
      {players.length > 0 && <> · {players.join(' · ')}</>}
    </p>
  );
}
