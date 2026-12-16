import { NATIONAL_LABEL, type JcRace, type JcRaceRow } from '../../engine/jc/awards';
import type { JcNationalAward, Team } from '../../engine/shared/types';
import { PlayerName } from '../components/PlayerName';
import { pickableRow } from '../components/pickableRow';
import { AwardLogo } from './AwardLogo';
import { bannerTheme, teamTheme, teamVars } from '../components/teamColors';

/** The most each part of the award score can add: 40% points, 35% rating, 25% team success. */
const PART_MAX = { ppg: 40, rating: 35, team: 25 } as const;
const PARTS = [['ppg', 'Points'], ['rating', 'Rating'], ['team', 'Team success']] as const;

/** "Trae York Player of the Year" is the Player of the Year award, named for Trae York. */
export function awardTitle(race: JcRace): { title: string; honoree: string | null } {
  if (race.kind === 'conference') return { title: 'Player of the Year', honoree: race.id };
  const words = NATIONAL_LABEL[race.id as JcNationalAward].split(' ');
  return { title: words.slice(2).join(' '), honoree: words.slice(0, 2).join(' ') };
}

export const teamStyle = (team: Team, season: number) => teamVars(bannerTheme(teamTheme(team, 'fbajc', season)));

const width = (v: number, of: number): string => `${Math.max(0, Math.min(100, (v / of) * 100)).toFixed(1)}%`;

/** The score as one bar out of 100, a segment per part. */
function ScoreBar({ parts }: { parts: NonNullable<JcRaceRow['parts']> }) {
  return (
    <span className="jc-aw-bar" aria-hidden="true">
      {PARTS.map(([key]) => <span key={key} className={`jc-aw-seg ${key}`} style={{ width: width(parts[key], 100) }} />)}
    </span>
  );
}

export interface AwardRaceProps {
  race: JcRace;
  winnerId: string | null;
  season: number;
  teams: Map<string, Team>;
  records: Map<string, string>;
  /** A player's plain name ("Unnamed" while they have none). */
  name: (playerId: string) => string;
  disabled: boolean;
  canClear: boolean;
  onPick: (playerId: string | null) => void;
}

/** One award: the winner (or front-runner) in his team's colours with the score broken down, then everyone in the running. */
export function AwardRace({ race, winnerId, season, teams, records, name, disabled, canClear, onPick }: AwardRaceProps) {
  const { title, honoree } = awardTitle(race);
  const rows = race.rows.slice(0, race.limit);
  // A winner outside the listed rows still heads the card.
  const lead = race.rows.find(r => r.playerId === winnerId) ?? rows[0];
  const team = lead ? teams.get(lead.teamId) : undefined;
  const defensive = race.id === 'DPOY';
  return (
    <section className="card jc-race jc-aw" aria-label={race.label}>
      <header className="jc-aw-head">
        <span className="jc-aw-honoree">{honoree}</span>
        <h3>{title}</h3>
      </header>
      {!lead || !team ? <p className="muted">No eligible players yet.</p> : (
        <>
          <div className="jc-aw-hero" style={teamStyle(team, season)}>
            <AwardLogo team={team} season={season} size={76} />
            <div className="jc-aw-who">
              <span className="jc-aw-flag">{winnerId ? 'Winner' : 'Front-runner'}</span>
              <strong><PlayerName id={lead.playerId} name={name(lead.playerId)} /></strong>
              <span>{team.name} · {lead.position}{lead.classYear ? ` · ${lead.classYear}` : ''} · {records.get(lead.teamId) ?? '0-0'}</span>
              <span>{lead.ppg.toFixed(1)} PPG · {lead.rating} rating · {lead.games} games{lead.odds ? ` · ${lead.odds}` : ''}</span>
              {winnerId && canClear && <button type="button" className="btn" disabled={disabled} onClick={() => onPick(null)}>Clear</button>}
            </div>
            <div className="jc-aw-score">
              <strong>{lead.score.toFixed(defensive ? 2 : 1)}</strong>
              <span>{defensive ? 'points saved per game' : 'award score'}</span>
            </div>
          </div>
          <dl className="jc-aw-parts">
            {lead.parts ? PARTS.map(([key, label]) => (
              <div key={key}>
                <dt>{label}</dt>
                <dd><strong>{lead.parts![key].toFixed(1)}</strong> of {PART_MAX[key]}</dd>
                <span className="jc-aw-bar" aria-hidden="true"><span className={`jc-aw-seg ${key}`} style={{ width: width(lead.parts![key], PART_MAX[key]) }} /></span>
              </div>
            )) : lead.defense && (
              <>
                <div><dt>Saved per game</dt><dd><strong>{lead.defense.saved.toFixed(2)}</strong></dd></div>
                <div><dt>Stop rate</dt><dd><strong>{(lead.defense.stopRate * 100).toFixed(1)}%</strong></dd></div>
                <div><dt>Shots defended per game</dt><dd><strong>{lead.defense.perGame.toFixed(1)}</strong></dd></div>
              </>
            )}
          </dl>
          <div className="table-wrap">
            <table className="stat-table jc-aw-table">
              <thead>
                <tr>
                  <th>#</th><th>Player</th><th>Class</th><th>Pos</th><th className="n">PPG</th><th className="n">Rtg</th>
                  {defensive ? <><th className="n">Stop rate</th><th className="n">Saved/G</th></> : <th>Score</th>}
                  <th>Odds</th><th />
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => {
                  const t = teams.get(r.teamId);
                  const picked = r.playerId === winnerId;
                  const pick = disabled || picked ? null : () => onPick(r.playerId);
                  return (
                    <tr key={r.playerId} {...pickableRow(pick, picked ? 'jc-champion' : '')}>
                      <td className="jc-aw-rank" style={t ? teamStyle(t, season) : undefined}>{i + 1}</td>
                      <td>
                        <span className="jc-aw-player">
                          {t && <AwardLogo team={t} season={season} size={26} />}
                          <span>
                            <PlayerName id={r.playerId} name={name(r.playerId)} />
                            <span className="muted">{t?.name ?? r.teamId}</span>
                          </span>
                        </span>
                      </td>
                      <td>{r.classYear ?? '–'}</td>
                      <td>{r.position}</td>
                      <td className="n">{r.ppg.toFixed(1)}</td>
                      <td className="n">{r.rating}</td>
                      {defensive
                        ? <><td className="n">{((r.defense?.stopRate ?? 0) * 100).toFixed(1)}%</td><td className="n">{r.defense?.saved.toFixed(2)}</td></>
                        : (
                          <td className="jc-aw-cell" title={r.parts ? `${r.parts.ppg.toFixed(1)} points + ${r.parts.rating.toFixed(1)} rating + ${r.parts.team.toFixed(1)} team` : undefined}>
                            <strong>{r.score.toFixed(1)}</strong>
                            {r.parts && <ScoreBar parts={r.parts} />}
                          </td>
                        )}
                      <td>{r.odds}</td>
                      <td><button type="button" className="btn" disabled={!pick} onClick={pick ?? undefined}>{picked ? 'Picked' : 'Pick'}</button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {!defensive && (
            <p className="jc-aw-legend muted">{PARTS.map(([key, label]) => <span key={key}><i className={`jc-aw-seg ${key}`} />{label} ({PART_MAX[key]}%)</span>)}</p>
          )}
        </>
      )}
    </section>
  );
}
