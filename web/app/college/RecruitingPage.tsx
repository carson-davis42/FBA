import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { boardPath, currentClassBoardSeason, recruitingWrites, type RecruitingResult } from '../../engine/college/state';
import { schoolSuccessScores } from '../../engine/college/schoolFit';
import type { JcSchoolHistoryFile, MetaFile, RecruitingFile } from '../../engine/shared/types';
import { useDoc, useHistory, useSaving } from '../api';
import { PageHeader } from '../components/PageHeader';
import { commitDocs } from '../roster/commit';
import { useAutosaveDoc } from '../useAutosaveDoc';
import { BoardTab } from './BoardTab';
import { ClassTab } from './ClassTab';
import { SetupPanel } from './SetupPanel';
import { TeamScoresTab } from './TeamScoresTab';
import { useRecruitingState } from './useRecruitingState';
import '../pages/roster.css';
import './college.css';

/**
 * FBAJC recruiting (/league/fbajc/recruiting?class=): Create Class and the recruiting board of one class.
 * In calendar season n that is the class that plays this season (S{n}, board S{n-1}) or the next one (S{n+1}, board S{n}).
 * Without `?class=` the page opens on the current class when its board exists, else on the next class.
 */
export function RecruitingPage() {
  const [params, setParams] = useSearchParams();
  const meta = useDoc<MetaFile>('meta.json');
  const n = meta.data?.currentSeason;
  const asked = Number(params.get('class'));
  const askedValid = n !== undefined && (asked === n || asked === n + 1);
  // Only when `?class=` doesn't say, the default depends on whether the current class's board exists.
  const current = useDoc<RecruitingFile>(n === undefined || askedValid ? null : boardPath(currentClassBoardSeason(n)));
  let classOf: number | undefined;
  if (n !== undefined) {
    if (askedValid) classOf = asked;
    else if (current.data) classOf = n;
    else if (current.missing || current.error) classOf = n + 1;
  }
  const boardSeason = classOf === undefined ? undefined : classOf - 1;
  const load = useRecruitingState(boardSeason);
  const saving = useSaving();
  const path = boardSeason === undefined ? '' : boardPath(boardSeason);
  const autosave = useAutosaveDoc<RecruitingFile>(path, load.state?.recruiting, load.versions[path] ?? null);
  const [actionError, setActionError] = useState('');
  // Each school's success score (recent and historic) helps pick a school for a player. It only decorates the board: a missing history just leaves it out.
  const past = useHistory('fbajc');
  const schoolHistory = useDoc<JcSchoolHistoryFile>('leagues/fbajc/schoolHistory.json');
  const teamList = load.state?.teams.teams;
  const success = useMemo(
    () => (teamList && n !== undefined && past.seasons ? schoolSuccessScores(teamList, schoolHistory.data ?? null, past.seasons, n - 1) : null),
    [teamList, n, past.seasons, schoolHistory.data],
  );

  if (meta.error) return <p className="error">Couldn't load recruiting: {meta.error.message}</p>;
  if (load.error) return <p className="error">Couldn't load recruiting: {load.error.message}</p>;
  if (n === undefined || classOf === undefined || (!load.state && !load.setup)) return <p className="muted">Loading…</p>;
  const head = (
    <PageHeader
      kicker="FBAJC"
      title={`FBAJC recruiting · Class of S${classOf}`}
      actions={(
        <>
        <Link to="/history/fbajc/recruiting">Past classes ▸</Link>{' '}
        <label className="muted">
          Class{' '}
          <select aria-label="Class" value={classOf} onChange={e => setParams({ class: e.target.value })}>
            <option value={n}>S{n} class</option>
            <option value={n + 1}>S{n + 1} class</option>
          </select>
        </label>
        </>
      )}
    />
  );
  // Before the season's college rosters exist the board is still shown, read-only, under the setup card.
  const readOnly = !load.state;
  const base = load.state ?? load.preview!;
  const recruiting = readOnly ? base.recruiting : autosave.doc ?? base.recruiting;
  const state = { ...base, recruiting };
  const versions = { ...load.versions, [path]: autosave.version };
  const run = async (result: RecruitingResult) => {
    if (readOnly) return;
    if (!result.ok) {
      setActionError(result.problems.join('; '));
      return;
    }
    setActionError('');
    try {
      await commitDocs(result.label, recruitingWrites(result), versions);
    } catch (e) {
      setActionError((e as Error).message);
    }
  };
  // The class that plays this season was created last season: it has a Board (and the team scores), but no Class tab.
  const boardOnly = classOf === n;
  const wanted = params.get('tab');
  const tab = wanted === 'scores' ? 'scores' : boardOnly ? 'board' : wanted === 'class' || wanted === 'board' ? wanted : recruiting.created ? 'board' : 'class';
  const tabLink = (id: 'board' | 'class' | 'scores', label: string) => (
    <Link role="tab" aria-selected={tab === id} className={tab === id ? 'active' : ''} to={`/league/fbajc/recruiting?class=${classOf}&tab=${id}`}>{label}</Link>
  );

  return (
    <section className="stack">
      {head}
      {readOnly && <SetupPanel season={n} setup={load.setup!} versions={load.versions} />}
      {readOnly && <p className="muted">This board is read-only until the S{n} college rosters are set up.</p>}
      <div className="subnav" role="tablist">{tabLink('board', 'Board')}{!boardOnly && tabLink('class', 'Class')}{tabLink('scores', 'Team scores')}</div>
      {recruiting.locked && <p className="muted">Recruiting for this class is finished.</p>}
      {autosave.error && <p className="error">{autosave.error}</p>}
      {actionError && <p className="error">{actionError}</p>}
      <fieldset className="readonly" disabled={readOnly}>
        {tab === 'class'
          ? <ClassTab state={state} saving={saving} onDraft={readOnly ? () => undefined : autosave.update} onRun={run} />
          : tab === 'scores'
            ? <TeamScoresTab state={state} />
            : <BoardTab state={state} saving={saving} onRun={run} rng={Math.random} success={success} />}
      </fieldset>
    </section>
  );
}
