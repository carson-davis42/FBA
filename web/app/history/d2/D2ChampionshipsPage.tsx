import { useState } from 'react';
import { d2TitleRows } from '../../../engine/history/d2';
import { formatScore } from '../../../engine/history/format';
import { groupLabel } from '../../../engine/shared/leagues';
import type { PlayersFile } from '../../../engine/shared/types';
import { useDoc, useHistory } from '../../api';
import { PageHeader } from '../../components/PageHeader';
import { teamTheme } from '../../components/teamColors';
import { ChampionBanner, TitleTabs } from '../ChampionBanner';
import { PlayerLink, SkippedWarning } from '../PlayerLink';
import '../history.css';
import { findTeam } from '../useTeams';
import { HistoryLeagueSwitch } from './HistoryLeagueSwitch';
import { D2Team, useD2Teams } from './useD2';

/** The titles D2 has had: the four leagues, and the single D2 International title before them. */
const TITLES = [
  { key: 'PL', label: groupLabel('fbad2', 'PL') },
  { key: 'WL', label: groupLabel('fbad2', 'WL') },
  { key: 'UL', label: groupLabel('fbad2', 'UL') },
  { key: 'IL', label: groupLabel('fbad2', 'IL') },
  { key: 'D2', label: 'D2 International' },
];

export function D2ChampionshipsPage() {
  const { seasons, errors, error } = useHistory('fbad2');
  const players = useDoc<PlayersFile>('players.json');
  const { settled, teams } = useD2Teams();
  const [pick, setPick] = useState<string | null>(null);
  const failure = error ?? players.error;
  if (failure) return <p className="error">Couldn't load the history: {failure.message}</p>;
  if (!seasons || !players.data || !settled) return <p className="muted">Loading…</p>;
  const rows = d2TitleRows(seasons);
  const key = (r: (typeof rows)[number]) => r.group ?? 'D2';
  const tabs = TITLES.filter(t => rows.some(r => key(r) === t.key));
  const shown = tabs.find(t => t.key === pick)?.key ?? tabs[0]?.key ?? '';
  const theme = (teamId: string | null, name: string, season: number) => {
    const team = findTeam(teams, teamId, name);
    return team ? teamTheme(team, 'fbad2', season) : undefined;
  };
  return (
    <section className="stack">
      <PageHeader kicker="FBAD2 history" title="D2 Championships" />
      <HistoryLeagueSwitch />
      <SkippedWarning errors={errors} />
      <TitleTabs tabs={tabs} value={shown} onPick={setPick} />
      <ol className="champs">
        {rows.filter(r => key(r) === shown).map((r, i) => {
          // S55 had two International titles, numbered in their names.
          const number = /\(\d+\)$/.exec(r.title)?.[0];
          return (
            <ChampionBanner key={`${r.season}-${i}`} season={`S${r.season}`} to={`/history/fbad2/season/${r.season}`}
              theme={theme(r.teamId, r.champion, r.season)} label={number ? `Champions ${number}` : undefined}
              champion={<D2Team teams={teams} teamId={r.teamId} name={r.champion} season={r.season} size={60} />}
              score={r.score ? formatScore(r.score) : null}
              runnerUp={r.runnerUp ? <D2Team teams={teams} teamId={r.runnerUpId} name={r.runnerUp} season={r.season} size={40} /> : null}
              mvpLabel="Series MVP" mvp={r.seriesMvp ? <PlayerLink id={r.seriesMvp} players={players.data!} /> : null} />
          );
        })}
      </ol>
    </section>
  );
}
