import { Link, useParams } from 'react-router-dom';
import { AWARD_LABEL } from '../../../engine/awards/races';
import { d2TeamCase, leaguePath } from '../../../engine/history/d2';
import { groupLabel } from '../../../engine/shared/leagues';
import type { D2DraftHistoryFile, D2LeagueHistoryFile, MetaFile, PlayersFile } from '../../../engine/shared/types';
import { docFailure, docSettled, useDoc, useHistory } from '../../api';
import { Hero } from '../../components/Hero';
import { teamTheme } from '../../components/teamColors';
import { TeamMark } from '../../components/TeamMark';
import { HonorCard, HonorGrid, HonorRow, HonorRows, TitleBanner, TrophyShelf } from '../Honors';
import { PlayerLink } from '../PlayerLink';
import '../history.css';
import { HistoryLeagueSwitch } from './HistoryLeagueSwitch';
import { useD2Teams } from './useD2';

const finalOf = (title: string) => title.replace(/^(.*) Champion( \(.+\))?$/, '$1 final$2');

export function D2TeamPage() {
  const { teamId = '' } = useParams();
  const { seasons, error } = useHistory('fbad2');
  const players = useDoc<PlayersFile>('players.json');
  const history = useDoc<D2LeagueHistoryFile>('leagues/fbad2/leagueHistory.json');
  const drafts = useDoc<D2DraftHistoryFile>('leagues/fbad2/draftHistory.json');
  const meta = useDoc<MetaFile>('meta.json');
  const { settled, teams } = useD2Teams();
  const failure = error ?? players.error ?? docFailure(history) ?? docFailure(drafts) ?? docFailure(meta);
  if (failure) return <p className="error">Couldn't load the history: {failure.message}</p>;
  if (!seasons || !players.data || !settled || !docSettled(history) || !docSettled(drafts) || !docSettled(meta)) return <p className="muted">Loading…</p>;
  const team = teams.find(t => t.teamId === teamId);
  if (!team) return <p className="muted">Not found</p>;
  const roster = players.data;
  const currentSeason = meta.data?.currentSeason ?? 79;
  const c = d2TeamCase(team, seasons, drafts.data ?? null);
  const path = leaguePath(history.data ?? null, seasons, teamId, team.group ? { season: currentSeason, group: team.group } : undefined);
  const span = (p: { from: number; to: number | null }) => (p.to === p.from ? `S${p.from}` : `S${p.from}–${p.to === null ? 'pres.' : `S${p.to}`}`);
  return (
    <section className="stack">
      <Hero
        kicker={groupLabel('fbad2', team.group)}
        title={team.name}
        theme={teamTheme(team, 'fbad2')}
        logo={<TeamMark team={team} season={currentSeason} size={72} />}
        stats={[
          { label: 'Titles', value: c.titles.length },
          { label: 'Finals', value: c.titles.length + c.finalsLost.length },
          { label: 'RS titles', value: c.rsTitles.length },
        ]}
      >
        {team.city && <p className="hero-place">{team.country ? `${team.city}, ${team.country}` : team.city}</p>}
      </Hero>
      <HistoryLeagueSwitch />
      <TrophyShelf
        title="Titles" theme={teamTheme(team, 'fbad2')} mark={<TeamMark team={team} season={currentSeason} size={220} silent />}
        count={c.titles.length} empty="No titles yet"
      >
        {[...c.titles].sort((a, b) => b.season - a.season).map((t, i) => (
          <TitleBanner key={i} season={`S${t.season}`} to={`/history/fbad2/season/${t.season}`} label={t.title.replace(' Champion', '')} />
        ))}
      </TrophyShelf>
      <HonorGrid>
        <HonorCard title="League path" icon="flag" count={path.length} empty="No D2 league history yet. Run npm run import -- --d2-history --data data." span2>
          {!history.data && <p className="honor-empty">No D2 league history yet. Run npm run import -- --d2-history --data data.</p>}
          <ul className="league-path">
            {path.map((p, i) => <li key={i}><b>{groupLabel('fbad2', p.group)}</b><span className="muted">{span(p)}</span></li>)}
          </ul>
        </HonorCard>
        <HonorCard title="Finals lost" icon="medal" tone="silver" count={c.finalsLost.length}>
          <HonorRows>
            {c.finalsLost.map((t, i) => <HonorRow key={i} k={`S${t.season}`}>{finalOf(t.title)}</HonorRow>)}
          </HonorRows>
        </HonorCard>
        <HonorCard title="Regular-season titles" icon="banner" tone="bronze" count={c.rsTitles.length}>
          <HonorRows>
            {c.rsTitles.map((t, i) => <HonorRow key={i} k={`S${t.season}`}>{groupLabel('fbad2', t.group)}</HonorRow>)}
          </HonorRows>
        </HonorCard>
        <HonorCard title="MVPs" icon="star" tone="accent" count={c.mvps.length}>
          <HonorRows>
            {c.mvps.map((m, i) => (
              <HonorRow key={i} k={`S${m.season}`}>{AWARD_LABEL[m.award as keyof typeof AWARD_LABEL]} <PlayerLink id={m.playerId} players={roster} /></HonorRow>
            ))}
          </HonorRows>
        </HonorCard>
        <HonorCard title="Series MVPs" icon="trophy" tone="gold" count={c.seriesMvps.length}>
          <HonorRows>
            {c.seriesMvps.map((m, i) => (
              <HonorRow key={i} k={`S${m.season}`}>{finalOf(m.title)} <PlayerLink id={m.playerId} players={roster} /></HonorRow>
            ))}
          </HonorRows>
        </HonorCard>
        <HonorCard title="Draft picks" icon="board" count={c.picks.length} span2>
          <HonorRows>
            {c.picks.map((p, i) => (
              <HonorRow key={i} k={<Link to={`/history/fbad2/drafts/${p.season}`}>S{p.season}</Link>}>
                <span className="pick-token">{p.pick}</span> {p.playerId ? <PlayerLink id={p.playerId} players={roster} /> : p.name}
              </HonorRow>
            ))}
          </HonorRows>
        </HonorCard>
      </HonorGrid>
    </section>
  );
}
