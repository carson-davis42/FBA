import { useMemo, useState, type ReactNode } from 'react';
import { projectBracket, type GroupBubble, type PlayInGame, type Projection } from '../../engine/jc/bracketology';
import type { JcState } from '../../engine/jc/state';
import type { Team } from '../../engine/shared/types';
import { BracketView } from './BracketView';
import { FieldRow, fieldStyle } from './FieldRow';
import { TeamMark } from '../components/TeamMark';

/** The projected March Madness bracket, derived from the latest ranking. Read-only; nothing is saved. */
export function Bracketology({ state, teamCell }: { state: JcState; teamCell: (id: string) => ReactNode }) {
  const p = useMemo(() => projectBracket(state), [state]);
  if (!p) return <p className="muted">There is no ranking yet. Bracketology appears once the first rankings are out.</p>;
  const real = Object.values(p.champions).filter(c => !c.projected).length;
  return (
    <ProjectionView p={p} teamCell={teamCell} teams={state.teams.teams} season={state.season} heading="Projected bracket"
      intro={`Projected with the same selection rules as the real fields, from the ranking after day ${p.afterDay}. ${real} of ${Object.keys(p.champions).length} conference champions are decided; the rest are the best-ranked team in their conference.`} />
  );
}

/**
 * The sections shared by Bracketology and the Field tab: regions with play-in spots, First Four In, Last Eight In, First Four Out,
 * seed lines, bids by conference, the bracket and the NIT teams. `rs` marks regular-season champions in the NIT list.
 */
export function ProjectionView({ p, teamCell, teams, season, heading, intro, rs }: {
  p: Projection; teamCell: (id: string) => ReactNode; teams: Team[]; season: number; heading: string; intro: string; rs?: Set<string>;
}) {
  /** -2 the First Four, 0-3 a region, -1 the Final Four. */
  const [region, setRegion] = useState(-2);
  const byId = new Map(teams.map(t => [t.teamId, t]));
  const champ = new Map(Object.values(p.champions).map(c => [c.teamId, c.projected]));
  /** A play-in spot holds its better team; the pair is shown together. */
  const playIn = new Map(p.playIn.map(g => [g.teams[0], g.teams] as const));
  const anyProjected = Object.values(p.champions).some(c => c.projected);
  const row = (id: string, extra: { seed?: number; tag?: string } = {}) => (
    <FieldRow id={id} team={byId.get(id)} season={season} champion={champ.has(id)} {...extra} />
  );
  const card = (key: string, title: string, tone: string, items: ReactNode, start?: number) => (
    <div key={key} className={`card jc-field jc-fb-card ${tone}`}>
      <h3>{title}</h3>
      <ol start={start}>{items}</ol>
    </div>
  );
  const ranked = (games: PlayInGame[]) => games.flatMap(g => g.teams.map(id => <li key={id}>{row(id, { seed: g.seed })}</li>));
  const groups: [string, GroupBubble][] = [['Power conferences', p.power], ['Other conferences', p.other]];
  const mostBids = Math.max(1, ...p.bids.map(b => b.count));
  return (
    <section className="jc-fb">
      <p className="muted">{intro}</p>
      {p.warnings.map(w => <p key={w} className="error">{w}</p>)}
      <h2 className="jc-fb-title">{heading}</h2>
      <p className="muted">
        <span className="jc-fb-champ">Champ</span> Conference champion{anyProjected ? ': the real champion once its tournament is finished, until then the best-ranked team of the conference.' : '.'}
      </p>
      <div className="jc-fb-regions">
        {p.regions.map((reg, k) => {
          const bySeed = [...reg].sort((a, b) => p.seeds[a] - p.seeds[b]);
          const top = byId.get(bySeed[0]);
          return (
            <div key={k} className="card jc-field jc-fb-region" style={top ? fieldStyle(top, season) : undefined}>
              <header>
                {top && <span className="jc-fb-disc"><TeamMark team={top} season={season} size={44} decorative /></span>}
                <div>
                  <h3>Region {k + 1}</h3>
                  <span>Top seed: {top?.name ?? bySeed[0]}</span>
                </div>
              </header>
              <ol>
                {bySeed.map(id => {
                  const pair = playIn.get(id);
                  return pair
                    ? <li key={id} className="jc-fb-playin"><span className="jc-fb-playtag">First Four · {p.seeds[id]} seed</span>{row(pair[0], { seed: p.seeds[id] })}{row(pair[1], { seed: p.seeds[id] })}</li>
                    : <li key={id}>{row(id, { seed: p.seeds[id] })}</li>;
                })}
              </ol>
            </div>
          );
        })}
      </div>

      <h2 className="jc-fb-title">First Four In</h2>
      <p className="muted">The four best teams of each group that are safely in, just above the play-in games.</p>
      <div className="jc-fb-pair">
        {groups.map(([name, b]) => card(name, name, 'in', b.firstFourIn.map(id => <li key={id}>{row(id, { seed: p.seeds[id] })}</li>)))}
      </div>
      <h2 className="jc-fb-title">Last Eight In</h2>
      <p className="muted">The eight teams of each group that play the First Four, in ranking order. Pairs 1-2, 3-4, 5-6 and 7-8 play each other; the seed shown is the line the winner takes.</p>
      <div className="jc-fb-pair">
        {groups.flatMap(([name, b]) => [
          card(`${name} top`, `${name}, 1-4`, 'bubble', ranked(b.lastEight.top)),
          card(`${name} bottom`, `${name}, 5-8`, 'bubble', ranked(b.lastEight.bottom), 5),
        ])}
      </div>
      <h2 className="jc-fb-title">First Four Out</h2>
      <div className="jc-fb-pair">
        {groups.map(([name, b]) => card(name, name, 'out', b.firstFourOut.map(id => <li key={id}>{row(id)}</li>)))}
      </div>

      <h2 className="jc-fb-title">Seed lines</h2>
      <div className="card jc-field">
        <ol className="jc-fb-lines">{p.seedLines.map((line, i) => (
          <li key={i}>
            <span className="jc-fb-line">{i + 1}</span>
            <div>
              {line.map(id => {
                // A line holds a play-in spot under its first team; both teams playing for it are listed.
                const pair = playIn.get(id);
                return pair
                  ? <span key={id} className="jc-fb-duo" role="group" aria-label="First Four"><span className="jc-fb-playtag">First Four</span>{pair.map(t => <span key={t} className="jc-fb-chip">{row(t)}</span>)}</span>
                  : <span key={id} className="jc-fb-chip">{row(id)}</span>;
              })}
            </div>
          </li>
        ))}</ol>
      </div>
      <h2 className="jc-fb-title">Bids by conference</h2>
      <div className="card jc-field">
        <ul className="jc-fb-bids">{p.bids.map(b => (
          <li key={b.conf}>
            <strong>{b.conf}</strong>
            <span className="jc-fb-meter" aria-hidden="true"><span style={{ width: `${(b.count / mostBids) * 100}%` }} /></span>
            <span>{b.count} {b.count === 1 ? 'bid' : 'bids'}</span>
          </li>
        ))}</ul>
      </div>
      <h2 className="jc-fb-title">Bracket</h2>
      <div className="jc-tabs">
        <button type="button" className="btn" aria-pressed={region === -2} onClick={() => setRegion(-2)}>First Four</button>
        {[0, 1, 2, 3].map(r => <button key={r} type="button" className="btn" aria-pressed={region === r} onClick={() => setRegion(r)}>Region {r + 1}</button>)}
        <button type="button" className="btn" aria-pressed={region === -1} onClick={() => setRegion(-1)}>Final Four</button>
      </div>
      <BracketView bracket={p.mm} teamCell={teamCell} filter={g => (region === -2 ? g.round === 0 : region === -1 ? g.round >= 5 : g.region === region && g.round >= 1 && g.round < 5)} />
      <h2 className="jc-fb-title">NIT teams</h2>
      <div className="card jc-field">
        <ol className="jc-fb-grid">{p.nit.map((id, i) => <li key={id}>{row(id, { seed: i + 1, tag: rs?.has(id) ? 'Regular-season champion' : undefined })}</li>)}</ol>
      </div>
    </section>
  );
}
