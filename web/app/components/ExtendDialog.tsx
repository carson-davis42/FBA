import { useState } from 'react';
import { type BatchAction } from '../../engine/roster/batch';
import { extendPlayer, extensionRoom } from '../../engine/roster/moves';
import type { RosterState } from '../../engine/roster/state';
import { CAP, MAX_AMOUNT, MAX_YEARS_RESIGN, payroll, RETIRE_AGE, TRADE_CAP } from '../../engine/roster/rules';
import { useSaving, type Versions } from '../api';
import { commitMove, newBatchId } from '../roster/commit';
import { PlayerName } from './PlayerName';

export function ExtendDialog({ state, teamId, playerId, onClose, versions, onQueue, queued }: {
  state: RosterState; teamId: string; playerId: string; onClose: () => void; versions: Versions;
  /** Offered by a page that batches moves: adds the extension to its batch instead of saving it. */
  onQueue?: (action: Extract<BatchAction, { kind: 'extend' }>) => void;
  /** Moves already waiting in that batch; `state` then includes them, so saving this one alone is no longer possible. */
  queued?: number;
}) {
  const entry = state.fba.teams[teamId]?.find(e => e.playerId === playerId);
  const [amount, setAmount] = useState(String(entry?.contractAmount ?? ''));
  const [seasons, setSeasons] = useState(1);
  const [error, setError] = useState('');
  const saving = useSaving();
  if (!entry || entry.contractEnd == null || entry.contractAmount == null) return null;
  const name = state.players.players[playerId]?.name ?? 'Unnamed';
  const most = Math.max(1, extensionRoom(state, entry));
  const added = Math.min(seasons, most);
  const end = entry.contractEnd + added;
  const years = end - state.season + 1;
  const result = extendPlayer(state, { teamId, playerId, amount: Number(amount), seasons: added }, { batchId: 'preview' });
  const save = async () => {
    setError('');
    const move = extendPlayer(state, { teamId, playerId, amount: Number(amount), seasons: added }, { batchId: newBatchId() });
    if (!move.ok) return setError(move.problems.join('; '));
    try {
      await commitMove(move, versions);
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <section className="card headed sign-panel edit-dialog" aria-label={`Extend ${name}`}>
      <h3>Extend <PlayerName id={playerId} name={name} /></h3>
      <p>Add one season: S{entry.contractEnd} → S{end} ({years} seasons remaining, including S{state.season}).</p>
      <p className="muted">New pay takes effect immediately. Pay can decrease by up to $1 per season added; remaining seasons cannot exceed pay. The $8 maximum applies, and payroll can go up to ${TRADE_CAP} (signings stop at ${CAP}).</p>
      <p className="muted">The contract cannot go beyond the season the player plays at age {RETIRE_AGE}; he retires after that season.</p>
      <div className="form-row">
        {most > 1 && (
          <label>Seasons to add{' '}
            <select value={added} onChange={e => setSeasons(Number(e.target.value))}>
              {Array.from({ length: most }, (_, i) => i + 1).map(n => <option key={n} value={n}>{n}{n === most ? ' (the most)' : ''}</option>)}
            </select>
          </label>
        )}
        <label>Amount ($) <input type="number" min={Math.max(1, entry.contractAmount - added, years)} max={MAX_AMOUNT} step={1} value={amount} onChange={e => setAmount(e.target.value)} /></label>
      </div>
      {result.ok ? <p>New payroll: ${payroll(result.state.fba.teams[teamId], state.season)} / ${TRADE_CAP}</p>
        : <><ul className="problems">{result.problems.map(p => <li key={p}>{p}</li>)}</ul>{onQueue && <p className="muted">It can still go in the batch: other moves there (a release, a pay cut) may make it valid, and the batch is checked as a whole when you apply it.</p>}</>}
      {error && <p className="error">Save failed: {error}</p>}
      <div className="form-row">
        {!queued && <button className="btn primary" disabled={saving || !result.ok} onClick={save}>Extend contract</button>}
        {onQueue && <button className={queued ? 'btn primary' : 'btn'} disabled={saving || amount.trim() === ''} onClick={() => { onQueue({ kind: 'extend', teamId, playerId, amount: Number(amount), seasons: added }); onClose(); }}>Add to batch</button>}
        <button className="btn" onClick={onClose}>Cancel</button>
      </div>
    </section>
  );
}
