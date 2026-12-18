import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { collegeName } from '../../engine/college/state';
import { draftPath } from '../../engine/offseason/adjustAge';
import {
  finishProRatings, proMembershipBlockers, proRatingsPath, startProRatings, withCurrentPrev, syncProRatings, type ProRatingsState,
} from '../../engine/offseason/proRatings';
import { docPath } from '../../engine/roster/state';
import type { WritesResult } from '../../engine/season/moves';
import { seasonDocPath } from '../../engine/season/state';
import type {
  CalendarFile, DraftFile, MetaFile, PlayersFile, RankingFile, RatingPauseFile, RostersFile, ScheduleFile, TeamsFile, TransactionsFile,
} from '../../engine/shared/types';
import { useDoc, useSaving, type Versions } from '../api';
import { PageHeader } from '../components/PageHeader';
import { RankingTable } from '../rank/RankingTable';
import { commitDocs, newBatchId } from '../roster/commit';
import { useAutosaveDoc } from '../useAutosaveDoc';
import '../pages/roster.css';
import '../offseason/offseason.css';

/**
 * Adjust Pro Ratings (/league/fba/ratings): rank every FBA roster player, best first, then give each a new
 * rating. Suggestions come from last season's finished reset, else its last ratings pause (the ratings after the season was played), else the current roster ratings.
 */
export function ProRatingsPage() {
  const meta = useDoc<MetaFile>('meta.json');
  const n = meta.data?.currentSeason;
  const at = (path: string) => (n === undefined ? null : path);
  const ratingsPath = n === undefined ? '' : proRatingsPath(n);
  const fbaPath = n === undefined ? '' : docPath('fba', n);
  const txPath = n === undefined ? '' : docPath('fbaTx', n);
  const dPath = n === undefined ? '' : draftPath(n);
  const players = useDoc<PlayersFile>(at('players.json'));
  const calendar = useDoc<CalendarFile>(at('calendar.json'));
  const fba = useDoc<RostersFile>(at(fbaPath));
  const prevFba = useDoc<RostersFile>(n === undefined ? null : docPath('fba', n - 1));
  const tx = useDoc<TransactionsFile>(at(txPath));
  const draft = useDoc<DraftFile>(at(dPath));
  const ratings = useDoc<RankingFile>(at(ratingsPath));
  const prevRatings = useDoc<RankingFile>(n === undefined ? null : proRatingsPath(n - 1));
  const collegeTeams = useDoc<TeamsFile>(at('leagues/fbajc/teams.json'));
  const fbaTeams = useDoc<TeamsFile>(at('leagues/fba/teams.json'));
  const schedule = useDoc<ScheduleFile>(n === undefined ? null : seasonDocPath('schedule', 'fba', n - 1));
  const afterGame = schedule.data?.pauses.filter(p => p.kind === 'ratings').at(-1)?.afterGame;
  const pauseDoc = useDoc<RatingPauseFile>(n === undefined || afterGame === undefined ? null : seasonDocPath('ratingPause', 'fba', n - 1, afterGame));
  const emptyTx = useMemo<TransactionsFile | undefined>(() => (n === undefined ? undefined : { league: 'fba', season: n, entries: [] }), [n]);
  const autosave = useAutosaveDoc<RankingFile>(ratingsPath, ratings.data, ratings.version);
  const saving = useSaving();
  const busy = useRef(false);
  const [error, setError] = useState('');

  const required = [players, calendar, fba, collegeTeams];
  const optional = [prevFba, tx, draft, ratings, prevRatings, fbaTeams, schedule];
  const loadError = meta.error ?? required.find(d => d.error)?.error
    ?? [...optional, pauseDoc].find(d => d.error && !d.missing)?.error;
  const title = <PageHeader kicker="FBA" title={n === undefined ? 'FBA ratings reset' : `S${n} FBA ratings reset`} />;
  if (loadError) return <p className="error">Couldn't load the pro ratings: {loadError.message}</p>;
  if (
    n === undefined || required.some(d => !d.data) || optional.some(d => !d.data && !d.missing)
    || (afterGame !== undefined && !pauseDoc.data && !pauseDoc.missing)
  ) return <p className="muted">Loading…</p>;

  const saved = autosave.doc ?? ratings.data ?? null;
  const state: ProRatingsState = {
    season: n,
    calendar: calendar.data!,
    fba: fba.data!,
    prevFba: prevFba.data ?? null,
    draft: draft.data ?? null,
    players: players.data!,
    collegeTeams: collegeTeams.data!,
    ratings: saved,
    prevRatings: prevRatings.data ?? null,
    pause: pauseDoc.data ?? null,
    tx: tx.data ?? emptyTx!,
  };
  // Prev shows where each player finished last season, also on a list started before it did; the next edit saves it.
  const doc = saved ? withCurrentPrev(saved, state) : null;
  // Documents that don't exist yet are written without a version.
  const versions: Versions = {
    [ratingsPath]: doc ? autosave.version : ratings.version,
    [fbaPath]: fba.version,
    [dPath]: draft.version,
    [txPath]: tx.version,
    'calendar.json': calendar.version,
  };
  const teamOf = (team: string | null) => (team === null ? 'Prospect' : fbaTeams.data?.teams.find(t => t.teamId === team)?.name ?? team);

  const run = async (make: () => WritesResult) => {
    if (busy.current) return;
    busy.current = true;
    const result = make();
    if (!result.ok) {
      setError(result.problems.join('; '));
      busy.current = false;
      return;
    }
    setError('');
    try {
      await commitDocs(result.label, result.writes, versions);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      busy.current = false;
    }
  };

  if (!doc) {
    return (
      <section className="stack">
        {title}
        <div className="card">
          <p className="muted">
            Rank every FBA player, best first, starting from last season's ratings. Once everyone is ranked, give each
            a new rating; the app suggests the rating that held the same rank in last season's reset.
          </p>
          <button className="btn primary" disabled={saving} onClick={() => run(() => startProRatings(state))}>Start the pro ratings reset</button>
        </div>
        {error && <p className="error">{error}</p>}
      </section>
    );
  }

  const blockers = proMembershipBlockers(state);
  return (
    <section className="stack">
      {title}
      {doc.locked && <div className="card"><p className="muted">Pro ratings are finished. <Link to="/league/fba/draft">Draft board ▸</Link></p></div>}
      {autosave.error && <p className="error">{autosave.error}</p>}
      {error && <p className="error">{error}</p>}
      {!doc.locked && blockers.length > 0 && (
        <div className="card toolbar"><button className="btn" disabled={saving} onClick={() => run(() => syncProRatings(state))}>Sync list</button></div>
      )}
      <RankingTable
        doc={doc}
        name={id => collegeName(state.players, id)}
        teamLabel={teamOf}
        otherLabel="College"
        onChange={change => autosave.update(cur => change(withCurrentPrev(cur, state)))}
        extraBlockers={blockers}
        finishLabel="Finish ratings"
        onFinish={() => run(() => finishProRatings(state, { batchId: newBatchId() }))}
        busy={saving}
      />
    </section>
  );
}
