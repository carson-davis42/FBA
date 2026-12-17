import type { JcRecruitingClass } from './jcLiveClasses';

/** A player's place in a recruiting class: where he ranked, what he was rated and where he committed. */
export interface RecruitProfile {
  /** The class: the season it played its freshman year. */
  season: number;
  rank: number;
  classSize: number;
  /** His rank among the class's recruits of the same position (null when the class gives no real positions). */
  positionRank: number | null;
  pos: string;
  stars: number | null;
  rating: number | null;
  /** The recruiting score shown on the board. */
  consensus: number | null;
  school: string | null;
  teamId: string | null;
}

/** A transfer-portal move he made. */
export interface PortalMove {
  season: number;
  rank: number;
  portalSize: number;
  pos: string;
  rating: number | null;
  fromSchool: string | null;
  fromTeamId: string | null;
  toSchool: string | null;
  toTeamId: string | null;
}

/** Every recruiting class (as a high-school recruit) and portal he appears in, matched by player id, oldest first. */
export function recruitProfiles(playerId: string, classes: readonly JcRecruitingClass[]): { recruit: RecruitProfile[]; portal: PortalMove[] } {
  const recruit: RecruitProfile[] = [];
  const portal: PortalMove[] = [];
  for (const c of [...classes].sort((a, b) => a.season - b.season)) {
    const r = c.recruits.find(x => x.playerId === playerId);
    if (r) {
      const real = ['PG', 'SG', 'SF', 'PF', 'C'].includes(r.pos);
      recruit.push({
        season: c.season, rank: r.rank, classSize: c.recruits.length,
        positionRank: real ? c.recruits.filter(x => x.pos === r.pos && x.rank <= r.rank).length : null,
        pos: r.pos, stars: r.stars, rating: r.rating, consensus: r.consensus, school: r.school, teamId: r.teamId,
      });
    }
    const t = c.portal.find(x => x.playerId === playerId);
    if (t) {
      portal.push({
        season: c.season, rank: t.rank, portalSize: c.portal.length, pos: t.pos, rating: t.rating,
        fromSchool: t.fromSchool, fromTeamId: t.fromTeamId, toSchool: t.toSchool, toTeamId: t.toTeamId,
      });
    }
  }
  return { recruit, portal };
}
