import { createContext, useContext } from 'react';

/**
 * College players who have earned a name (a rating line or an award) and haven't been given one yet. Wherever one is shown, the
 * placeholder "Unnamed" reads "Unnamed*" instead. Empty outside the provider the app's layout puts around every page.
 */
export const EarnedNamesContext = createContext<ReadonlySet<string>>(new Set());

export const EARNED_LABEL = 'Unnamed*';

/** A shown name with the earned mark: "Unnamed" and "Unnamed (ABB)" become "Unnamed*" (keeping what follows). Real names are left alone. */
export function markEarned(id: string | null | undefined, name: string, earned: ReadonlySet<string>): string {
  return id && earned.has(id) ? name.replace(/^Unnamed(?=$| )/, EARNED_LABEL) : name;
}

export const useEarnedNames = (): ReadonlySet<string> => useContext(EarnedNamesContext);
