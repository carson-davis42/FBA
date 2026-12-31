import { Link, useSearchParams } from 'react-router-dom';
import { AWARD_LABEL } from '../../../engine/awards/races';
import { d2Mvps, d2MvpCounts, rsChampionsOf } from '../../../engine/history/d2';
import type { AwardEntry, PlayersFile, SummaryFile } from '../../../engine/shared/types';
import { useDoc, useHistory } from '../../api';
import { PageHeader } from '../../components/PageHeader';
import { PlayerLink, SkippedWarning } from '../PlayerLink';
import '../history.css';
import { HistoryLeagueSwitch } from './HistoryLeagueSwitch';
import { D2Team, useD2Teams } from './useD2';

/** The four leagues of the current layout, then everything from before the S68 league split. */
const LEVELS = [
  { id: 'PL', label: 'Premier League' },
  { id: 'WL', label: 'World League' },
  { id: 'UL', label: 'United League' },
  { id: 'IL', label: 'International League' },
  { id: 'OLD', label: 'Before the split' },
] as const;
type LevelId = (typeof LEVELS)[number]['id'];
const CURRENT = new Set<string>(['PL', 'WL', 'UL', 'IL']);

/** The MVPs of one level in a season: a league's own award, or (before the split) the D2, America and Euro awards. */
const mvpsAt = (s: SummaryFile, level: LevelId): AwardEntry[] =>
  d2Mvps(s).filter(a => (level === 'OLD' ? !CURRENT.has(a.award.slice(4)) : a.award === `MVP-${level}`));

export function D2AwardsPage() {
  const { seasons, errors, error } = useHistory('fbad2');
  const players = useDoc<PlayersFile>('players.json');
  const { settled, teams } = useD2Teams();
  const [params] = useSearchParams();
  const failure = error ?? players.error;
  if (failure) return <p className="error">Couldn't load the history: {failure.message}</p>;
  if (!seasons || !players.data || !settled) return <p className="muted">Loading…</p>;
  const asked = params.get('level');
  const level: LevelId = LEVELS.find(l => l.id === asked)?.id ?? 'PL';
  const current = LEVELS.find(l => l.id === level)!;
  const rows = [...seasons].sort((a, b) => b.season - a.season)
    .map(s => ({ s, mvps: mvpsAt(s, level), champs: level === 'OLD' ? [] : rsChampionsOf(s).filter(rc => rc.group === level) }))
    .filter(r => r.mvps.length > 0 || r.champs.length > 0);
  const top = d2MvpCounts(seasons.map(s => ({ ...s, awards: mvpsAt(s, level) }))).slice(0, 10);
  return (
    <section className="stack">
      <PageHeader kicker="FBAD2 history" title="D2 Awards" />
      <HistoryLeagueSwitch />
      <SkippedWarning errors={errors} />
      <nav aria-label="D2 level">
        <ul className="chips">
          {LEVELS.map(l => (
            <li key={l.id}><Link aria-current={l.id === level ? 'page' : undefined} className={l.id === level ? 'chip active' : 'chip'} to={`?level=${l.id}`}>{l.label}</Link></li>
          ))}
        </ul>
      </nav>
      {rows.length === 0 ? <p className="muted">No {current.label} awards on record.</p> : (
        <div className="table-wrap">
          <table className="stat-table">
            <thead><tr><th>Season</th><th>{level === 'OLD' ? 'MVPs' : 'MVP'}</th>{level !== 'OLD' && <th>Regular-season champion</th>}</tr></thead>
            <tbody>
              {rows.map(({ s, mvps, champs }) => (
                <tr key={s.season}>
                  <td><Link to={`/history/fbad2/season/${s.season}`}>S{s.season}</Link></td>
                  <td>
                    {mvps.length === 0 && '—'}
                    {mvps.map((a, i) => (
                      <div key={i}>
                        {level === 'OLD' && <span className="muted">{AWARD_LABEL[a.award]}: </span>}
                        <PlayerLink id={a.playerId} players={players.data!} /> <D2Team teams={teams} teamId={a.teamId} name={a.teamId} season={s.season} size={16} />
                      </div>
                    ))}
                  </td>
                  {level !== 'OLD' && <td>{champs.length === 0 ? '—' : champs.map(rc => rc.teams.join(' / ')).join(' / ')}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {top.length > 0 && (
        <div>
          <h2 className="section-title">Most MVPs</h2>
          <ol>
            {top.map(t => <li key={t.playerId}><PlayerLink id={t.playerId} players={players.data!} /> ×{t.count}</li>)}
          </ol>
        </div>
      )}
    </section>
  );
}
