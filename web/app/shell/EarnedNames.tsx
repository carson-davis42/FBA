import { useMemo, type ReactNode } from 'react';
import { namesNeeded } from '../../engine/jc/start';
import type { CalendarFile, JcAwardsFile, PlayersFile, RostersFile } from '../../engine/shared/types';
import { useDoc } from '../api';
import { EarnedNamesContext } from '../components/earnedNames';

/** Keeps the list of college players who have earned a name current, from this season's rosters and awards. */
export function EarnedNamesProvider({ children }: { children: ReactNode }) {
  const season = useDoc<CalendarFile>('calendar.json').data?.season;
  const rosters = useDoc<RostersFile>(season ? `leagues/fbajc/S${season}/rosters.json` : null).data;
  const awards = useDoc<JcAwardsFile>(season ? `leagues/fbajc/S${season}/awards.json` : null).data;
  const players = useDoc<PlayersFile>('players.json').data;
  const earned = useMemo(
    () => new Set(rosters?.teams && players?.players ? namesNeeded({ rosters, players, awards: awards?.national ? awards : null }).map(n => n.playerId) : []),
    [rosters, players, awards],
  );
  return <EarnedNamesContext.Provider value={earned}>{children}</EarnedNamesContext.Provider>;
}
