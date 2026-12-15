import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  addNominees, candidates, CLASS_SIZE, editNominee, freeNameCard, HOF_PATH, HOF_STEP, induct, NOMINEE_CAP, prefillCard, removeNominee,
} from '../../engine/offseason/hallOfFame';
import { calendarProblem, type WritesResult } from '../../engine/season/moves';
import { rankCandidates, rankNominees } from '../../engine/offseason/deserving';
import type { AwardCountsFile, CalendarFile, HallOfFameFile, HofCard, MetaFile, PlayerBiosFile, PlayersFile, TransactionsFile, TeamsFile } from '../../engine/shared/types';
import { useDoc, useHistory, useSaving } from '../api';
import { PageHeader } from '../components/PageHeader';
import { SkippedWarning } from '../history/PlayerLink';
import { commitDocs, newBatchId } from '../roster/commit';
import '../pages/roster.css';
import './offseason.css';
import { idForName, uniqueNameIndex } from '../components/LinkedPlayers';
import { PlayerName } from '../components/PlayerName';

type Tab = 'hall' | 'nominees';

/** A nominee's identity for the induct ticks: the player id, or the name when the card isn't linked. */
const cardKey = (card: HofCard): string => card.playerId ?? `name:${card.name.trim().toLowerCase()}`;

const linesOf = (text: string): string[] => text.split('\n').map(l => l.trim()).filter(l => l !== '');

function Card({ card, index, children }: { card: HofCard; index: Map<string, string>; children?: React.ReactNode }) {
  return (
    <div className="hof-card">
      <h3><PlayerName id={card.playerId ?? idForName(index, card.name)} name={card.name} /></h3>
      <div className="muted">Retired {card.retiredSeason}</div>
      {children}
    </div>
  );
}

/**
 * The offseason Hall of Fame tool (/league/fba/hall-of-fame): the nominee list with candidates and induction. It opens on
 * the nominees; `?tab=hall` shows only a link to the Hall of Fame in History, where the inducted classes live.
 */
export function HallOfFamePage() {
  const [params] = useSearchParams();
  const meta = useDoc<MetaFile>('meta.json');
  const n = meta.data?.currentSeason;
  const calendar = useDoc<CalendarFile>(n === undefined ? null : 'calendar.json');
  const players = useDoc<PlayersFile>(n === undefined ? null : 'players.json');
  const hof = useDoc<HallOfFameFile>(n === undefined ? null : HOF_PATH);
  const txPath = n === undefined ? null : `leagues/fba/S${n}/transactions.json`;
  const tx = useDoc<TransactionsFile>(txPath);
  const bios = useDoc<PlayerBiosFile>('leagues/fba/playerBios.json');
  const counts = useDoc<AwardCountsFile>('leagues/fba/awardCounts.json');
  const d2Teams = useDoc<TeamsFile>('leagues/fbad2/teams.json');
  const history = useHistory('fba');
  const saving = useSaving();
  const [picked, setPicked] = useState<string[]>([]);
  const [inductees, setInductees] = useState<string[]>([]);
  const [name, setName] = useState('');
  const [retiredSeason, setRetiredSeason] = useState('');
  const [actionError, setActionError] = useState('');

  const list = useMemo(() => (hof.data && players.data ? candidates(hof.data, players.data) : []), [hof.data, players.data]);
  const nameIndex = useMemo(() => (players.data ? uniqueNameIndex(players.data) : new Map<string, string>()), [players.data]);

  const err = meta.error ?? calendar.error ?? players.error ?? tx.error ?? (hof.missing ? undefined : hof.error) ?? (bios.missing ? undefined : bios.error) ?? (counts.missing ? undefined : counts.error) ?? history.error;
  if (err) return <p className="error">Couldn't load the Hall of Fame: {err.message}</p>;
  if (hof.missing) {
    return <section className="stack"><PageHeader kicker="FBA" title="Hall of Fame" /><div className="card"><p>Import the Hall of Fame first: run "npm run import -- --hall-of-fame" in web/.</p></div></section>;
  }
  if (n === undefined || !calendar.data || !players.data || !hof.data || !tx.data || (!bios.data && !bios.missing) || (!counts.data && !counts.missing) || !history.seasons) return <p className="muted">Loading…</p>;
  const doc = hof.data;
  const cal = calendar.data;
  const summaries = history.seasons;
  const bioOf = (id: string) => bios.data?.bios.find(b => b.playerId === id) ?? null;
  // Candidates from most to least deserving: personal awards, then team awards, then seasons in the FBA.
  const ranked = rankCandidates(list, counts.data ?? null, summaries, bioOf, doc);
  // The nominees are ranked the same way, so the order changes as nominees are added or removed.
  const rankedNominees = rankNominees(doc.nominees, counts.data ?? null, summaries, bioOf, doc, n, c => c.playerId ?? idForName(nameIndex, c.name));
  const asked = params.get('tab');
  const tab: Tab = asked === 'hall' ? 'hall' : 'nominees';
  const tabLink = (id: Tab, label: string) => (
    <Link role="tab" aria-selected={tab === id} className={tab === id ? 'active' : ''} to={`/league/fba/hall-of-fame?tab=${id}`}>{label}</Link>
  );

  const versions = { [HOF_PATH]: hof.version, [txPath!]: tx.version, 'calendar.json': calendar.version };
  const run = async (result: WritesResult): Promise<boolean> => {
    setActionError('');
    if (!result.ok) {
      setActionError(result.problems.join('; '));
      return false;
    }
    try {
      await commitDocs(result.label, result.writes, versions);
      return true;
    } catch (e) {
      setActionError((e as Error).message);
      return false;
    }
  };
  const settle = () => { setPicked([]); setInductees([]); };

  const hall = <div className="card"><p><Link to="/history/fba/hall-of-fame">See the Hall of Fame in History</Link></p></div>;

  const toggle = <T,>(items: T[], set: (v: T[]) => void, item: T) =>
    set(items.includes(item) ? items.filter(x => x !== item) : [...items, item]);
  const problem = calendarProblem(cal, HOF_STEP, 'The Hall of Fame class is inducted');
  const need = Math.min(CLASS_SIZE, doc.nominees.length);

  const nominees = (
    <div className="stack">
      <div className="card headed">
      <h2>Nominees</h2>
      <p>{doc.nominees.length} of {NOMINEE_CAP}</p>
      {doc.nominees.length === 0 && <p className="muted">The class needs nominees: add one (from the candidates or by name) before inducting.</p>}
      <div className="hof-grid">
        {rankedNominees.map(({ card, index: i, rank, score }) => (
          <Card key={`${i}${card.name}${card.lines.join('\n')}`} card={card} index={nameIndex}>
            <p className="hof-rank">
              <strong>#{rank}</strong>
              {score
                ? <span className="muted" title="Personal award points (adjusted for the honours that existed in his era) · team award points · seasons in the FBA"> Awards {score.personal}{score.era < 1 ? ` (era-adjusted from ${score.raw})` : ''} · Team {score.team} · {score.seasons} {score.seasons === 1 ? 'season' : 'seasons'}</span>
                : <span className="muted"> No single player has this name, so he can't be ranked</span>}
            </p>
            <textarea
              aria-label={`${card.name} lines`}
              rows={Math.max(3, card.lines.length + 1)}
              defaultValue={card.lines.join('\n')}
              onBlur={e => {
                const lines = linesOf(e.currentTarget.value);
                if (lines.join('\n') !== card.lines.join('\n')) void run(editNominee(doc, i, { lines }));
              }}
            />
            <p>
              <label><input type="checkbox" aria-label={`Induct ${card.name}`} checked={inductees.includes(cardKey(card))} onChange={() => toggle(inductees, setInductees, cardKey(card))} /> Induct</label>{' '}
              <button className="btn" disabled={saving} onClick={() => {
                if (!window.confirm(`Remove ${card.name} from the nominees? They can't be nominated again.`)) return;
                void run(removeNominee(doc, i)).then(ok => { if (ok) settle(); });
              }}>Remove</button>
            </p>
          </Card>
        ))}
      </div>
      <p>
        <button className="btn primary" disabled={saving || Boolean(problem)} onClick={() => {
          void run(induct(
            { season: n, calendar: cal, hof: doc, players: players.data!, tx: tx.data!, summaries },
            doc.nominees.flatMap((c, i) => (inductees.includes(cardKey(c)) ? [i] : [])),
            { batchId: newBatchId() },
          )).then(ok => { if (ok) settle(); });
        }}>Induct class</button>
        {' '}<span className="muted">Tick {need} {need === 1 ? 'nominee' : 'nominees'}, then induct them as the S{n} class.</span>
      </p>
      {problem && <p className="muted">{problem}</p>}
      </div>

      <div className="card">
      <h2>Candidates</h2>
      {list.length === 0 ? <p className="muted">No retired players are waiting to be nominated.</p> : (
        <>
          <ul className="plain-list" aria-label="Candidates">
            {ranked.map(({ candidate: c, score }) => {
              const card = prefillCard(c, summaries, bioOf(c.playerId), doc, d2Teams.data ?? null);
              return (
                <li key={c.playerId}>
                  <label><input type="checkbox" aria-label={`Select ${c.name}`} checked={picked.includes(c.playerId)} onChange={() => toggle(picked, setPicked, c.playerId)} /> <strong>{c.name}</strong></label>{' '}
                  <span className="muted">Retired {card.retiredSeason}</span>
                  <span className="muted" title="Personal award points (adjusted for the honours that existed in his era) · team award points · seasons in the FBA"> · Awards {score.personal} · Team {score.team} · {score.seasons} {score.seasons === 1 ? 'season' : 'seasons'}</span>
                  <ul className="plain-list">{card.lines.map((l, j) => <li key={j}>{l}</li>)}</ul>
                </li>
              );
            })}
          </ul>
          <p>
            <button className="btn" disabled={saving || picked.length === 0} onClick={() => {
              const cards = ranked.filter(r => picked.includes(r.candidate.playerId)).map(r => prefillCard(r.candidate, summaries, bioOf(r.candidate.playerId), doc, d2Teams.data ?? null));
              void run(addNominees(doc, cards)).then(ok => { if (ok) settle(); });
            }}>Add selected</button>
          </p>
        </>
      )}
      </div>

      <div className="card">
      <h2>Add by name</h2>
      <div className="hof-form">
        <label>Name<br /><input value={name} onChange={e => setName(e.target.value)} /></label>
        <label>Retired season<br /><input value={retiredSeason} onChange={e => setRetiredSeason(e.target.value)} placeholder="S12" /></label>
        <button className="btn" disabled={saving || name.trim() === '' || retiredSeason.trim() === ''} onClick={() => {
          void run(addNominees(doc, [freeNameCard(name, retiredSeason)])).then(ok => { if (ok) { setName(''); setRetiredSeason(''); settle(); } });
        }}>Add nominee</button>
      </div>
      </div>
    </div>
  );

  return (
    <section className="stack">
      <PageHeader kicker="FBA" title="Hall of Fame" />
      <div className="subnav" role="tablist">{tabLink('hall', 'Hall')}{tabLink('nominees', 'Nominees')}</div>
      <SkippedWarning errors={history.errors} />
      {actionError && <p className="error">{actionError}</p>}
      {tab === 'hall' ? hall : nominees}
    </section>
  );
}
