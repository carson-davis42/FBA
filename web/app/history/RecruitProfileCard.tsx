import { Link } from 'react-router-dom';
import type { Team } from '../../engine/shared/types';
import { type PortalMove, type RecruitProfile } from '../../engine/history/recruitProfile';
import { jcSeasonLabel } from '../../engine/history/jc';
import { HonorCard, HonorRow, HonorRows } from './Honors';
import { JcTeam } from './jc/useJc';

const stars = (n: number): string => '★'.repeat(n);

/** "S72 class", linking to that class on the past-recruiting page. */
const classLink = (season: number, what: 'class' | 'portal') => (
  <Link to={`/history/fbajc/recruiting?class=${season}`}>{`${jcSeasonLabel(season)} ${what}`}</Link>
);

/**
 * A player's recruit profile: the recruiting class he came in with (its season, his rank, stars, rating and the school he chose), and
 * any transfer-portal move after it. Nothing for a player who was never in a class.
 */
export function RecruitProfileCard({ recruit, portal, teams }: { recruit: RecruitProfile[]; portal: PortalMove[]; teams: Team[] }) {
  if (recruit.length === 0 && portal.length === 0) return null;
  const school = (teamId: string | null, name: string | null, season: number) => (name ? <JcTeam teams={teams} teamId={teamId} name={name} season={season} size={18} /> : '—');
  return (
    <HonorCard title="Recruit profile" icon="people" tone="accent" count={recruit.length + portal.length} wide>
      <HonorRows label="Recruit profile">
        {recruit.map(r => (
          <HonorRow key={`c${r.season}`} k={classLink(r.season, 'class')}>
            <strong>#{r.rank} of {r.classSize}</strong>
            {r.positionRank !== null && <> · #{r.positionRank} {r.pos}</>}
            {r.positionRank === null && <> · {r.pos}</>}
            {r.stars !== null && <> · <span aria-label={`${r.stars} stars`}>{stars(r.stars)}</span></>}
            {r.rating !== null && <> · Rating {r.rating}</>}
            {r.consensus !== null && <> · Recruiting score {r.consensus}</>}
            {' · Signed with '}{school(r.teamId, r.school, r.season)}
          </HonorRow>
        ))}
        {portal.map(p => (
          <HonorRow key={`p${p.season}`} k={classLink(p.season, 'portal')}>
            <strong>#{p.rank} of {p.portalSize}</strong> · {p.pos}
            {p.rating !== null && <> · Rating {p.rating}</>}
            {' · '}{school(p.fromTeamId, p.fromSchool, p.season)}{' → '}{school(p.toTeamId, p.toSchool, p.season)}
          </HonorRow>
        ))}
      </HonorRows>
    </HonorCard>
  );
}
