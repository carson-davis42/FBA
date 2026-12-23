import { useMemo, useState } from 'react';
import { teamsInSeason } from '../../engine/shared/teams';
import { useParams, useSearchParams } from 'react-router-dom';
import { futureSeasons, owedFrom, pickLabel } from '../../engine/roster/picks';
import { makeTrade, type TradeAsset } from '../../engine/roster/trade';
import { assessTrade } from '../../engine/roster/tradeValue';
import { fairProposals } from '../../engine/roster/makeFair';
import { lockProblem } from '../../engine/season/locks';
import type { PickCondition, TeamsFile } from '../../engine/shared/types';
import { useDoc, useSaving } from '../api';
import { PageHeader } from '../components/PageHeader';
import { TradeFairness } from '../components/TradeFairness';
import { teamTheme, teamVars } from '../components/teamColors';
import { TeamName } from '../components/TeamName';
import { commitMove, newBatchId } from '../roster/commit';
import { useRosterState } from '../roster/useRosterState';
import { useSeasonPhase } from '../season/useSeasonPhase';
import './roster.css';
import { PlayerName } from '../components/PlayerName';
import { byName } from '../../engine/shared/teamAbbr';

type Kind = PickCondition['kind'];

function conditionFor(kind: Kind, n: number, text: string, from: string, to: string, betterTo: string): PickCondition {
  switch (kind) {
    case 'none': return { kind: 'none' };
    case 'top': return { kind: 'top', n: Math.max(1, n) };
    case 'lottery': return { kind: 'lottery' };
    case 'swap': return { kind: 'swap', otherTeam: to, betterTo: betterTo === from ? from : to };
    case 'custom': return { kind: 'custom', text: text || 'custom condition' };
  }
}

const assetId = (a: TradeAsset) => (a.kind === 'player' ? `player-${a.playerId}` : a.kind === 'pick' ? `held-${a.obligationId}` : a.kind === 'draftSlot' ? `slot-${a.slot}` : `own-${a.from}-${a.season}`);

export function TradePage() {
  const { league = '' } = useParams();
  const [search] = useSearchParams();
  const { state, versions, error } = useRosterState();
  const lg = 'fba';
  const phase = useSeasonPhase();
  const { data: rawTeams } = useDoc<TeamsFile>(`leagues/${lg}/teams.json`);
  const stateSeason = state?.season;
  const teams = useMemo(() => (rawTeams && stateSeason !== undefined ? teamsInSeason(rawTeams, stateSeason) : undefined), [rawTeams, stateSeason]);
  // `?team=A` starts a trade with A. `?team=A&team=B&slot=7` starts one in which A sends B its draft pick #7 (the draft's "Trade interest" links).
  const [teamIds, setTeamIds] = useState<string[]>(() => [...new Set(search.getAll('team'))]);
  const [assets, setAssets] = useState<TradeAsset[]>(() => {
    const [from, to] = [...new Set(search.getAll('team'))];
    const slot = Number(search.get('slot'));
    return from && to && Number.isInteger(slot) && slot > 0 ? [{ kind: 'draftSlot', slot, from, to }] : [];
  });
  const [pickOpts, setPickOpts] = useState<Record<string, { kind: Kind; n: number; text: string; betterTo: string }>>({});
  const [fair, setFair] = useState<{ added: TradeAsset[]; base: string; index: number; note: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState('');
  const saving = useSaving();

  if (league !== 'fba') return <p className="error">Trades are for the FBA only.</p>;
  if (error) return <p className="error">Couldn't load rosters: {error.message}</p>;
  if (!state || !teams) return <p className="muted">Loading…</p>;

  const rosters = lg === 'fba' ? state.fba : state.d2;
  const tradeLock = phase === undefined ? 'Loading…' : lockProblem(phase, lg, 'trade');
  const rosterFileLocked = rosters.locked;
  const locked = rosterFileLocked || tradeLock !== null;
  const nameOfTeam = (t: string) => teams.teams.find(x => x.teamId === t)?.name ?? t;
  const fromTeam = (t: string) => teams.teams.find(x => x.teamId === t);
  const defaultTo = (from: string) => teamIds.find(t => t !== from) ?? from;
  const pickKey = (from: string, season: number) => `${from}-${season}`;

  const withConditions = assets.map(a => {
    if (a.kind !== 'ownPick') return a;
    const o = pickOpts[pickKey(a.from, a.season)] ?? { kind: 'none' as Kind, n: 1, text: '', betterTo: a.to };
    return { ...a, condition: conditionFor(o.kind, o.n, o.text, a.from, a.to, o.betterTo) };
  });
  const preview = teamIds.length >= 2 && assets.length ? makeTrade(state, { league: lg, teams: teamIds, assets: withConditions }, { batchId: 'preview', phase }) : null;
  const txKey = lg === 'fba' ? 'fbaTx' : 'd2Tx';
  const lines = preview?.ok ? preview.state[txKey].entries.at(-1)!.lines : [];
  const fairness = teamIds.length >= 2 && assets.length ? assessTrade(state, { teams: teamIds, assets: withConditions }) : null;

  const canTrade = teamIds.length >= 2;
  const toggle = (asset: TradeAsset, matches: (a: TradeAsset) => boolean) => {
    if (!canTrade) return;
    setAssets(prev => (prev.some(matches) ? prev.filter(a => !matches(a)) : [...prev, asset]));
  };
  const setDest = (i: number, to: string) => setAssets(prev => prev.map((a, j) => (j === i ? { ...a, to } : a)));

  // Make fair: take away the picks the last click added, then add the next proposal from the picks the team ahead can send (each click a different one).
  const makeFair = () => {
    const added = fair?.added ?? [];
    const addedIds = new Set(added.map(assetId));
    const base = assets.filter(a => !addedIds.has(assetId(a)));
    const baseOpts = { ...pickOpts };
    for (const a of added) if (a.kind === 'ownPick') delete baseOpts[pickKey(a.from, a.season)];
    const baseWithConditions = base.map(a => {
      if (a.kind !== 'ownPick') return a;
      const o = baseOpts[pickKey(a.from, a.season)] ?? { kind: 'none' as Kind, n: 1, text: '', betterTo: a.to };
      return { ...a, condition: conditionFor(o.kind, o.n, o.text, a.from, a.to, o.betterTo) };
    });
    const result = fairProposals(state, { teams: teamIds, assets: baseWithConditions });
    // Changing the trade itself starts the options over, so the best one comes first again.
    const baseKey = JSON.stringify([teamIds, baseWithConditions]);
    if (result.proposals.length === 0) {
      setAssets(base);
      setPickOpts(baseOpts);
      setFair({ added: [], base: baseKey, index: 0, note: result.needed ? 'No picks get this any closer to fair.' : 'Already fair.' });
      return;
    }
    const index = (fair?.base === baseKey ? fair.index : 0) % result.proposals.length;
    const proposal = result.proposals[index];
    const nextOpts = { ...baseOpts };
    for (const a of proposal.picks) {
      if (a.kind !== 'ownPick') continue;
      const c = a.condition;
      nextOpts[pickKey(a.from, a.season)] = { kind: c.kind, n: c.kind === 'top' ? c.n : 1, text: '', betterTo: c.kind === 'swap' ? c.betterTo : a.to };
    }
    setAssets([...base, ...proposal.picks]);
    setPickOpts(nextOpts);
    setFair({
      added: proposal.picks, base: baseKey, index: index + 1,
      note: `${[...new Set(proposal.picks.map(a => nameOfTeam(a.from)))].join(' and ')} add${new Set(proposal.picks.map(a => a.from)).size === 1 ? 's' : ''} ${proposal.picks.length} pick${proposal.picks.length === 1 ? '' : 's'} (option ${index + 1} of ${result.proposals.length}${result.reachesFair ? '' : ', the closest the picks can get'}).`,
    });
  };

  const save = async () => {
    const result = makeTrade(state, { league: lg, teams: teamIds, assets: withConditions }, { batchId: newBatchId(), phase });
    if (!result.ok) return;
    setBusy(true);
    setSaveError('');
    try {
      await commitMove(result, versions);
      setAssets([]);
      setPickOpts({});
      setFair(null);
    } catch (e) {
      setSaveError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section>
      <PageHeader kicker={lg === 'fba' ? 'FBA' : 'FBAD2'} title={`${lg === 'fba' ? 'FBA' : 'FBAD2'} trade`} />
      {rosterFileLocked && <p className="muted">S{state.season} rosters are final; trades are closed.</p>}
      {!rosterFileLocked && tradeLock && tradeLock !== 'Loading…' && <p className="muted">{tradeLock}</p>}
      <div className="form-row card trade-setup">
        <label>Add team
          <select value="" onChange={e => e.target.value && setTeamIds(ids => [...ids, e.target.value])}>
            <option value="">Choose…</option>
            {byName(teams.teams).filter(t => !teamIds.includes(t.teamId)).map(t => <option key={t.teamId} value={t.teamId}>{t.name}</option>)}
          </select>
        </label>
        {teamIds.map(t => (
          <button key={t} className="btn" onClick={() => {
            setTeamIds(ids => ids.filter(x => x !== t));
            setAssets(a => a.filter(x => x.from !== t && x.to !== t));
            setFair(null);
            setPickOpts(p => Object.fromEntries(Object.entries(p).filter(([k]) => !k.startsWith(`${t}-`))));
          }}>
            {t} ✕
          </button>
        ))}
      </div>
      {!canTrade && <p className="muted">Add a second team to start a trade.</p>}

      <div className="trade-cols">
        {teamIds.map(from => (
          <section key={from} className="card headed" style={fromTeam(from) ? teamVars(teamTheme(fromTeam(from)!, lg)) : undefined} aria-label={nameOfTeam(from)}>
            <h3>{fromTeam(from) ? <TeamName team={fromTeam(from)!} season={state.season} /> : nameOfTeam(from)}</h3>
            {(rosters.teams[from] ?? []).filter(e => e.playerId).map(e => {
              const i = assets.findIndex(a => a.kind === 'player' && a.playerId === e.playerId);
              const name = state.players.players[e.playerId!]?.name ?? 'Unnamed';
              return (
                <div key={e.playerId} className={`asset ${i >= 0 ? 'sending' : ''}`}>
                  <span onClick={() => toggle({ kind: 'player', playerId: e.playerId!, from, to: defaultTo(from) }, a => a.kind === 'player' && a.playerId === e.playerId)}>
                    {e.position} <b><PlayerName id={e.playerId} name={name} /></b> {e.rating ?? '—'} · age {e.age ?? '—'}{lg === 'fba' && e.contractEnd != null ? ` · S${e.contractEnd} $${e.contractAmount}` : ''}
                  </span>
                  {i >= 0 && teamIds.length > 2 && (
                    <select aria-label={`Send ${name} to`} value={assets[i].to} onChange={ev => setDest(i, ev.target.value)}>
                      {teamIds.filter(t => t !== from).map(t => <option key={t} value={t}>→ {t}</option>)}
                    </select>
                  )}
                </div>
              );
            })}
            {lg === 'fba' && (
              <>
                <h3>Draft picks</h3>
                {state.draft?.started && !state.draft.locked && state.draft.picks.filter(p => p.owner === from && !p.playerId).sort((x, y) => x.slot - y.slot).map(p => {
                  const i = assets.findIndex(x => x.kind === 'draftSlot' && x.slot === p.slot);
                  const label = `S${state.season} pick #${p.slot}${p.originalTeam !== from ? ` (via ${p.originalTeam})` : ''}`;
                  return (
                    <div key={`slot-${p.slot}`} className={`asset ${i >= 0 ? 'sending' : ''}`}>
                      <span onClick={() => toggle({ kind: 'draftSlot', slot: p.slot, from, to: defaultTo(from) }, x => x.kind === 'draftSlot' && x.slot === p.slot)}>
                        {label}
                      </span>
                      {i >= 0 && teamIds.length > 2 && (
                        <select aria-label={`Send ${label} to`} value={assets[i].to} onChange={ev => setDest(i, ev.target.value)}>
                          {teamIds.filter(t => t !== from).map(t => <option key={t} value={t}>→ {t}</option>)}
                        </select>
                      )}
                    </div>
                  );
                })}
                {futureSeasons(state.season).filter(season => owedFrom(state.picks.obligations, season, from).length === 0).map(season => {
                  const key = pickKey(from, season);
                  const i = assets.findIndex(a => a.kind === 'ownPick' && a.from === from && a.season === season);
                  const opt = pickOpts[key] ?? { kind: 'none' as Kind, n: 1, text: '', betterTo: defaultTo(from) };
                  const setOpt = (patch: Partial<typeof opt>) => setPickOpts(p => ({ ...p, [key]: { ...opt, ...patch } }));
                  return (
                    <div key={season} className={`asset ${i >= 0 ? 'sending' : ''}`}>
                      <span onClick={() => toggle({ kind: 'ownPick', season, from, to: defaultTo(from), condition: { kind: 'none' } }, a => a.kind === 'ownPick' && a.from === from && a.season === season)}>
                        S{season} own pick
                      </span>
                      {i >= 0 && (
                        <span className="form-row">
                          <select aria-label={`S${season} condition`} value={opt.kind} onChange={e => setOpt({ kind: e.target.value as Kind })}>
                            <option value="none">Unprotected</option>
                            <option value="top">Top-N protected</option>
                            <option value="lottery">Lottery protected</option>
                            <option value="swap">Pick swap</option>
                            <option value="custom">Custom</option>
                          </select>
                          {opt.kind === 'top' && <input aria-label={`S${season} protected top`} type="number" min={1} max={Math.max(1, teams.teams.length - 1)} value={opt.n} onChange={e => setOpt({ n: Number(e.target.value) })} />}
                          {opt.kind === 'swap' && (
                            <select aria-label={`S${season} better pick to`} value={opt.betterTo} onChange={e => setOpt({ betterTo: e.target.value })}>
                              <option value={from}>{from} gets better</option>
                              <option value={assets[i].to}>{assets[i].to} gets better</option>
                            </select>
                          )}
                          {opt.kind === 'custom' && <input aria-label={`S${season} custom condition`} value={opt.text} onChange={e => setOpt({ text: e.target.value })} />}
                          {teamIds.length > 2 && (
                            <select aria-label={`Send S${season} pick to`} value={assets[i].to} onChange={ev => setDest(i, ev.target.value)}>
                              {teamIds.filter(t => t !== from).map(t => <option key={t} value={t}>→ {t}</option>)}
                            </select>
                          )}
                        </span>
                      )}
                    </div>
                  );
                })}
                {state.picks.obligations.filter(o => o.owner === from).map(o => {
                  const i = assets.findIndex(a => a.kind === 'pick' && a.obligationId === o.id);
                  return (
                    <div key={o.id} className={`asset ${i >= 0 ? 'sending' : ''}`}>
                      <span onClick={() => toggle({ kind: 'pick', obligationId: o.id, from, to: defaultTo(from) }, a => a.kind === 'pick' && a.obligationId === o.id)}>
                        {pickLabel(o)}
                      </span>
                      {i >= 0 && teamIds.length > 2 && (
                        <select aria-label={`Send ${pickLabel(o)} to`} value={assets[i].to} onChange={ev => setDest(i, ev.target.value)}>
                          {teamIds.filter(t => t !== from).map(t => <option key={t} value={t}>→ {t}</option>)}
                        </select>
                      )}
                    </div>
                  );
                })}
              </>
            )}
          </section>
        ))}
      </div>

      <div className="card headed trade-summary">
        <h3>Summary</h3>
        {fairness && <TradeFairness assessment={fairness} nameOf={nameOfTeam} />}
        {lines.length > 0 && <ul className="tx-list">{lines.map(l => <li key={l}>{l}</li>)}</ul>}
        {preview && !preview.ok && <ul className="problems">{preview.problems.map(p => <li key={p}>{p}</li>)}</ul>}
        {preview?.ok && preview.warnings.length > 0 && <p className="muted">Fix before free agency ends: {preview.warnings.join('; ')}</p>}
        {saveError && <p className="error">Save failed: {saveError}</p>}
        {teamIds.length >= 2 && assets.length > 0 && (
          <p className="form-row">
            <button className="btn" onClick={makeFair}>Make fair</button>
            {fair && <span className="muted">{fair.note}</span>}
          </p>
        )}
        <button className="btn primary" disabled={locked || !preview?.ok || busy || saving} onClick={save}>Make trade</button>
      </div>
    </section>
  );
}
