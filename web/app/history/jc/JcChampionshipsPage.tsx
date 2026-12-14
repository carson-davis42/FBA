import { useState } from 'react';
import { jcSeasonLabel, jcTitleCounts, jcTitleRows } from '../../../engine/history/jc';
import { formatScore } from '../../../engine/history/format';
import type { Champion, PlayersFile } from '../../../engine/shared/types';
import { useDoc, useHistory } from '../../api';
import { PageHeader } from '../../components/PageHeader';
import { teamTheme } from '../../components/teamColors';
import { ChampionBanner, TitleTabs } from '../ChampionBanner';
import { SkippedWarning } from '../PlayerLink';
import '../history.css';
import { findTeam } from '../useTeams';
import { HistoryLeagueSwitch } from '../d2/HistoryLeagueSwitch';
import { JcPerson, JcTeam, useJcTeams } from './useJc';

const seasonList = (list: number[]): string => list.map(n => `S${n}`).join(', ') || '—';

type Title = 'national' | 'nit';

export function JcChampionshipsPage() {
  const { seasons, errors, error } = useHistory('fbajc');
  const players = useDoc<PlayersFile>('players.json');
  const { settled, teams } = useJcTeams();
  const [pick, setPick] = useState<string | null>(null);
  const failure = error ?? players.error;
  if (failure) return <p className="error">Couldn't load the history: {failure.message}</p>;
  if (!seasons || !players.data || !settled) return <p className="muted">Loading…</p>;
  const roster = players.data;
  const rows = jcTitleRows(seasons).filter(r => r.national || r.nit);
  const counts = jcTitleCounts(rows);
  const tabs = [{ key: 'national', label: 'National Championship' }, { key: 'nit', label: 'NIT' }].filter(t => rows.some(r => r[t.key as Title]));
  const shown = (tabs.find(t => t.key === pick)?.key ?? tabs[0]?.key ?? 'national') as Title;
  const theme = (title: Champion, season: number) => {
    const team = findTeam(teams, title.teamId, title.champion);
    return team ? teamTheme(team, 'fbajc', season) : undefined;
  };
  return (
    <section className="stack">
      <PageHeader kicker="FBAJC history" title="College Championships" />
      <HistoryLeagueSwitch />
      <SkippedWarning errors={errors} />
      {rows.length === 0 && <p className="muted">No championships recorded yet.</p>}
      {tabs.length > 0 && <TitleTabs tabs={tabs} value={shown} onPick={setPick} />}
      <ol className="champs">
        {rows.filter(r => r[shown]).map(r => {
          const t = r[shown]!;
          return (
            <ChampionBanner key={`${shown}-${r.season}`} season={jcSeasonLabel(r.season)} to={`/history/fbajc/season/${r.season}`}
              theme={theme(t, r.season)}
              champion={<JcTeam teams={teams} teamId={t.teamId} name={t.champion} season={r.season} size={60} />}
              scoreLabel="Final" score={t.score ? formatScore(t.score) : null}
              runnerUp={t.runnerUp ? <JcTeam teams={teams} teamId={t.runnerUpId} name={t.runnerUp} season={r.season} size={40} /> : null}
              mvpLabel="C-Ship MVP" mvp={t.finalsMvp || t.mvpName ? <JcPerson id={t.finalsMvp} name={t.mvpName} players={roster} /> : null} />
          );
        })}
      </ol>
      {counts.length > 0 && (
        <div>
          <h2 className="section-title">Titles by school</h2>
          <div className="table-wrap">
            <table className="stat-table">
              <thead><tr><th>School</th><th className="n">National</th><th>Seasons</th><th className="n">Runner-up</th><th className="n">NIT</th></tr></thead>
              <tbody>
                {counts.map(c => (
                  <tr key={c.key}>
                    <td><JcTeam teams={teams} teamId={c.key} name={c.name} season={c.national[c.national.length - 1] ?? c.nit[c.nit.length - 1] ?? 0} /></td>
                    <td className="n">{c.national.length}</td>
                    <td>{seasonList(c.national)}</td>
                    <td className="n">{c.runnerUp.length}</td>
                    <td className="n">{c.nit.length}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
