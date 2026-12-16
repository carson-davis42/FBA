import { useEffect, useState } from 'react';
import { DIVISIONS_SEASON, divisionName } from '../../engine/shared/divisions';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { linkHallByName } from '../../engine/offseason/hallOfFame';
import { trophyCase, TROPHY_AWARDS } from '../../engine/history/trophies';
import type { CalendarFile, DraftHistoryFile, Franchise, HallOfFameFile, LogoManifest, PlayerBiosFile, PlayersFile, ResultsFile, RostersFile } from '../../engine/shared/types';
import { docFailure, docSettled, useDoc, useHistory } from '../api';
import { Hero } from '../components/Hero';
import { teamTheme } from '../components/teamColors';
import { TeamMark } from '../components/TeamMark';
import { SubNav } from '../components/SubNav';
import { EraStrip } from './EraStrip';
import { FranchisePlayers } from './FranchisePlayers';
import { HonorCard, HonorGrid, HonorRow, HonorRows, SeasonChips, TitleBanner, TrophyShelf } from './Honors';
import { PlayerLink } from './PlayerLink';
import { useFbaTeams } from './useTeams';
import './history.css';

/** The season roster files from S78 (the first with full rosters) through `latest`, and the games of `latest`, once the Players tab asks for them. */
function useSeasonFiles(latest: number | null): { rosters: RostersFile[]; results: ResultsFile | null } | null {
  const [state, setState] = useState<{ latest: number; rosters: RostersFile[]; results: ResultsFile | null } | null>(null);
  useEffect(() => {
    if (latest === null) return;
    let live = true;
    const read = <T,>(rel: string) => fetch(`/api/state/leagues/fba/${rel}`).then(res => (res.ok ? res.json() as Promise<T> : null), () => null);
    const seasons = Array.from({ length: Math.max(0, latest - 77) }, (_, i) => 78 + i);
    Promise.all([Promise.all(seasons.map(n => read<RostersFile>(`S${n}/rosters.json`))), read<ResultsFile>(`S${latest}/results.json`)])
      .then(([files, results]) => { if (live) setState({ latest, rosters: files.filter((f): f is RostersFile => f !== null), results }); });
    return () => { live = false; };
  }, [latest]);
  return latest !== null && state?.latest === latest ? state : null;
}

export function FranchisePage() {
  const { teamId = '' } = useParams();
  const { seasons, error } = useHistory('fba');
  const players = useDoc<PlayersFile>('players.json');
  const hof = useDoc<HallOfFameFile>('leagues/fba/hallOfFame.json');
  const drafts = useDoc<DraftHistoryFile>('leagues/fba/draftHistory.json');
  const manifest = useDoc<LogoManifest>('logos/manifest.json');
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'players' ? 'players' : 'overview';
  const bios = useDoc<PlayerBiosFile>(tab === 'players' ? 'leagues/fba/playerBios.json' : null);
  const calendar = useDoc<CalendarFile>('calendar.json');
  const seasonFiles = useSeasonFiles(tab === 'players' ? Math.max(79, calendar.data?.season ?? 0) : null);
  const { settled, teams, franchises } = useFbaTeams();
  const failure = error ?? players.error ?? docFailure(hof) ?? docFailure(drafts) ?? docFailure(manifest) ?? docFailure(bios);
  if (failure) return <p className="error">Couldn't load the history: {failure.message}</p>;
  if (!seasons || !players.data || !settled || !docSettled(hof) || !docSettled(drafts) || !docSettled(manifest) || (tab === 'players' && (!docSettled(bios) || seasonFiles === null))) return <p className="muted">Loading…</p>;

  if (!franchises) return <p className="muted">No franchise history yet. Run npm run import -- --franchises.</p>;

  const playerDoc: PlayersFile = players.data;
  const team = teams.find(t => t.teamId === teamId);
  const franchise: Franchise | undefined = franchises.franchises.find(f => f.teamId === teamId)
    ?? (team ? { teamId, eras: [{ name: team.name, abbr: team.abbr, city: '', from: 1, to: null }] } : undefined);
  if (!franchise) return <p className="error">Unknown franchise "{teamId}".</p>;

  // The logo is the team's current one: the calendar's season, which runs ahead of the last finished season's summary.
  const latest = Math.max(79, calendar.data?.season ?? 0, ...seasons.map(s => s.season), ...franchise.eras.map(e => e.from));
  const c = trophyCase(teamId, { summaries: seasons, teams, franchises, hallOfFame: hof.data ? linkHallByName(hof.data, players.data) : null });
  const name = team?.name ?? franchise.eras[0].name;
  const theme = team ? teamTheme(team, 'fba', latest) : undefined;
  const seasonHref = (n: number) => `/history/fba/season/${n}`;
  const plain = (list: number[]) => list.map(n => ({ season: n, text: `S${n}` }));
  // Who each title was won against, for the line under the season on its banner.
  const beaten = new Map(seasons.flatMap(s => {
    const f = s.champions.find(x => x.title === 'FBA Champion');
    return f?.runnerUp ? [[s.season, f.runnerUp] as const] : [];
  }));
  const awardRows = TROPHY_AWARDS.map(a => ({ award: a, wins: c.awards.filter(x => x.award === a) })).filter(r => r.wins.length > 0);
  const picks = (drafts.data?.drafts ?? [])
    .flatMap(d => d.picks.filter(p => p.teamId === teamId).map(p => ({ ...p, season: d.season, kind: d.kind })))
    .sort((a, b) => b.season - a.season || (a.pick ?? Infinity) - (b.pick ?? Infinity));

  return (
    <section className="stack">
      <Hero
        theme={team ? teamTheme(team, 'fba', latest) : undefined}
        logo={team ? <TeamMark team={team} season={latest} size={96} /> : undefined}
        kicker="FBA franchise"
        title={name}
        stats={[
          { label: 'Titles', value: c.championships.length },
          { label: 'Finals', value: c.finals.length },
          { label: 'Conf. titles', value: c.confTitles.length },
          { label: 'Tournaments', value: c.tournaments.length },
        ]}
      />
      <EraStrip franchise={franchise} team={team} manifest={manifest.data ?? null} currentSeason={Math.max(79, calendar.data?.season ?? 0, ...seasons.map(s => s.season))} />
      <SubNav label="Franchise" items={[{ id: 'overview', label: 'Overview' }, { id: 'players', label: 'Players' }]} active={tab} onSelect={id => setParams(id === 'players' ? { tab: 'players' } : {})} />
      {tab === 'players' ? (
        <div id="panel-players" role="tabpanel" aria-labelledby="tab-players">
          <FranchisePlayers franchise={franchise} players={playerDoc} bios={bios.data ?? null} summaries={seasons} hof={hof.data ? linkHallByName(hof.data, players.data) : null} rosters={seasonFiles?.rosters ?? []} results={seasonFiles?.results ?? null} latest={latest} />
        </div>
      ) : (
        <>
        <TrophyShelf title="Championships" theme={theme} mark={team && <TeamMark team={team} season={latest} size={220} silent />} count={c.championships.length} empty="No titles in the rafters yet">
          {[...c.championships].sort((a, b) => b - a).map(n => (
            <TitleBanner key={n} season={`S${n}`} to={seasonHref(n)} label="FBA Champions" note={beaten.get(n) ? `over ${beaten.get(n)}` : undefined} />
          ))}
        </TrophyShelf>
        <HonorGrid>
          <HonorCard title="Finals" icon="trophy" tone="silver" count={c.finals.length} empty="No Finals yet">
            <SeasonChips list={plain(c.finals)} href={seasonHref} label="Finals appearances" />
          </HonorCard>
          <HonorCard title="Conference titles" icon="flag" tone="accent" count={c.confTitles.length}>
            <SeasonChips list={plain(c.confTitles)} href={seasonHref} label="Conference titles" />
          </HonorCard>
          <HonorCard
            title="Division titles" icon="banner" count={c.divisionTitles.length}
            empty={`None yet${latest < DIVISIONS_SEASON + 1 ? ` (divisions began in S${DIVISIONS_SEASON})` : ''}`}
          >
            <SeasonChips
              list={c.divisionTitles.map(d => ({ season: d.season, text: `S${d.season} ${divisionName(d.division) || d.division}`, title: `${d.w}-${d.l}` }))}
              href={seasonHref} label="Division titles"
            />
          </HonorCard>
          <HonorCard title="Tournament appearances" icon="ball" count={c.tournaments.length}>
            <SeasonChips list={plain(c.tournaments)} href={seasonHref} label="Tournament appearances" />
          </HonorCard>
          <HonorCard title="Awards" icon="star" tone="accent" count={c.awards.length} span2>
            <HonorRows>
              {awardRows.map(r => (
                <HonorRow key={r.award} k={r.award}>
                  {r.wins.map((w, i) => (
                    <span key={`${w.playerId}-${w.season}`}>{i > 0 && ', '}<PlayerLink id={w.playerId} players={playerDoc} /> (S{w.season})</span>
                  ))}
                </HonorRow>
              ))}
            </HonorRows>
          </HonorCard>
          <HonorCard title="Hall of Famers" icon="crown" tone="gold" count={c.hallOfFamers.length} span2>
            <HonorRows>
              {c.hallOfFamers.map(h => (
                <HonorRow key={`${h.season}-${h.name}`} k={h.season}>
                  {h.playerId ? <PlayerLink id={h.playerId} players={playerDoc} /> : h.name}
                </HonorRow>
              ))}
            </HonorRows>
          </HonorCard>
          {picks.length > 0 && (
            <HonorCard title="Draft picks" icon="board" count={picks.length} wide>
              <div className="table-wrap tall">
                <table className="stat-table">
                  <thead><tr><th>Season</th><th className="n">Pick</th><th>Player</th><th>Pos</th><th>College</th></tr></thead>
                  <tbody>
                    {picks.map((p, i) => (
                      <tr key={`${p.season}-${p.kind}-${i}`}>
                        <td>S{p.season}</td>
                        <td className="n">
                          {p.kind === 'expansion' ? <span className="pick-token">Exp.</span>
                            : p.pick === null || p.pick === undefined ? '—'
                            : <span className={`pick-token${p.pick <= 5 ? ' top' : p.pick <= 14 ? ' lottery' : ''}`}>{p.pick}</span>}
                        </td>
                        <td>{p.playerId ? <PlayerLink id={p.playerId} players={playerDoc} /> : p.name}</td>
                        <td>{p.pos}</td>
                        <td>{p.college ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </HonorCard>
          )}
        </HonorGrid>
        <p><Link className="btn" to={`/history/fba/transactions?team=${teamId}`}>Transactions →</Link></p>
        </>
      )}
    </section>
  );
}
