import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  addProjections, commit, commitPreview, decommit, heldSpot, projectionShares, reaffirm, removeProjection, uncommitted,
} from '../../engine/college/recruiting';
import { collegeName, playsThisSeason, schoolAbbr, schoolName, type RecruitingResult, type RecruitingState } from '../../engine/college/state';
import { fillWalkOns, openSpots, walkOnProblem } from '../../engine/college/walkOns';
import type { Rng } from '../../engine/d2/random';
import { POSITIONS } from '../../engine/roster/rules';
import { portalByRating } from '../../engine/college/portal';
import { schoolFits, SUCCESS_MAX, type SchoolSuccess } from '../../engine/college/schoolFit';
import { classByRanking } from '../../engine/college/recruiting';
import type { PortalPlayer, Position, Prospect, Team } from '../../engine/shared/types';
import { newBatchId } from '../roster/commit';
import '../pages/roster.css';
import './college.css';
import '../offseason/offseason.css';
import { PlayerName } from '../components/PlayerName';
import { School } from './School';
import { TeamMark } from '../components/TeamMark';

type Status = 'all' | 'open' | 'committed';
type Picking = { playerId: string; mode: 'project' | 'commit' };

const STATUS: [Status, string][] = [['all', 'Everyone'], ['open', 'Uncommitted'], ['committed', 'Committed']];

interface Props {
  state: RecruitingState;
  saving: boolean;
  onRun: (result: RecruitingResult) => void;
  /** Random source for walk-on ratings; pages use Math.random. */
  rng?: Rng;
  /** Each school's success score, for ordering and describing the schools when picking one. */
  success?: ReadonlyMap<string, SchoolSuccess> | null;
}

/** The recruiting board: the class and the transfer portal, with projections, commits and decommits. */
export function BoardTab({ state, saving, onRun, rng = Math.random, success = null }: Props) {
  const [pos, setPos] = useState<'ALL' | Position>('ALL');
  const [status, setStatus] = useState<Status>('all');
  const [search, setSearch] = useState('');
  const [picking, setPicking] = useState<Picking | null>(null);
  const doc = state.recruiting;
  if (!doc.created && doc.portal.length === 0) {
    // The current class is board-only (no Class tab), so it cannot be created from here.
    if (playsThisSeason(state)) return <p className="muted">The S{doc.classOf} class board doesn't exist yet. Import it, or create it in the previous season.</p>;
    return (
      <p className="muted">
        Create the S{doc.classOf} class first. <Link to={`/league/fbajc/recruiting?class=${doc.classOf}&tab=class`}>Go to the class ▸</Link>
      </p>
    );
  }
  const locked = doc.locked;
  const name = (id: string) => collegeName(state.players, id);
  const open = uncommitted(doc);
  const needle = search.trim().toLowerCase();
  const shown = (p: Prospect) =>
    (pos === 'ALL' || p.position === pos)
    && (status === 'all' || (status === 'committed') === (p.committedTo !== null))
    && name(p.playerId).toLowerCase().includes(needle);
  const run = (result: RecruitingResult) => {
    setPicking(null);
    onRun(result);
  };
  const spots = openSpots(state.rosters);
  const walkOnBlock = playsThisSeason(state)
    ? {
      problem: locked ? walkOnProblem(state) ?? 'The board is locked' : walkOnProblem(state),
      label: spots === 0 ? 'Fill open spots with walk-ons' : `Fill ${spots} open ${spots === 1 ? 'spot' : 'spots'} with walk-ons`,
    }
    : null;
  const picked = picking ? [...doc.recruits, ...doc.portal].find(p => p.playerId === picking.playerId) ?? null : null;

  // A player's rank is his place in his group (the class or the portal), so it stays the same while the filters narrow the list.
  const rankOf = new Map<string, number>([...doc.recruits, ...doc.portal].map(p => [p.playerId, 0]));
  const classList = classByRanking(doc.recruits);
  classList.forEach((p, i) => rankOf.set(p.playerId, i + 1));
  const portal = portalByRating(state);
  portal.forEach((p, i) => rankOf.set(p.playerId, i + 1));
  const row = (p: Prospect | PortalPlayer) => {
    // A commitment Adjust Age held back: a returning player still holds the spot, so the commitment waits to be reaffirmed.
    const held = heldSpot(state, p.playerId);
    return (
    <tr key={p.playerId} className={held ? 'board-held' : undefined}>
      <td className="n">{rankOf.get(p.playerId)}</td>
      <td><PlayerName id={p.playerId} name={name(p.playerId)} /></td>
      <td>{p.position}</td>
      <td>{p.classYear}</td>
      <td>{p.stars !== null ? `${p.stars}★` : '—'}</td>
      <td className="n">{p.rating ?? '—'}</td>
      {'fromTeam' in p && <td><School state={state} teamId={p.fromTeam} /></td>}
      <td>
        {p.committedTo ? (
          <>
            <strong>Committed: <School state={state} teamId={p.committedTo} /></strong>
            {held && (
              <span className="held-note">
                {held.holderId
                  ? `Not on the roster yet: ${name(held.holderId)} still holds the ${p.position} spot`
                  : `Not on the roster yet: the ${p.position} spot is open`}
              </span>
            )}
          </>
        ) : (
          <span className="shares">
            {projectionShares(p).map(s => (
              <span key={s.teamId} className="tag">
                {`${s.pct}% `}<School state={state} teamId={s.teamId} variant="abbr" size={16} />
                {!locked && (
                  <button
                    type="button" className="tag-x" disabled={saving}
                    aria-label={`Remove a ${schoolAbbr(state, s.teamId)} projection for ${name(p.playerId)}`}
                    onClick={() => run(removeProjection(state, p.playerId, s.teamId))}
                  >
                    −
                  </button>
                )}
              </span>
            ))}
            {Object.keys(p.projections).length === 0 && <span className="muted">No projections</span>}
          </span>
        )}
      </td>
      <td className="actions">
        {!locked && !p.committedTo && (
          <>
            <button type="button" className="btn" disabled={saving} aria-label={`Add a projection for ${name(p.playerId)}`}
              onClick={() => setPicking({ playerId: p.playerId, mode: 'project' })}>+</button>{' '}
            <button type="button" className="btn" disabled={saving} aria-label={`Commit ${name(p.playerId)}`}
              onClick={() => setPicking({ playerId: p.playerId, mode: 'commit' })}>Commit</button>
          </>
        )}
        {!locked && held && (
          <>
            <button type="button" className="btn primary" disabled={saving} aria-label={`Reaffirm commitment for ${name(p.playerId)}`}
              title={held.holderId ? `${name(held.holderId)} enters the transfer portal` : undefined}
              onClick={() => run(reaffirm(state, p.playerId, { batchId: newBatchId() }))}>Reaffirm commitment</button>{' '}
          </>
        )}
        {!locked && p.committedTo && (
          <button type="button" className="btn" disabled={saving} aria-label={`Decommit ${name(p.playerId)}`}
            onClick={() => run(decommit(state, p.playerId, { batchId: newBatchId() }))}>Decommit</button>
        )}
      </td>
    </tr>
    );
  };

  const head = (portal: boolean) => (
    <thead>
      <tr>
        <th className="n">#</th><th>Name</th><th>Pos</th><th>Yr</th><th>Stars</th><th className="n">Rtg</th>{portal && <th>From</th>}<th>Projections</th>
        <th><span className="muted">Actions</span></th>
      </tr>
    </thead>
  );

  return (
    <div className="stack">
      <p className="muted">{`${doc.recruits.length - open.recruits.length} of ${doc.recruits.length} committed · ${open.portal.length} in the portal`}</p>
      {walkOnBlock && (
        <div className="walk-ons card toolbar">
          <button
            type="button" className="btn primary" disabled={saving || walkOnBlock.problem !== null}
            onClick={() => run(fillWalkOns(state, rng, { batchId: newBatchId() }))}
          >
            {walkOnBlock.label}
          </button>
          {walkOnBlock.problem && <p className="muted">{walkOnBlock.problem}</p>}
        </div>
      )}
      <div className="card filters">
      <div className="chips" role="group" aria-label="Position filter">
        {(['ALL', ...POSITIONS] as ('ALL' | Position)[]).map(p => (
          <button key={p} type="button" className={`chip${pos === p ? ' on' : ''}`} aria-pressed={pos === p} onClick={() => setPos(p)}>{p === 'ALL' ? 'All' : p}</button>
        ))}
      </div>
      <div className="chips" role="group" aria-label="Commitment filter">
        {STATUS.map(([s, label]) => (
          <button key={s} type="button" className={`chip${status === s ? ' on' : ''}`} aria-pressed={status === s} onClick={() => setStatus(s)}>{label}</button>
        ))}
        <input className="college-search" aria-label="Search names" placeholder="Search names" value={search} onChange={e => setSearch(e.target.value)} />
      </div>
      </div>
      {picking && picked && (
        <SchoolPicker
          state={state} prospect={picked} mode={picking.mode} saving={saving} success={success} onClose={() => setPicking(null)}
          onPick={teamId => run(commit(state, picked.playerId, teamId, { batchId: newBatchId() }))}
          onProject={teamIds => run(addProjections(state, picked.playerId, teamIds))}
        />
      )}
      <div className="card">
      <h2>Class of S{doc.classOf} · {doc.recruits.length}</h2>
      <div className="table-wrap tall">
        <table className="stat-table board-table" aria-label={`Class of S${doc.classOf}`}>
          {head(false)}
          <tbody>{classList.filter(shown).map(row)}</tbody>
        </table>
      </div>
      </div>
      <div className="card">
      <h2>Transfer portal · {doc.portal.length}</h2>
      <p><Link to="/league/fbajc/portal">Open the transfer portal page ▸</Link></p>
      {doc.portal.length === 0 ? <p className="muted">Nobody is in the portal.</p> : (
        <div className="table-wrap tall">
          <table className="stat-table board-table" aria-label="Transfer portal">
            {head(true)}
            <tbody>{portal.filter(shown).map(row)}</tbody>
          </table>
        </div>
      )}
      </div>
    </div>
  );
}

/** Picks a school: every school by conference (projected schools first when committing). Committing shows who holds the spot first. */
function SchoolPicker({ state, prospect, mode, saving, success, onPick, onProject, onClose }: {
  state: RecruitingState; prospect: Prospect; mode: 'project' | 'commit'; saving: boolean; success: ReadonlyMap<string, SchoolSuccess> | null;
  onPick: (teamId: string) => void; onProject: (teamIds: string[]) => void; onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  // Projecting takes several at once: each click adds one (a school clicked twice counts twice), and one button saves them all.
  const [pending, setPending] = useState<string[]>([]);
  const [chosen, setChosen] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  // Opening the picker takes the page to it (it sits above the tables), ready to type a school.
  useEffect(() => {
    box.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    search.current?.focus({ preventScroll: true });
  }, [prospect.playerId, mode]);
  const who = collegeName(state.players, prospect.playerId);
  const needle = query.trim().toLowerCase();
  const projected = new Set(Object.keys(prospect.projections));
  // Every school, best fit first: an open spot at his position counts most, then a school he would upgrade, then its success score.
  const fits = schoolFits(state, prospect, success);
  const fitOf = new Map(fits.map(f => [f.teamId, f]));
  const first: Team[] = [];
  const rest: Team[] = [];
  for (const f of fits) {
    const t = state.teams.teams.find(x => x.teamId === f.teamId)!;
    if (!`${t.name} ${t.abbr}`.toLowerCase().includes(needle)) continue;
    if (mode === 'commit' && projected.has(t.teamId)) first.push(t);
    else rest.push(t);
  }
  const preview = mode === 'commit' && chosen ? commitPreview(state, prospect.playerId, chosen) : null;
  const schoolButton = (t: Team) => {
    const f = fitOf.get(t.teamId)!;
    const label = { open: 'Open', upgrade: 'Upgrade', filled: 'Filled', taken: 'Taken' }[f.need.kind];
    const detail = `${f.need.note}${f.success ? ` · Success ${f.success.score}/${SUCCESS_MAX} (recent ${f.success.recent}, historic ${f.success.historic})` : ''} · Fit ${f.fit}`;
    return (
      <button
        key={t.teamId} type="button" className={`chip fit-chip${chosen === t.teamId ? ' on' : ''}`} disabled={saving} aria-label={t.name} title={detail}
        onClick={() => (mode === 'project' ? setPending(p => [...p, t.teamId]) : setChosen(t.teamId))}
      >
        <TeamMark team={t} season={state.season} size={18} silent />{t.name}
        {mode === 'project' && pending.includes(t.teamId) && <span className="success-tag">×{pending.filter(x => x === t.teamId).length}</span>}
        <span className={`need-tag need-${f.need.kind}`}>{label}</span>
        {f.success && <span className="success-tag">{f.success.score}</span>}
      </button>
    );
  };
  return (
    <div ref={box} className="card picker" role="dialog" aria-label={`${mode === 'project' ? 'Project' : 'Commit'} ${who}`}>
      <div className="toolbar">
        <h3>{mode === 'project' ? 'Add a projection' : 'Commit'} · <PlayerName id={prospect.playerId} name={who} /></h3>
        <button type="button" className="btn" onClick={onClose}>Close</button>
      </div>
      <input ref={search} className="college-search" aria-label="Search schools" placeholder="Search schools" value={query} onChange={e => setQuery(e.target.value)} />
      {first.length > 0 && (
        <>
          <h4>Projected</h4>
          <div className="chips">{first.map(schoolButton)}</div>
        </>
      )}
      {rest.length > 0 && (
        <>
          <h4>Best fit</h4>
          <p className="muted">
            {`Needs at ${prospect.position}: Open = no one holds the spot${state.recruiting.classOf === state.season ? '' : ' or a senior leaves'}; Upgrade = he is rated above the holder. `}
            The number is the school's success score out of {SUCCESS_MAX} (recent success 30, historic 20).
          </p>
          <div className="chips">{rest.map(schoolButton)}</div>
        </>
      )}
      {mode === 'project' && (
        <div className="picker-preview">
          <span className="shares">
            {pending.length === 0 ? <span className="muted">Click schools to add several projections, then save them together.</span>
              : [...new Set(pending)].map(id => (
                <span key={id} className="tag">
                  {`${pending.filter(x => x === id).length}× ${schoolAbbr(state, id)}`}
                  <button type="button" className="tag-x" aria-label={`Take back a ${schoolAbbr(state, id)} projection`}
                    onClick={() => setPending(p => { const i = p.lastIndexOf(id); return [...p.slice(0, i), ...p.slice(i + 1)]; })}>−</button>
                </span>
              ))}
          </span>
          <button type="button" className="btn primary" disabled={pending.length === 0 || saving} onClick={() => onProject(pending)}>
            {pending.length === 1 ? 'Add 1 projection' : `Add ${pending.length} projections`}
          </button>
        </div>
      )}
      {preview && (
        <div className="picker-preview">
          <span className={preview.ok ? undefined : 'error'}>{preview.text}</span>
          <button type="button" className="btn primary" disabled={!preview.ok || saving} onClick={() => onPick(chosen!)}>Confirm commit</button>
        </div>
      )}
    </div>
  );
}
