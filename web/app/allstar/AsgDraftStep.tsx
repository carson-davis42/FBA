import { useState } from 'react';
import { CoinFlip, type CoinSide } from './CoinFlip';
import { asgAvailable, asgNeeds, asgOnClock, asgPick, asgPositionCaps, asgTeams, startAsgDraft } from '../../engine/allstar/asgDraft';
import { POSITIONS } from '../../engine/roster/rules';
import { ACCENT_SIDES, teamLabel } from '../season/GameViews';
import { StepCard } from './DiceReveal';
import type { StepProps } from './types';
import { PlayerName } from '../components/PlayerName';

export function AsgDraftStep({ state, doc, list, readOnly, saving, save }: StepProps) {
  const [selected, setSelected] = useState<string | null>(null);
  /** The winner of the flip while the coin is on screen. */
  const [flip, setFlip] = useState<0 | 1 | null>(null);
  if (!doc) return null;
  const name = (id: string) => list.find(p => p.playerId === id)?.name ?? id;
  const pos = (id: string) => list.find(p => p.playerId === id)?.position ?? '';
  if (flip !== null && doc.selections) {
    const side = (id: string): CoinSide => ({ name: name(id), team: state.teams.teams.find(t => t.teamId === list.find(p => p.playerId === id)?.teamId) });
    const captains = doc.selections.captains;
    return (
      <StepCard title="All-Star draft coin flip">
        <CoinFlip sides={[side(captains[0]), side(captains[1])]} winner={flip} season={state.season} onDone={() => setFlip(null)} />
      </StepCard>
    );
  }
  const tossCoin = async () => {
    const r = startAsgDraft(doc, Math.random);
    if (!r.ok) { await save(r); return; }
    setFlip(r.doc.asgDraft!.first);
    if (!await save(r)) setFlip(null);
  };
  if (!doc.asgDraft) {
    return (
      <StepCard title="All-Star draft">
        <p className="muted">A coin flip decides which captain picks first; then it is a snake draft (A B B A A B …). Each team's first 4 picks plus its captain must cover every position, and each position's All-Stars are split evenly between the teams.</p>
        {!readOnly && <button className="btn primary" disabled={saving} onClick={tossCoin}>Coin flip</button>}
      </StepCard>
    );
  }
  const teams = asgTeams(doc);
  const clock = asgOnClock(doc);
  const available = asgAvailable(doc, list);
  const chosen = available.find(p => p.playerId === selected);
  /** A team's players by position (PG to C), then in the order picked; the captain is pick 0 and the first five are the starters. */
  const rosterRows = (ids: string[]) => ids.map((id, k) => ({ id, k }))
    .sort((a, b) => POSITIONS.indexOf(pos(a.id) as never) - POSITIONS.indexOf(pos(b.id) as never) || a.k - b.k);
  const captain = (t: 0 | 1) => <PlayerName id={teams[t][0]} name={name(teams[t][0])} />;
  return (
    <div className="live-grid">
      <div>
        <p><button className="btn" onClick={() => setFlip(doc.asgDraft!.first)}>Replay coin flip</button></p>
        {([0, 1] as const).map(t => (
          <div key={t} className={`card headed asg-team${clock === t ? ' on-clock' : ''}`} style={ACCENT_SIDES[t]}>
            <h3>Team {captain(t)}{clock === t ? ' · on the clock' : ''}</h3>
            <ul className="asg-caps" aria-label={`Position counts for Team ${name(teams[t][0])}`}>
              {asgPositionCaps(doc, t, list).map(c => <li key={c.position} className={c.have >= c.max ? 'full' : undefined}>{c.position} <b>{c.have}</b>/{c.max}</li>)}
            </ul>
            <div className="table-wrap"><table className="stat-table"><tbody>
              {rosterRows(teams[t]).map(({ id, k }) => <tr key={id}><td className="rank">{k === 0 ? 'C' : k}</td><td><PlayerName id={id} name={name(id)} />{k < 5 ? ' · starter' : ''}</td><td>{pos(id)}</td></tr>)}
            </tbody></table></div>
          </div>
        ))}
      </div>
      {clock !== null && !readOnly ? (
        <div className="card headed">
          <h3>Available · Team {captain(clock)}{asgNeeds(doc, clock, list).length ? ` needs ${asgNeeds(doc, clock, list).join('/')}` : ''}</h3>
          <div className="table-wrap tall"><table className="stat-table market" aria-label="Available All-Stars">
            <thead><tr><th>Player</th><th>Pos</th><th>Team</th><th className="n">Rtg</th></tr></thead>
            <tbody>
              {available.map(p => (
                <tr key={p.playerId} className={p.playerId === selected ? 'selected' : undefined} onClick={() => setSelected(p.playerId)}>
                  <td><PlayerName id={p.playerId} name={p.name} /></td><td>{p.position}</td><td>{teamLabel(state, p.teamId)}</td><td className="n">{p.rating}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
          {chosen && (
            <button className="btn primary" disabled={saving} onClick={async () => { if (await save(asgPick(doc, chosen.playerId, list))) setSelected(null); }}>
              Pick <PlayerName id={chosen.playerId} name={chosen.name} /> → Team {captain(clock)}
            </button>
          )}
        </div>
      ) : <p className="muted">The All-Star draft is complete.</p>}
    </div>
  );
}
