import { jcSeasonLabel } from '../../engine/history/jc';
import { collegeCareer, type CollegeSeasonData } from '../../engine/jc/collegeCareer';
import { postseasonGames } from '../../engine/jc/confTourney';
import { schoolSeasons } from '../../engine/jc/schoolSeason';
import { TeamMark } from '../components/TeamMark';
import { useJcRecruitingHistory, useJcSchoolHistory, useJcTeams } from '../history/jc/useJc';
import { useJcDocs, type JcDocs } from '../jc/useJcDocs';
import { docSettled, useDoc } from '../api';
import type { RostersFile, SummaryFile } from '../../engine/shared/types';

/** One season's college docs, each optional: the older seasons have only some of them. */
function useCollegeSeason(season: number): { settled: boolean; data: CollegeSeasonData; docs: JcDocs } {
  const docs = useJcDocs(season);
  const rosters = useDoc<RostersFile>(`leagues/fbajc/S${season}/rosters.json`);
  const summary = useDoc<SummaryFile>(`leagues/fbajc/S${season}/summary.json`);
  const state = docs.state?.results ? docs.state : null;
  return {
    settled: !docs.loading && docSettled(rosters) && docSettled(summary),
    docs,
    data: {
      season, rosters: rosters.data ?? null, summary: summary.data ?? null,
      games: state ? [...state.results!.games, ...postseasonGames(state.postseason)] : [],
      schools: state ? schoolSeasons(state) : null,
    },
  };
}

/**
 * The drafted player's college years on the announcement: every school he played for, season by season, with that season's team record
 * and honours, then his own scoring and awards. `season` is the last one he played.
 */
export function DraftSchool({ season, playerId }: { season: number; playerId: string }) {
  // Four seasons: nobody stays longer.
  const years = [useCollegeSeason(season - 3), useCollegeSeason(season - 2), useCollegeSeason(season - 1), useCollegeSeason(season)];
  const { settled, teams } = useJcTeams();
  const schools = useJcSchoolHistory();
  const recruiting = useJcRecruitingHistory();
  if (!settled || !schools.settled || !recruiting.settled || years.some(y => !y.settled)) return null;
  const career = collegeCareer(playerId, years.map(y => y.data), teams, { schools: schools.file, recruiting: recruiting.file });
  if (career.length === 0) return null;
  return (
    <ol className="draftpick-college" aria-label="College career">
      {career.map(y => {
        const team = teams.find(t => t.teamId === y.teamId);
        const own = [
          ...(y.ppg !== null ? [`${y.ppg.toFixed(1)} PPG`, `${y.points} pts in ${y.games} games`] : y.points !== null ? [`${y.points} pts`] : []),
        ].join(' · ');
        return (
          <li key={y.season}>
            {team && <TeamMark team={team} season={y.season} size={48} decorative />}
            <div>
              <p className="draftpick-school-name">{team?.name ?? y.teamId} <span>{jcSeasonLabel(y.season)}{y.classYear && ` · ${y.classYear}`}</span></p>
              {(y.record || y.teamHonors.length > 0) && <p className="draftpick-school-line">{[y.record, ...y.teamHonors].filter(Boolean).join(' · ')}</p>}
              {(own || y.awards.length > 0) && (
                <ul className="draftpick-honors">
                  {own && <li>{own}</li>}
                  {y.awards.map(a => <li key={a} className="own">★ {a}</li>)}
                </ul>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
