import { Link } from 'react-router-dom';
import type { Team } from '../../engine/shared/types';
import { TeamMark } from '../components/TeamMark';
import { bannerTheme, teamTheme, teamVars } from '../components/teamColors';

export const fieldStyle = (team: Team, season: number) => teamVars(bannerTheme(teamTheme(team, 'fbajc', season)));

/** A team of the field: its seed and logo in one block of the team's colour, then its full name. */
export function FieldRow({ id, team, season, seed, champion = false, tag }: {
  id: string; team: Team | undefined; season: number; seed?: number; champion?: boolean;
  /** A short note at the end of the row ("Seed 11", "Reg. season champ"). */
  tag?: string;
}) {
  return (
    <div className="jc-fb-row" style={team ? fieldStyle(team, season) : undefined}>
      {seed !== undefined && <span className="jc-fb-seed">{seed}</span>}
      <span className="jc-fb-logo">{team && <TeamMark team={team} season={season} size={24} decorative />}</span>
      <Link className="jc-fb-name" to={`/league/fbajc/team/${id}`}>{team?.name ?? id}</Link>
      {champion && <span className="jc-fb-champ" title="Conference champion">Champ</span>}
      {tag && <span className="jc-fb-tag">{tag}</span>}
    </div>
  );
}
