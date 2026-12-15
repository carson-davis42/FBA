import { useMemo, useState } from 'react';
import { awardTotals, careerAwardSums, liveCareer } from '../../engine/history/career';
import { linkHallByName } from '../../engine/offseason/hallOfFame';
import type { Retiree } from '../../engine/offseason/retirement';
import { careerScore, tributeSteps, type TributeStep } from '../../engine/offseason/tribute';
import type { AwardCountsFile, HallOfFameFile, MetaFile, PlayerBiosFile, PlayersFile, TeamsFile } from '../../engine/shared/types';
import { docFailure, docSettled, useDoc, useHistory } from '../api';
import { StintTeam } from '../history/CareerSection';
import { useD2Teams } from '../history/d2/useD2';
import { useJcTeams } from '../history/jc/useJc';
import { useFbaTeams } from '../history/useTeams';
import './tribute.css';

/** The last few players, the greatest careers, get the gold treatment. */
const GOLD = 5;

/**
 * A tribute to every retiring player, one at a time, the quietest careers first and the greatest last. Each player's path goes by a
 * step at a time: school, each team, the honours won there, the Hall of Fame, and the career in numbers. Nothing here saves anything.
 */
export function RetirementTribute({ retirees, place, players, onClose }: {
  retirees: Retiree[]; place: (r: Retiree) => string; players: PlayersFile; onClose: () => void;
}) {
  const bios = useDoc<PlayerBiosFile>('leagues/fba/playerBios.json');
  const counts = useDoc<AwardCountsFile>('leagues/fba/awardCounts.json');
  const hall = useDoc<HallOfFameFile>('leagues/fba/hallOfFame.json');
  const meta = useDoc<MetaFile>('meta.json');
  const wcTeams = useDoc<TeamsFile>('leagues/fbawc/teams.json');
  const fba = useHistory('fba');
  const d2h = useHistory('fbad2');
  const fbaTeams = useFbaTeams();
  const d2Teams = useD2Teams();
  const jcTeams = useJcTeams();
  const [at, setAt] = useState({ p: 0, s: 0 });

  const ready = !!fba.seasons && !!meta.data && docSettled(bios) && docSettled(counts) && docSettled(hall) && fbaTeams.settled && d2Teams.settled && jcTeams.settled && docSettled(wcTeams);
  const failure = fba.error ?? docFailure(bios) ?? docFailure(counts) ?? docFailure(hall);
  const now = meta.data?.currentSeason ?? 0;

  const tributes = useMemo(() => {
    if (!ready) return [];
    const linked = hall.data ? linkHallByName(hall.data, players) : null;
    const rows = retirees.map(r => {
      const bio = bios.data?.bios.find(b => b.playerId === r.playerId) ?? null;
      const career = liveCareer(bio, r.playerId, fba.seasons!, linked, d2h.seasons ? { summaries: d2h.seasons, teams: d2Teams.teams } : undefined);
      // The award-count file can lag behind the bios, so the career's own honours count too.
      const base = awardTotals(r.playerId, counts.data ?? null, fba.seasons!);
      const sums = careerAwardSums(career);
      const totals = Object.fromEntries(Object.entries(base).map(([k, n]) => [k, Math.max(n, sums[k as keyof typeof sums] ?? 0)])) as typeof base;
      const who = { playerId: r.playerId, name: r.name, position: r.position, age: r.age, league: r.league === 'fba' ? 'FBA' : 'D2', place: place(r) };
      return { r, score: careerScore(career, totals, now), steps: tributeSteps(who, career, totals, now) };
    });
    return rows.sort((a, b) => a.score - b.score || a.r.name.localeCompare(b.r.name));
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps

  if (failure) return <div className="card"><p className="error">Couldn't load the careers: {failure.message}</p><button className="btn" onClick={onClose}>Close</button></div>;
  if (!ready) return <div className="card"><p className="muted">Loading careers…</p></div>;
  if (tributes.length === 0) return <div className="card"><p className="muted">Nobody is retiring.</p><button className="btn" onClick={onClose}>Close</button></div>;

  const t = tributes[at.p];
  const step: TributeStep = t.steps[at.s];
  const lastStep = at.s === t.steps.length - 1;
  const lastPlayer = at.p === tributes.length - 1;
  const gold = at.p >= tributes.length - GOLD;
  const teams = { fba: fbaTeams.teams, d2: d2Teams.teams, college: jcTeams.teams, wc: wcTeams.data?.teams ?? [], franchises: fbaTeams.franchises };
  const nextPlayer = () => setAt(a => ({ p: a.p + 1, s: 0 }));
  const next = () => (lastStep ? (lastPlayer ? onClose() : nextPlayer()) : setAt(a => ({ ...a, s: a.s + 1 })));

  return (
    <div className={`card tribute${gold ? ' gold' : ''}`}>
      <p className="tribute-kicker">Retirement tribute · {at.p + 1} of {tributes.length}{gold && at.p === tributes.length - 1 ? ' · The greatest career' : ''}</p>
      <div key={`${at.p}-${at.s}`} className={`tribute-card tribute-${step.kind}`} role="status" aria-live="polite">
        {step.kind === 'intro' && <span className="tribute-name">{t.r.name}</span>}
        {step.kind === 'stint' && step.stint && <strong className="tribute-title"><StintTeam stint={step.stint} teams={teams} currentSeason={now} /></strong>}
        {step.kind !== 'intro' && step.kind !== 'stint' && <strong className="tribute-title">{step.title}</strong>}
        <ul className="tribute-lines">{step.lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
      </div>
      <div className="tribute-dots" aria-hidden="true">{t.steps.map((_, i) => <i key={i} className={i <= at.s ? 'on' : ''} />)}</div>
      <div className="tribute-controls">
        <button className="btn primary" onClick={next}>{lastStep ? (lastPlayer ? 'Finish' : 'Next player') : 'Next'}</button>
        {!lastStep && <button className="btn" onClick={() => (lastPlayer ? onClose() : nextPlayer())}>{lastPlayer ? 'Skip to the end' : 'Skip to next player'}</button>}
        {!lastPlayer && <button className="btn" onClick={onClose}>Skip all</button>}
      </div>
    </div>
  );
}
