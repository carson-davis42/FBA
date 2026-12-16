import type { Team } from '../../engine/shared/types';
import { TeamMark } from '../components/TeamMark';

/** A team logo on a white disc, so a dark logo still shows on its own team colour and on the dark theme. */
export function AwardLogo({ team, season, size }: { team: Team; season: number; size: number }) {
  return <span className="jc-aw-logo"><TeamMark team={team} season={season} size={size} decorative /></span>;
}
