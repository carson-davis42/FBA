import { useEffect, useMemo, useRef, useState } from 'react';
import { awardTotals, careerAwardSums, careerStats, liveCareer } from '../../engine/history/career';
import { linkHallByName } from '../../engine/offseason/hallOfFame';
import type { Retiree } from '../../engine/offseason/retirement';
import { careerScore, tributeStages, withCallUps, type WcCallUp } from '../../engine/offseason/tribute';
import type { AwardCountsFile, RostersFile, D2DraftHistoryFile, DraftHistoryFile, HallOfFameFile, MetaFile, PlayerBiosFile, PlayersFile, TeamsFile } from '../../engine/shared/types';
import { docFailure, docSettled, getDoc, useDoc, useHistory } from '../api';
import { StintTeam } from '../history/CareerSection';
import { draftLine } from '../history/DraftSeasonPage';
import { useD2Teams } from '../history/d2/useD2';
import { useJcTeams } from '../history/jc/useJc';
import { useFbaTeams } from '../history/useTeams';
import './tribute.css';

/** The last few players, the greatest careers, get the gold treatment. */
const GOLD = 5;

/** "Drafted S77, #5 by Berlin" from the D2 draft records, or null when the player isn't in them. */
function d2DraftLine(history: D2DraftHistoryFile | null, playerId: string): string | null {
  for (const d of [...(history?.drafts ?? [])].sort((a, b) => a.season - b.season)) {
    const p = d.picks.find(x => x.playerId === playerId);
    if (p) return `Drafted S${d.season}, #${p.pick} by ${p.teamName}`;
  }
  return null;
}

/**
 * A tribute to every retiring player, one at a time, the quietest careers first and the greatest last. Each player's page builds up a
 * stage at a time: where he started, what he did there, how it ended, the next team and so on, each with its team's logo.
 * Nothing here saves anything.
 */
export function RetirementTribute({ retirees, place, players, onClose }: {
  retirees: Retiree[]; place: (r: Retiree) => string; players: PlayersFile; onClose: () => void;
}) {
  const bios = useDoc<PlayerBiosFile>('leagues/fba/playerBios.json');
  const counts = useDoc<AwardCountsFile>('leagues/fba/awardCounts.json');
  const hall = useDoc<HallOfFameFile>('leagues/fba/hallOfFame.json');
  const drafts = useDoc<DraftHistoryFile>('leagues/fba/draftHistory.json');
  const d2Drafts = useDoc<D2DraftHistoryFile>('leagues/fbad2/draftHistory.json');
  const meta = useDoc<MetaFile>('meta.json');
  const wcTeams = useDoc<TeamsFile>('leagues/fbawc/teams.json');
  const fba = useHistory('fba');
  const d2h = useHistory('fbad2');
  const fbaTeams = useFbaTeams();
  const d2Teams = useD2Teams();
  const jcTeams = useJcTeams();
  // p: the player; s: stages shown so far (the first click shows the first stage).
  const [at, setAt] = useState({ p: 0, s: 0 });
  const card = useRef<HTMLDivElement>(null);
  const controls = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  const [full, setFull] = useState(false);
  useEffect(() => {
    const sync = () => setFull(document.fullscreenElement === card.current);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);
  const toggleFull = () => {
    if (document.fullscreenElement) void document.exitFullscreen?.();
    else void card.current?.requestFullscreen?.();
  };
  // The World Cup rosters since S79 (the bios end at S78): who was called up, by season.
  const [wcRosters, setWcRosters] = useState<{ season: number; doc: RostersFile }[] | null>(null);
  const currentSeason = meta.data?.currentSeason;
  useEffect(() => {
    if (!currentSeason) return;
    let live = true;
    const seasons = Array.from({ length: Math.max(0, currentSeason - 78) }, (_, i) => 79 + i);
    void Promise.all(seasons.map(async season => {
      try { return { season, doc: await getDoc<RostersFile>(`leagues/fbawc/S${season}/rosters.json`) }; } catch { return null; }
    })).then(list => { if (live) setWcRosters(list.filter((x): x is { season: number; doc: RostersFile } => x !== null)); });
    return () => { live = false; };
  }, [currentSeason]);

  // Keep the Next button in view as the page grows: a new player scrolls to the top of the card, a new stage to the bottom of it.
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const smooth = typeof window.matchMedia === 'function' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const target = at.s === 0 ? card.current : controls.current;
    target?.scrollIntoView?.({ block: at.s === 0 ? 'start' : 'end', behavior: smooth ? 'smooth' : 'auto' });
  }, [at.p, at.s]);

  const ready = !!fba.seasons && !!meta.data && docSettled(bios) && docSettled(counts) && docSettled(hall) && docSettled(drafts) && docSettled(d2Drafts) && wcRosters !== null
    && fbaTeams.settled && d2Teams.settled && jcTeams.settled && docSettled(wcTeams);
  const failure = fba.error ?? docFailure(bios) ?? docFailure(counts) ?? docFailure(hall);
  const now = meta.data?.currentSeason ?? 0;

  const tributes = useMemo(() => {
    if (!ready) return [];
    const linked = hall.data ? linkHallByName(hall.data, players) : null;
    const rows = retirees.map(r => {
      const bio = bios.data?.bios.find(b => b.playerId === r.playerId) ?? null;
      const callUps: WcCallUp[] = (wcRosters ?? []).flatMap(({ season, doc }) => Object.entries(doc.teams)
        .filter(([, es]) => es.some(e => e.playerId === r.playerId))
        .map(([teamId]) => ({ season, country: wcTeams.data?.teams.find(t => t.teamId === teamId)?.name ?? teamId })));
      const career = withCallUps(liveCareer(bio, r.playerId, fba.seasons!, linked, d2h.seasons ? { summaries: d2h.seasons, teams: d2Teams.teams } : undefined), callUps);
      // The award-count file can lag behind the bios, so the career's own honours count too.
      const base = awardTotals(r.playerId, counts.data ?? null, fba.seasons!);
      const sums = careerAwardSums(career);
      const totals = Object.fromEntries(Object.entries(base).map(([k, n]) => [k, Math.max(n, sums[k as keyof typeof sums] ?? 0)])) as typeof base;
      const stages = tributeStages(career, totals, now, {
        stats: careerStats(r.playerId, fba.seasons!).rows,
        fbaDraft: draftLine(drafts.data ?? null, r.playerId, fbaTeams.teams, fbaTeams.franchises),
        d2Draft: d2DraftLine(d2Drafts.data ?? null, r.playerId),
      });
      return { r, score: careerScore(career, totals, now), stages };
    });
    return rows.sort((a, b) => a.score - b.score || a.r.name.localeCompare(b.r.name));
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps

  if (failure) return <div className="card"><p className="error">Couldn't load the careers: {failure.message}</p><button className="btn" onClick={onClose}>Close</button></div>;
  if (!ready) return <div className="card"><p className="muted">Loading careers…</p></div>;
  if (tributes.length === 0) return <div className="card"><p className="muted">Nobody is retiring.</p><button className="btn" onClick={onClose}>Close</button></div>;

  const t = tributes[at.p];
  const lastStep = at.s >= t.stages.length;
  const lastPlayer = at.p === tributes.length - 1;
  const gold = at.p >= tributes.length - GOLD;
  const teams = { fba: fbaTeams.teams, d2: d2Teams.teams, college: jcTeams.teams, wc: wcTeams.data?.teams ?? [], franchises: fbaTeams.franchises };
  const shown = t.stages.slice(0, at.s);
  const nextPlayer = () => setAt(a => ({ p: a.p + 1, s: 0 }));
  const next = () => (lastStep ? (lastPlayer ? onClose() : nextPlayer()) : setAt(a => ({ ...a, s: a.s + 1 })));

  return (
    <div ref={card} className={`card tribute${gold ? ' gold' : ''}`}>
      <p className="tribute-kicker">Retirement tribute · {at.p + 1} of {tributes.length}{gold && lastPlayer ? ' · The greatest career' : ''}</p>
      <header className="tribute-head">
        <span className="tribute-name">{t.r.name}</span>
        <span>{t.r.position} · {t.r.league === 'fba' ? 'FBA' : 'D2'} · {place(t.r)}{t.r.age !== null ? ` · retiring at ${t.r.age}` : ''}</span>
      </header>
      <ol className="tribute-timeline" aria-live="polite">
        {shown.map((st, i) => (
          <li key={i} className={`tribute-stage tribute-${st.kind}${i === shown.length - 1 ? ' latest' : ''}`}>
            <span className="tribute-logo">{st.stint ? <StintTeam stint={st.stint} teams={teams} currentSeason={now} size={56} /> : <span className="tribute-star" aria-hidden="true">★</span>}</span>
            <div className="tribute-body">
              <strong className="tribute-headline">{st.headline}</strong>
              {st.years && <span className="tribute-years">{st.years}</span>}
              {st.stats && <span className="tribute-stats">{st.stats}</span>}
              {st.honours.length > 0 && <ul className="tribute-honours">{st.honours.map((h, k) => <li key={k}>{h}</li>)}</ul>}
              {st.lines.length > 0 && <ul className="tribute-honours">{st.lines.map((h, k) => <li key={k}>{h}</li>)}</ul>}
              {st.ending && <span className="tribute-ending">{st.ending}</span>}
            </div>
          </li>
        ))}
      </ol>
      <div ref={controls} className="tribute-controls">
        <button className="btn primary" onClick={next}>{lastStep ? (lastPlayer ? 'Finish' : 'Next player') : at.s === 0 ? 'Begin the career' : 'Next'}</button>
        {!lastStep && <button className="btn" onClick={() => setAt(a => ({ ...a, s: t.stages.length }))}>Show the whole career</button>}
        {!lastPlayer && <button className="btn" onClick={nextPlayer}>Skip player</button>}
        {!lastPlayer && <button className="btn" onClick={onClose}>Skip all</button>}
        {typeof document.documentElement.requestFullscreen === 'function' && <button className="btn" onClick={toggleFull} aria-pressed={full}>{full ? 'Exit full screen' : 'Full screen'}</button>}
      </div>
    </div>
  );
}
