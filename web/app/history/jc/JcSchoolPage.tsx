import { Link, useParams, useSearchParams } from 'react-router-dom';
import { jcSchoolCase, jcSeasonLabel, type MmRound } from '../../../engine/history/jc';
import { conferenceStints, type ConferenceStint } from '../../../engine/history/jcConferences';
import { NATIONAL_LABEL } from '../../../engine/jc/awards';
import { groupLabel } from '../../../engine/shared/leagues';
import { linkHallByName } from '../../../engine/offseason/hallOfFame';
import type { CalendarFile, HallOfFameFile, PlayerBiosFile, PlayersFile } from '../../../engine/shared/types';
import { docSettled, useDoc, useHistory } from '../../api';
import { SubNav } from '../../components/SubNav';
import { Hero } from '../../components/Hero';
import { TeamMark } from '../../components/TeamMark';
import { teamTheme } from '../../components/teamColors';
import { SkippedWarning } from '../PlayerLink';
import '../history.css';
import { HistoryLeagueSwitch } from '../d2/HistoryLeagueSwitch';
import { HonorCard, HonorGrid, HonorRow, HonorRows, SeasonChips, TitleBanner, TrophyShelf } from '../Honors';
import { SchoolPlayers } from './SchoolPlayers';
import { JcPerson, useJcSchoolHistory, useJcSeasonFiles, useJcTeams } from './useJc';

const ROUND_LABEL: Record<MmRound, string> = { app: 'Appearance', sweet16: 'Sweet 16', elite8: 'Elite 8', final4: 'Final Four', titleGame: 'Title game', champion: 'Champion' };

const seasonHref = (n: number) => `/history/fbajc/season/${n}`;
const plain = (list: number[]) => list.map(n => ({ season: n, text: jcSeasonLabel(n) }));

/** "S61 – S69", "S70 – present", "S63" or "The beginning – S60". */
function stintYears(st: ConferenceStint): string {
  const from = st.from === null ? 'The beginning' : jcSeasonLabel(st.from);
  if (st.to === null) return `${from} – present`;
  return st.from === st.to ? from : `${from} – ${jcSeasonLabel(st.to)}`;
}

/** How a stretch of history began: where the school came from, or that it was new, dropped, or back. */
function stintNote(st: ConferenceStint, before: ConferenceStint | undefined): string {
  switch (st.begins) {
    case 'beginning': return st.state === 'member' ? 'In this conference since the beginning' : 'Before the records of conference moves begin';
    case 'new': return 'New program';
    case 'drop': return 'Program dropped, no games played';
    case 'return': return 'Program returned';
    case 'move': return before?.conf ? `Moved from ${groupLabel('fbajc', before.conf)}` : 'Moved conferences';
  }
}

export function JcSchoolPage() {
  const { teamId = '' } = useParams();
  const { seasons, errors, error } = useHistory('fbajc');
  const players = useDoc<PlayersFile>('players.json');
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'players' ? 'players' : 'overview';
  const bios = useDoc<PlayerBiosFile>(tab === 'players' ? 'leagues/fba/playerBios.json' : null);
  const hof = useDoc<HallOfFameFile>(tab === 'players' ? 'leagues/fba/hallOfFame.json' : null);
  const calendar = useDoc<CalendarFile>(tab === 'players' ? 'calendar.json' : null);
  const latestSeason = Math.max(79, calendar.data?.season ?? 0, ...(seasons ?? []).map(s => s.season));
  const seasonFiles = useJcSeasonFiles(tab === 'players' && seasons ? latestSeason : null);
  const { settled, teams } = useJcTeams();
  const sh = useJcSchoolHistory();
  const failure = error ?? players.error;
  if (failure) return <p className="error">Couldn't load the history: {failure.message}</p>;
  if (!seasons || !players.data || !settled || !sh.settled || (tab === 'players' && (!docSettled(bios) || !docSettled(hof) || !docSettled(calendar) || seasonFiles === null))) return <p className="muted">Loading…</p>;
  const team = teams.find(t => t.teamId === teamId);
  if (!team) return <p className="muted">Not found</p>;
  const doc = sh.file?.schools.find(s => s.teamId === team.teamId) ?? null;
  const k = jcSchoolCase(team, seasons, doc);
  const lastSeason = seasons.reduce((m, s) => Math.max(m, s.season), 0);
  const stints = conferenceStints(team.teamId, team.group);
  const conf = (c: string | null) => (c ? ` (${groupLabel('fbajc', c)})` : '');
  const awardRows = [
    ...k.awards.national.map(a => ({ ...a, label: NATIONAL_LABEL[a.award as keyof typeof NATIONAL_LABEL] ?? a.award })),
    ...k.awards.conference.map(a => ({ ...a, label: `${groupLabel('fbajc', a.conf)} player of the year` })),
    ...k.awards.allAmerican.map(a => ({ ...a, label: `All-American team ${a.team} (${a.slot})` })),
  ].sort((a, b) => a.season - b.season);
  return (
    <section className="stack">
      <Hero
        kicker={team.group ? groupLabel('fbajc', team.group) : 'College'}
        title={team.name}
        theme={teamTheme(team, 'fbajc')}
        logo={<TeamMark team={team} season={lastSeason} size={72} />}
        stats={[
          { label: 'National titles', value: k.national.length },
          { label: 'Runner-up', value: k.runnerUp.length },
          { label: 'NIT titles', value: k.nit.length },
          { label: 'March Madness', value: k.mm.length },
        ]}
      />
      <HistoryLeagueSwitch />
      <SkippedWarning errors={errors} />
      <SubNav label="School" items={[{ id: 'overview', label: 'Overview' }, { id: 'players', label: 'Players' }]} active={tab} onSelect={id => setParams(id === 'players' ? { tab: 'players' } : {})} />
      {tab === 'players' ? (
        <div id="panel-players" role="tabpanel" aria-labelledby="tab-players">
          <SchoolPlayers team={team} players={players.data} bios={bios.data ?? null} hof={hof.data ? linkHallByName(hof.data, players.data) : null} rosters={seasonFiles?.rosters ?? []} results={seasonFiles?.results ?? null} latest={latestSeason} />
        </div>
      ) : (
      <>
      {!doc && <p className="muted">The imported school history has no entry for this school, so March Madness runs and older conference titles come from the season records only.</p>}
      <TrophyShelf
        title="Titles" theme={teamTheme(team, 'fbajc')} mark={<TeamMark team={team} season={lastSeason} size={220} silent />}
        count={k.national.length + k.nit.length} empty="No national titles yet"
      >
        {[...k.national].sort((a, b) => b - a).map(n => <TitleBanner key={`nc-${n}`} season={jcSeasonLabel(n)} to={seasonHref(n)} label="National champion" />)}
        {[...k.nit].sort((a, b) => b - a).map(n => <TitleBanner key={`nit-${n}`} season={jcSeasonLabel(n)} to={seasonHref(n)} label="NIT champion" />)}
      </TrophyShelf>
      <HonorGrid>
        <HonorCard title="Conference history" icon="flag" tone="accent" count={stints.length} wide>
          <HonorRows>
            {stints.map((st, i) => (
              <HonorRow key={i} k={stintYears(st)}>
                <strong>{st.state === 'member' ? groupLabel('fbajc', st.conf!) : st.state === 'dropped' ? 'Dropped' : 'Conference not recorded'}</strong>
                {' · '}{stintNote(st, stints[i - 1])}
              </HonorRow>
            ))}
          </HonorRows>
        </HonorCard>
        <HonorCard title="National runner-up" icon="medal" tone="silver" count={k.runnerUp.length}>
          <SeasonChips list={plain(k.runnerUp)} href={seasonHref} label="National runner-up" />
        </HonorCard>
        <HonorCard title="NIT runner-up" icon="medal" tone="bronze" count={k.nitRunnerUp.length}>
          <SeasonChips list={plain(k.nitRunnerUp)} href={seasonHref} label="NIT runner-up" />
        </HonorCard>
        <HonorCard title="Conference regular season" icon="flag" tone="accent" count={k.rsTitles.length}>
          <SeasonChips list={k.rsTitles.map(t => ({ season: t.season, text: `${jcSeasonLabel(t.season)}${conf(t.conf)}` }))} href={seasonHref} label="Conference regular season" />
        </HonorCard>
        <HonorCard title="Conference tournament" icon="net" tone="accent" count={k.tournamentTitles.length}>
          <SeasonChips list={k.tournamentTitles.map(t => ({ season: t.season, text: `${jcSeasonLabel(t.season)}${conf(t.conf)}` }))} href={seasonHref} label="Conference tournament" />
        </HonorCard>
        <HonorCard title="Preseason tournaments" icon="trophy" tone="gold" count={k.preseason.length} span2>
          <HonorRows>
            {k.preseason.map((p, i) => <HonorRow key={i} k={<Link to={seasonHref(p.season)}>{jcSeasonLabel(p.season)}</Link>}>{p.event}</HonorRow>)}
          </HonorRows>
        </HonorCard>
        <HonorCard title="March Madness" icon="ball" count={k.mm.length} empty="No March Madness appearances recorded." span2>
          <div className="table-wrap tall">
            <table className="stat-table">
              <thead><tr><th>Season</th><th>Reached</th></tr></thead>
              <tbody>
                {k.mm.map(r => (
                  <tr key={r.season}>
                    <td><Link to={seasonHref(r.season)}>{jcSeasonLabel(r.season)}</Link></td>
                    <td><span className={`round-tag r-${r.round}`}>{ROUND_LABEL[r.round]}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </HonorCard>
        {awardRows.length > 0 && (
          <HonorCard title="Awards won by its players" icon="star" tone="accent" count={awardRows.length} wide>
            <HonorRows>
              {awardRows.map((a, i) => (
                <HonorRow key={i} k={<Link to={seasonHref(a.season)}>{jcSeasonLabel(a.season)}</Link>}>
                  {a.label}: <JcPerson id={a.playerId} name={a.name} players={players.data!} />
                </HonorRow>
              ))}
            </HonorRows>
          </HonorCard>
        )}
      </HonorGrid>
      </>
      )}
    </section>
  );
}
