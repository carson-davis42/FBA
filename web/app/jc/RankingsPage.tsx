import { useState } from 'react';
import { dropped, expectedWalkOn, projectedRankings, rankChanges, receivingVotes, teamRating } from '../../engine/jc/rankings';
import { walkOnBase } from '../../engine/college/walkOns';
import type { CalendarFile, RosterEntry, Team } from '../../engine/shared/types';
import { useDoc } from '../api';
import { groupLabel } from '../../engine/shared/leagues';
import { PageHeader } from '../components/PageHeader';
import { TeamName } from '../components/TeamName';
import { jcGate } from './JcGate';
import { seasonGames } from './overall';
import { useJcDocs } from './useJcDocs';
import './jc.css';

export function RankingsPage() {
  const calendar = useDoc<CalendarFile>('calendar.json');
  const season = calendar.data?.season ?? null;
  const docs = useJcDocs(season);
  const [pickedDay, setPickedDay] = useState<number | null>(null);
  const [all, setAll] = useState(false);
  const [conf, setConf] = useState('');
  const kicker = 'Junior College';

  if (season === null) return <section className="jc-page"><PageHeader kicker={kicker} title="Rankings" /></section>;
  const gate = jcGate(docs, kicker, 'Rankings');
  if (gate) return <>{gate}</>;
  const state = docs.state!;
  const title = state.schedule ? `S${season} FBAJC` : 'Rankings';

  const snaps = state.rankings?.snapshots ?? [];
  if (snaps.length === 0) return <ProjectedRankings title={title} kicker={kicker} season={season} teams={state.teams.teams} rosters={state.rosters.teams} />;

  const idx = pickedDay !== null && snaps.some(s => s.afterDay === pickedDay) ? snaps.findIndex(s => s.afterDay === pickedDay) : snaps.length - 1;
  const snap = snaps[idx];
  const prev = idx > 0 ? snaps[idx - 1].order : null;
  const teams = state.teams.teams;
  const byId = new Map<string, Team>(teams.map(t => [t.teamId, t]));

  const record = new Map<string, [number, number]>();
  for (const g of seasonGames(state)) {
    if (g.homePts === g.awayPts) continue;
    const [w, l] = g.homePts > g.awayPts ? [g.home, g.away] : [g.away, g.home];
    const rw = record.get(w) ?? [0, 0]; rw[0]++; record.set(w, rw);
    const rl = record.get(l) ?? [0, 0]; rl[1]++; record.set(l, rl);
  }

  // rankChanges marks every team NR when there is no previous poll; the first poll shows '--' instead.
  const changes = new Map(rankChanges(prev, snap.order).map(c => [c.teamId, c.change]));
  const changeOf = (teamId: string, rank: number): string => (rank > 25 ? '' : prev ? changes.get(teamId) ?? '' : '--');
  const out = dropped(prev, snap.order);
  const ranked = snap.order.map((id, i) => ({ id, rank: i + 1 }));
  const order = conf ? ranked.filter(r => byId.get(r.id)?.group === conf) : all ? ranked : ranked.slice(0, 25);
  const votes = receivingVotes(snap.order);
  const label = (afterDay: number) => (afterDay === 0 ? 'Preseason' : `After day ${afterDay}`);

  return (
    <section className="jc-page">
      <PageHeader kicker={kicker} title={title} />
      <div className="jc-actions">
        <label className="jc-conf-pick">Snapshot
          <select value={snap.afterDay} onChange={e => setPickedDay(Number(e.target.value))}>
            {snaps.map(s => <option key={s.afterDay} value={s.afterDay}>{label(s.afterDay)}</option>)}
          </select>
        </label>
        <ConferencePick teams={teams} value={conf} onChange={setConf} />
        {!conf && <label><input type="checkbox" checked={all} onChange={e => setAll(e.target.checked)} /> Show all {ranked.length}</label>}
      </div>
      <section className="card">
        <h2>{conf ? groupLabel('fbajc', conf) : all ? 'Full rankings' : 'Top 25'}</h2>
        <div className="table-wrap">
          <table className="standings" aria-label="Rankings">
            <thead><tr>{conf && <th>Conf</th>}<th>#</th><th>Chg</th><th>Team</th><th>Conf</th><th>W-L</th><th>Rating</th></tr></thead>
            <tbody>
              {order.map(({ id, rank }, i) => {
                const t = byId.get(id);
                const rec = record.get(id) ?? [0, 0];
                return (
                  <tr key={id}>
                    {conf && <td>{i + 1}</td>}
                    <td>{rank}</td>
                    <td className="rk-change">{changeOf(id, rank)}</td>
                    <td>{t ? <TeamName team={t} season={season} to={`/league/fbajc/team/${id}`} /> : id}</td>
                    <td>{t?.group ?? ''}</td>
                    <td>{rec[0]}-{rec[1]}</td>
                    <td>{teamRating(state.rosters.teams[id] ?? []).toFixed(1)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!conf && out.length > 0 && <p className="muted">Dropped out: {out.map(id => byId.get(id)?.name ?? id).join(', ')}</p>}
        {!conf && !all && votes.length > 0 && (
          <p className="muted jc-votes">
            <strong>Also receiving votes:</strong>{' '}
            {votes.map((v, i) => <span key={v.teamId}>{i > 0 && ', '}{byId.get(v.teamId)?.name ?? v.teamId} {v.votes}</span>)}
          </p>
        )}
      </section>
    </section>
  );
}

/** All conferences, or one: its teams in ranking order, with their place in the conference and in the nation. */
function ConferencePick({ teams, value, onChange }: { teams: Team[]; value: string; onChange: (conf: string) => void }) {
  const confs = [...new Set(teams.flatMap(t => (t.group ? [t.group] : [])))].sort((a, b) => groupLabel('fbajc', a).localeCompare(groupLabel('fbajc', b)));
  return (
    <label className="jc-conf-pick">Conference
      <select value={value} onChange={e => onChange(e.target.value)}>
        <option value="">All conferences</option>
        {confs.map(c => <option key={c} value={c}>{groupLabel('fbajc', c)}</option>)}
      </select>
    </label>
  );
}

/**
 * Before the FBAJC season starts there is no poll: a projection from the rosters as they stand, each open spot counted as an average
 * walk-on of the team's conference. It follows every commit and departure, and gives way to the real preseason poll when the season starts.
 */
function ProjectedRankings({ title, kicker, season, teams, rosters }: {
  title: string; kicker: string; season: number; teams: Team[]; rosters: Record<string, RosterEntry[]>;
}) {
  const [all, setAll] = useState(false);
  const [conf, setConf] = useState('');
  const byId = new Map<string, Team>(teams.map(t => [t.teamId, t]));
  const ranked = projectedRankings(teams.map(t => ({ teamId: t.teamId, base: walkOnBase(t.group) })), rosters).map((r, i) => ({ ...r, rank: i + 1 }));
  const open = ranked.reduce((n, r) => n + r.open, 0);
  const order = conf ? ranked.filter(r => byId.get(r.teamId)?.group === conf) : all ? ranked : ranked.slice(0, 25);
  return (
    <section className="jc-page">
      <PageHeader kicker={kicker} title={title} />
      <p className="muted">
        Projected preseason rankings. The season hasn't started, so {open === 1 ? '1 open spot counts' : `${open} open spots count`} as an average
        walk-on of the conference ({expectedWalkOn(walkOnBase('B12'))} in the Big 12, ACC, Big East, SEC, Big Ten and Pac-12, {expectedWalkOn(walkOnBase('AAC'))} in
        the AAC, A10 and MWC, {expectedWalkOn(walkOnBase(null))} elsewhere). The order moves as players join and leave teams, and the real rankings
        replace it when the season starts.
      </p>
      <div className="jc-actions">
        <ConferencePick teams={teams} value={conf} onChange={setConf} />
        {!conf && <label><input type="checkbox" checked={all} onChange={e => setAll(e.target.checked)} /> Show all {ranked.length}</label>}
      </div>
      <section className="card">
        <h2>{conf ? `${groupLabel('fbajc', conf)} (projected)` : all ? 'Projected rankings' : 'Projected Top 25'}</h2>
        <div className="table-wrap">
          <table className="standings" aria-label="Projected rankings">
            <thead><tr>{conf && <th>Conf</th>}<th>#</th><th>Team</th><th>Conf</th><th>Open</th><th>Rating</th></tr></thead>
            <tbody>
              {order.map((r, i) => {
                const t = byId.get(r.teamId);
                return (
                  <tr key={r.teamId}>
                    {conf && <td>{i + 1}</td>}
                    <td>{r.rank}</td>
                    <td>{t ? <TeamName team={t} season={season} to={`/league/fbajc/team/${r.teamId}`} /> : r.teamId}</td>
                    <td>{t?.group ?? ''}</td>
                    <td>{r.open || ''}</td>
                    <td>{r.rating.toFixed(1)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </section>
  );
}
