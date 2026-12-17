/**
 * FBAJC conference moves, S61 on, as the commissioner recorded them. Only changes are listed:
 *  - `new`: a program that started that season, in that conference (no earlier record). Before S61 and for a school not listed, it has been in
 *    its current conference since the beginning.
 *  - `move`: the school changed conference that season (the season is the first one in the new conference).
 *  - `drop`: the school was dropped that season and played no games until `return`.
 *  - `return`: the program came back in that conference.
 */
export type ConferenceEventKind = 'new' | 'move' | 'drop' | 'return';
/** [season, teamId, conference (null when dropped), kind, from (a move of a school with no earlier event: the conference it left)] */
export type ConferenceEvent = readonly [season: number, teamId: string, conf: string | null, kind: ConferenceEventKind, from?: string];

export const JC_CONFERENCE_EVENTS: readonly ConferenceEvent[] = [
  // S61
  [61, 'DEP', 'BE', 'new'],
  [61, 'PROV', 'COL', 'new'],
  [61, 'SMU', 'AAC', 'new'],
  [61, 'MON', 'HOR', 'new'],
  [61, 'STB', null, 'drop'],
  [61, 'MTU', 'A10', 'new'],
  [61, 'UMBC', null, 'drop'],
  [61, 'UNLV', null, 'drop'],
  [61, 'BYU', 'A10', 'new'],
  [61, 'LUC', 'HOR', 'new'],
  // S63
  [63, 'ILL', 'B10', 'new'],
  [63, 'NEV', 'AAC', 'new'],
  [63, 'URI', 'A10', 'new'],
  [63, 'WOF', 'HOR', 'new'],
  // S64
  [64, 'ARK', 'A10', 'new'],
  [64, 'PSU', 'A10', 'new'],
  [64, 'LIB', 'PAT', 'new'],
  [64, 'URI', 'COL', 'move'],
  // S65
  [65, 'MIA', 'A10', 'new'],
  [65, 'STB', 'HOR', 'return'],
  [65, 'SF', 'PAT', 'new'],
  [65, 'UNT', 'PAT', 'new'],
  [65, 'NW', 'A10', 'new'],
  [65, 'RUT', 'A10', 'new'],
  [65, 'RICE', 'IVY', 'new'],
  [65, 'TUL', 'IVY', 'new'],
  [65, 'BUF', 'HOR', 'new'],
  [65, 'MTU', 'COL', 'move'],
  [65, 'STJ', 'COL', 'new'],
  // S70
  [70, 'ARK', 'SEC', 'move'],
  [70, 'BC', 'A10', 'move', 'COL'],
  [70, 'BUF', 'A10', 'move'],
  [70, 'BYU', 'B12', 'move'],
  [70, 'UH', 'B12', 'move', 'AAC'],
  [70, 'LUC', 'A10', 'move'],
  [70, 'MIA', 'ACC', 'move'],
  [70, 'NEB', 'A10', 'move', 'B10'],
  [70, 'UNT', 'COL', 'move'],
  [70, 'NW', 'B10', 'move'],
  [70, 'PSU', 'B10', 'move'],
  [70, 'PROV', 'BE', 'move'],
  [70, 'RICE', 'AAC', 'move'],
  [70, 'STJ', 'A10', 'move'],
  [70, 'SFA', 'COL', 'move', 'PAT'],
  [70, 'TUL', 'AAC', 'move'],
  [70, 'UCON', 'BE', 'move', 'AAC'],
  [70, 'WF', 'ACC', 'move', 'AAC'],
  [70, 'AF', 'PAT', 'new'],
  [70, 'ARMY', 'PAT', 'new'],
  [70, 'BSU', 'AAC', 'new'],
  [70, 'CAL', 'IVY', 'new'],
  [70, 'CHI', 'IVY', 'new'],
  [70, 'COLG', 'PAT', 'new'],
  [70, 'FAU', 'AAC', 'new'],
  [70, 'GW', 'COL', 'new'],
  [70, 'GT', 'AAC', 'new'],
  [70, 'IOWA', 'B10', 'new'],
  [70, 'KENN', 'HOR', 'new'],
  [70, 'MIZZ', 'SEC', 'new'],
  [70, 'MIT', 'IVY', 'new'],
  [70, 'NAVY', 'PAT', 'new'],
  [70, 'ORU', 'HOR', 'new'],
  [70, 'ORST', 'P12', 'new'],
  [70, 'PITT', 'A10', 'new'],
  [70, 'SHSU', 'COL', 'new'],
  [70, 'SAN', 'HOR', 'new'],
  [70, 'UCSB', 'IVY', 'new'],
  [70, 'UMBC', 'COL', 'return'],
  [70, 'UNLV', 'HOR', 'return'],
  [70, 'VAN', 'A10', 'new'],
  [70, 'WSU', 'P12', 'new'],
  // S71
  [71, 'ETSU', 'SOCON', 'move', 'HOR'],
  [71, 'KENN', 'SUN', 'move'],
  [71, 'NMSU', 'SUN', 'move', 'PAT'],
  [71, 'UNT', 'SOCON', 'move'],
  [71, 'ORU', 'SOCON', 'move'],
  [71, 'SHSU', 'SOCON', 'move'],
  [71, 'SFA', 'SOCON', 'move'],
  [71, 'APP', 'SUN', 'new'],
  [71, 'ARST', 'SUN', 'new'],
  [71, 'CHAT', 'SUN', 'new'],
  [71, 'CSU', 'SOCON', 'new'],
  [71, 'DRA', 'COL', 'new'],
  [71, 'FUR', 'SUN', 'new'],
  [71, 'GAST', 'SUN', 'new'],
  [71, 'GCU', 'SOCON', 'new'],
  [71, 'INST', 'COL', 'new'],
  [71, 'JSU', 'SUN', 'new'],
  [71, 'JMU', 'SUN', 'new'],
  [71, 'MOST', 'HOR', 'new'],
  [71, 'MORE', 'SOCON', 'new'],
  [71, 'NMU', 'SUN', 'new'],
  [71, 'NDSU', 'HOR', 'new'],
  [71, 'PTST', 'COL', 'new'],
  [71, 'STP', 'PAT', 'new'],
  [71, 'SDST', 'HOR', 'new'],
  [71, 'USF', 'SUN', 'new'],
  [71, 'AMCC', 'SOCON', 'new'],
  [71, 'TXSO', 'SOCON', 'new'],
  [71, 'TXST', 'SOCON', 'new'],
  [71, 'UTSA', 'SOCON', 'new'],
  [71, 'WKU', 'SUN', 'new'],
  // S73
  [73, 'CSU', 'MWC', 'move'],
  [73, 'GCU', 'MWC', 'move'],
  [73, 'PTST', 'SKY', 'move'],
  [73, 'MON', 'SKY', 'move'],
  [73, 'MOST', 'SKY', 'move'],
  [73, 'USU', 'MWC', 'move', 'PAT'],
  [73, 'NEV', 'MWC', 'move'],
  [73, 'BSU', 'MWC', 'move'],
  [73, 'UNLV', 'MWC', 'move'],
  [73, 'SDSU', 'MWC', 'move', 'AAC'],
  [73, 'NMU', 'MWC', 'move'],
  [73, 'AF', 'MWC', 'move'],
  [73, 'NMSU', 'MWC', 'move'],
  [73, 'SF', 'SKY', 'move'],
  [73, 'ETSU', 'SUN', 'move'],
  [73, 'ACU', 'SOCON', 'new'],
  [73, 'AKR', 'AAC', 'new'],
  [73, 'CLST', 'HOR', 'new'],
  [73, 'DSU', 'COL', 'new'],
  [73, 'DUQ', 'MWC', 'new'],
  [73, 'EWU', 'SKY', 'new'],
  [73, 'EVA', 'SKY', 'new'],
  [73, 'HPU', 'SKY', 'new'],
  [73, 'HOW', 'PAT', 'new'],
  [73, 'IUP', 'HOR', 'new'],
  [73, 'LEH', 'PAT', 'new'],
  [73, 'LONG', 'SKY', 'new'],
  [73, 'MAR', 'SKY', 'new'],
  [73, 'MCN', 'SOCON', 'new'],
  [73, 'FOLK', 'PAT', 'new'],
  [73, 'OAK', 'HOR', 'new'],
  [73, 'QUIN', 'SKY', 'new'],
  [73, 'SAM', 'SOCON', 'new'],
  [73, 'STET', 'SKY', 'new'],
  [73, 'TOL', 'AAC', 'new'],
  [73, 'UAB', 'AAC', 'new'],
  [73, 'UNCA', 'SUN', 'new'],
  [73, 'WEB', 'SKY', 'new'],
  [73, 'WYO', 'MWC', 'new'],
  // S74
  [74, 'APP', 'OVC', 'move'],
  [74, 'DUQ', 'NEC', 'move'],
  [74, 'GCU', 'OVC', 'move'],
  [74, 'KENN', 'SKY', 'move'],
  [74, 'MAR', 'NEC', 'move'],
  [74, 'MORE', 'OVC', 'move'],
  [74, 'QUIN', 'NEC', 'move'],
  [74, 'UNCA', 'NEC', 'move'],
  [74, 'ALST', 'SUN', 'new'],
  [74, 'ALR', 'OVC', 'new'],
  [74, 'APB', 'SUN', 'new'],
  [74, 'BRY', 'NEC', 'new'],
  [74, 'FDU', 'NEC', 'new'],
  [74, 'FRES', 'MWC', 'new'],
  [74, 'GMU', 'NEC', 'new'],
  [74, 'GRAM', 'SUN', 'new'],
  [74, 'KENT', 'OVC', 'new'],
  [74, 'LIP', 'NEC', 'new'],
  [74, 'LIU', 'NEC', 'new'],
  [74, 'NIU', 'OVC', 'new'],
  [74, 'OHIO', 'OVC', 'new'],
  [74, 'OMA', 'OVC', 'new'],
  [74, 'RMU', 'NEC', 'new'],
  [74, 'STL', 'OVC', 'new'],
  [74, 'SJSU', 'MWC', 'new'],
  [74, 'SIUE', 'OVC', 'new'],
  [74, 'SEMO', 'OVC', 'new'],
  [74, 'SOU', 'SOCON', 'new'],
  [74, 'TROY', 'OVC', 'new'],
  [74, 'UCSD', 'SKY', 'new'],
  [74, 'UMAS', 'NEC', 'new'],
  [74, 'UNCW', 'NEC', 'new'],
];

/** One stretch of a school's history: its conference, or the years it was dropped. `from`/`to` null mean the beginning / still going. */
export interface ConferenceStint {
  from: number | null;
  to: number | null;
  /** Null while dropped, and for the years before a drop that no conference was recorded for. */
  conf: string | null;
  state: 'member' | 'dropped' | 'unrecorded';
  /** How the stretch began: with the league, a new program, a move, or a program returning. */
  begins: 'beginning' | ConferenceEventKind;
}

/**
 * A school's conferences in order. A school with no listed change has been in its current conference since the beginning; one that was
 * dropped has no recorded conference before the drop.
 */
export function conferenceStints(teamId: string, current: string | null, events: readonly ConferenceEvent[] = JC_CONFERENCE_EVENTS): ConferenceStint[] {
  const mine = events.filter(e => e[1] === teamId).sort((a, b) => a[0] - b[0]);
  if (mine.length === 0) return current ? [{ from: null, to: null, conf: current, state: 'member', begins: 'beginning' }] : [];
  const out: ConferenceStint[] = [];
  if (mine[0][3] === 'drop') out.push({ from: null, to: mine[0][0] - 1, conf: null, state: 'unrecorded', begins: 'beginning' });
  // A school whose first listed change is a move ("Houston: AAC->B12") was in the conference it left from the beginning.
  const origin = mine[0][3] === 'move' ? mine[0][4] : undefined;
  if (origin) out.push({ from: null, to: mine[0][0] - 1, conf: origin, state: 'member', begins: 'beginning' });
  mine.forEach(([season, , conf, kind], i) => {
    out.push({ from: season, to: i + 1 < mine.length ? mine[i + 1][0] - 1 : null, conf, state: conf === null ? 'dropped' : 'member', begins: kind });
  });
  return out;
}
