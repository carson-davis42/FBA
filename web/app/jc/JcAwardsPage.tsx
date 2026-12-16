import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  allAmericanSuggestions, awardsComplete, jcRaces, mvpCandidates, pickAllAmerican, pickConference, pickMvp, pickNational,
  racePicksLocked, startAwards, suggestAllAmerican, type JcRace,
} from '../../engine/jc/awards';
import { finishJcSeason, postseasonStage } from '../../engine/jc/postseason';
import { namesNeeded } from '../../engine/jc/start';
import type { JcState } from '../../engine/jc/state';
import { calendarProblem } from '../../engine/season/moves';
import { JC_ALL_AMERICAN_SLOTS, type JcNationalAward } from '../../engine/shared/types';
import { PageHeader } from '../components/PageHeader';
import { TeamMark } from '../components/TeamMark';
import { TeamName } from '../components/TeamName';
import { AllAmericanBoard } from './AllAmericanBoard';
import { AwardLogo } from './AwardLogo';
import { AwardRace, awardTitle, teamStyle } from './AwardRace';
import { NamesNeeded } from './NamesNeeded';
import { overallRecords } from './overall';
import { markEarned, useEarnedNames } from '../components/earnedNames';
import { jcGate } from './JcGate';
import { usePostseasonDocs } from './usePostseasonDocs';
import './jc.css';
import { PlayerName } from '../components/PlayerName';

type Tab = 'national' | 'conference' | 'allAmerican' | 'mvp' | 'names';

export function JcAwardsPage() {
  const { season, docs, saving, error, run } = usePostseasonDocs();
  const [params, setParams] = useSearchParams();
  const earned = useEarnedNames();
  const records = useMemo(() => (docs.state ? overallRecords(docs.state) : new Map<string, string>()), [docs.state]);
  const races = useMemo(() => (docs.state?.awards ? jcRaces(docs.state) : []), [docs.state]);
  const afterTournaments = !!docs.state && ['allAmerican', 'mvp', 'finish', 'done'].includes(postseasonStage(docs.state));
  const suggestions = useMemo(() => (docs.state && afterTournaments ? allAmericanSuggestions(docs.state) : []), [docs.state, afterTournaments]);
  const mvps = useMemo(() => (docs.state && afterTournaments ? { mm: mvpCandidates(docs.state, 'mm'), nit: mvpCandidates(docs.state, 'nit') } : { mm: [], nit: [] }), [docs.state, afterTournaments]);
  const kicker = 'Junior College';
  if (season === null) return <section className="jc-page"><PageHeader kicker={kicker} title="Awards" /></section>;
  const gate = jcGate(docs, kicker, 'Awards');
  if (gate) return <>{gate}</>;
  const state = docs.state!;
  const stage = postseasonStage(state);
  const stepProblem = calendarProblem(state.calendar, 'fbajc', 'The season is played');
  const abbr = (teamId: string) => state.teams.teams.find(t => t.teamId === teamId)?.abbr ?? teamId;
  const who = (playerId: string | null, teamId: string | null = null): string => {
    if (!playerId) return 'Not picked';
    const tid = teamId ?? Object.entries(state.rosters.teams).find(([, es]) => es.some(e => e.playerId === playerId))?.[0] ?? '';
    return `${state.players.players[playerId]?.name ?? 'Unnamed'} (${abbr(tid)})`;
  };
  const awards = state.awards;
  const tournamentsDone = afterTournaments;
  const picksLocked = racePicksLocked(state);
  const finished = stage === 'done';

  const teams = new Map(state.teams.teams.map(t => [t.teamId, t]));
  const needed = namesNeeded(state);
  const plainName = (playerId: string) => state.players.players[playerId]?.name ?? 'Unnamed';
  const winnerOf = (race: JcRace): string | null => (race.kind === 'national'
    ? awards!.national.find(a => a.award === race.id)?.playerId ?? null
    : awards!.conference.find(a => a.conf === race.id)?.playerId ?? null);

  const tabs: [Tab, string][] = [['national', 'National'], ['conference', 'Conference'], ['allAmerican', 'All-American'], ['mvp', 'Tournament MVPs'],
    ...(needed.length ? [['names', `Names needed (${needed.length})`] as [Tab, string]] : [])];
  const byStage: Tab = stage === 'allAmerican' ? 'allAmerican' : stage === 'mvp' || stage === 'finish' ? 'mvp' : 'national';
  const tab: Tab = tabs.find(([id]) => id === params.get('tab'))?.[0] ?? byStage;

  /** The award tiles of a tab, then the one race being looked at. */
  const raceTab = (kind: JcRace['kind']) => {
    const list = races.filter(r => r.kind === kind);
    const shown = list.find(r => r.id === params.get('race')) ?? list[0];
    if (!shown) return null;
    return (
      <>
        <div className={`jc-aw-picker ${kind}`}>
          {list.map(race => {
            const winner = winnerOf(race);
            const lead = race.rows.find(r => r.playerId === winner) ?? race.rows[0];
            const team = lead ? teams.get(lead.teamId) : undefined;
            const { title, honoree } = awardTitle(race);
            const label = kind === 'national' ? title : honoree!;
            return (
              <button key={race.id} type="button" className={`jc-aw-tile${winner ? ' picked' : ''}`} style={team ? teamStyle(team, season) : undefined}
                aria-pressed={race.id === shown.id} aria-label={`Show ${race.label}`} onClick={() => setParams({ tab, race: race.id })}>
                {team && <AwardLogo team={team} season={season} size={kind === 'national' ? 30 : 24} />}
                <span>
                  <strong>{label}</strong>
                  <span>{lead ? markEarned(lead.playerId, plainName(lead.playerId), earned) : 'Nobody yet'}</span>
                </span>
                {winner && <i aria-hidden="true">✓</i>}
              </button>
            );
          })}
        </div>
        <AwardRace key={shown.id} race={shown} winnerId={winnerOf(shown)} season={season} teams={teams} records={records} name={plainName}
          disabled={saving || finished || picksLocked} canClear={!finished && !picksLocked}
          onPick={playerId => void run(() => (kind === 'national'
            ? pickNational(state, shown.id as JcNationalAward, playerId)
            : pickConference(state, shown.id, playerId)))} />
      </>
    );
  };

  return (
    <section className="jc-page">
      <PageHeader kicker={kicker} title={`S${season} FBAJC Awards`} />
      {error && <p className="error">{error}</p>}
      {!awards ? (
        <>
          <p className="muted">Awards are picked after the fields are set and before the NIT starts.</p>
          <div className="jc-actions">
            <button className="btn primary" disabled={saving || !!stepProblem || !state.postseason?.field} onClick={() => void run(() => startAwards(state))}>Start the awards</button>
          </div>
          {!state.postseason?.field && <p className="muted">Set the fields on the <Link to="/league/fbajc/postseason?tab=field">Postseason page</Link> first.</p>}
        </>
      ) : (
        <>
          <p className="muted">{awardsComplete(awards) ? 'Every award has a winner: the NIT can start.' : 'Pick every award before the NIT starts.'} <Link to="/league/fbajc/postseason">Postseason</Link></p>
          {needed.length > 0 && (
            <p className="jc-aw-warning">
              {needed.length === 1 ? '1 player has earned a name' : `${needed.length} players have earned a name`} and must be named before the NIT and March Madness start.{' '}
              {tab !== 'names' && <button type="button" className="btn" onClick={() => setParams({ tab: 'names' })}>Name them</button>}
            </p>
          )}
          <div className="jc-tabs" role="tablist" aria-label="Award types">
            {tabs.map(([id, label]) => (
              <button key={id} type="button" className="btn" role="tab" aria-selected={tab === id} aria-pressed={tab === id} onClick={() => setParams({ tab: id })}>{label}</button>
            ))}
          </div>

          {tab === 'national' && raceTab('national')}
          {tab === 'conference' && raceTab('conference')}
          {tab === 'names' && <NamesNeeded state={state} onSaved={docs.reload} />}
          {tab === 'allAmerican' && (!tournamentsDone ? <p className="muted">Picked after the NIT and March Madness.</p> : (
            <>
              <div className="jc-actions">
                <button className="btn" disabled={saving || finished} onClick={() => void run(() => suggestAllAmerican(state))}>Suggest all three teams</button>
              </div>
              <AllAmericanBoard
                awards={awards.allAmerican ?? ([1, 2, 3] as const).map(team => ({ team, slots: JC_ALL_AMERICAN_SLOTS.map(slot => ({ slot, playerId: null })) }))}
                suggestions={suggestions} disabled={saving || finished} who={(id, teamId) => markEarned(id, who(id, teamId), earned)}
                teamCell={id => <TeamName team={teams.get(id)!} season={season} variant="abbr" size={18} />}
                logo={id => <TeamMark team={teams.get(id)!} season={season} size={26} />}
                onPick={(team, k, playerId) => void run(() => pickAllAmerican(state, team, k, playerId))} />
            </>
          ))}
          {tab === 'mvp' && (
            <div className="jc-aw-mvps">
              {(['mm', 'nit'] as const).map(which => {
                const list = mvps[which];
                const label = which === 'mm' ? 'March Madness' : 'NIT';
                const champion = state.postseason?.[which]?.champion;
                const team = champion ? teams.get(champion) : undefined;
                const chosen = list.find(c => c.playerId === awards.mvp[which]);
                return (
                  <section key={which} className="card jc-aw-mvp" aria-label={`${label} MVP`} style={team ? teamStyle(team, season) : undefined}>
                    <div className="jc-aw-hero">
                      {team && <AwardLogo team={team} season={season} size={62} />}
                      <div className="jc-aw-who">
                        <span className="jc-aw-flag">{label} MVP</span>
                        <strong>{chosen ? <PlayerName id={chosen.playerId} name={plainName(chosen.playerId)} /> : 'Not picked'}</strong>
                        <span>{team ? `${team.name}, ${label} champions` : 'Waiting for the champion'}</span>
                        {chosen && <span>{chosen.position}{chosen.classYear ? ` · ${chosen.classYear}` : ''} · {chosen.ppg.toFixed(1)} PPG in the tournament · {chosen.rating} rating</span>}
                      </div>
                    </div>
                    <label className="jc-conf-pick">{label} MVP{' '}
                      <select aria-label={`${label} MVP`} value={awards.mvp[which] ?? ''} disabled={saving || finished || list.length === 0}
                        onChange={e => void run(() => pickMvp(state, which, e.target.value || null))}>
                        <option value="">{list.length ? 'Not picked' : 'Waiting for the champion'}</option>
                        {list.map(c => <option key={c.playerId} value={c.playerId}>{markEarned(c.playerId, who(c.playerId), earned)} {c.ppg.toFixed(1)} ppg</option>)}
                      </select>
                    </label>
                  </section>
                );
              })}
            </div>
          )}

          <h2>Finish the season</h2>
          <FinishBar state={state} saving={saving} run={run} />
        </>
      )}
    </section>
  );
}

function FinishBar({ state, saving, run }: { state: JcState; saving: boolean; run: (b: () => ReturnType<typeof finishJcSeason>) => Promise<void> }) {
  const stage = postseasonStage(state);
  const check = useMemo(() => (stage === 'finish' ? finishJcSeason(state) : null), [state, stage]);
  const why = stage === 'done' ? 'The season is finished.' : check && !check.ok ? check.problems.join(' ') : stage !== 'finish' ? 'Finish the awards, tournaments, All-American teams and MVP picks first.' : null;
  return (
    <div className="jc-actions">
      <button className="btn primary" disabled={saving || !!why} title={why ?? undefined} onClick={() => void run(() => finishJcSeason(state, { now: new Date().toISOString() }))}>Finish S{state.season} season</button>
      {why && <span className="muted">{why}</span>}
    </div>
  );
}
