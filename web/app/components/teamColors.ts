import type { CSSProperties } from 'react';
import { inkFor } from '../../engine/shared/ink';
import type { LeagueId, Team } from '../../engine/shared/types';

export interface TeamTheme { primary: string; secondary: string; ink: string }

/** FBA team colours, hand-picked from each team's current logo (presentation only; edit freely). */
export const TEAM_COLORS: Record<string, { primary: string; secondary: string }> = {
  ATL: { primary: '#B01818', secondary: '#111111' },
  BOS: { primary: '#1A1A1A', secondary: '#C8C8C8' },
  CAR: { primary: '#16204A', secondary: '#D4AF37' },
  CHI: { primary: '#173552', secondary: '#6FB2D8' },
  CIN: { primary: '#16207A', secondary: '#F07A1A' },
  CP: { primary: '#3A1638', secondary: '#8E4A6E' },
  CGG: { primary: '#1E4D2B', secondary: '#5A9A72' },
  DCB: { primary: '#E01818', secondary: '#111111' },
  DEN: { primary: '#3A1A12', secondary: '#B07232' },
  DET: { primary: '#16203E', secondary: '#F04A30' },
  FLO: { primary: '#10162E', secondary: '#4FCFCF' },
  HON: { primary: '#127272', secondary: '#F09434' },
  LA: { primary: '#111111', secondary: '#F2B516' },
  BOI: { primary: '#2E8BDB', secondary: '#0A1A52' },
  MW: { primary: '#173C74', secondary: '#6FB2F0' },
  MAN: { primary: '#4F2F92', secondary: '#D2743A' },
  MEM: { primary: '#173A58', secondary: '#4FB2F0' },
  MIL: { primary: '#123A38', secondary: '#F2B430' },
  MON: { primary: '#173552', secondary: '#1A92F0' },
  NO: { primary: '#121A3A', secondary: '#B8965A' },
  NY: { primary: '#2F6FD6', secondary: '#333333' },
  OAK: { primary: '#3F7F3F', secondary: '#F2B416' },
  OV: { primary: '#7A1A34', secondary: '#8FB0D0' },
  PHI: { primary: '#0F2C78', secondary: '#E4102B' },
  PHX: { primary: '#6A2FA8', secondary: '#F07A1A' },
  SAS: { primary: '#111111', secondary: '#B07232' },
  SEA: { primary: '#127A16', secondary: '#111111' },
  STL: { primary: '#D81834', secondary: '#141A3A' },
  TEX: { primary: '#8E1616', secondary: '#EFEFD0' },
  TOR: { primary: '#F07A16', secondary: '#111111' },
  VAN: { primary: '#125494', secondary: '#1A92D6' },
  VEG: { primary: '#E0661A', secondary: '#111111' },
};

export { inkFor };

/**
 * Each logo comes with its own colours. A team that has worn more than one logo lists every one, from the season it started (as in the
 * logo manifest); TEAM_COLORS is the pair for the logo worn in S79, and the only pair a one-logo team needs. A test fails when the
 * manifest has a logo with no entry here.
 */
export const COLOR_ERAS: Record<string, { from: number; primary: string; secondary: string }[]> = {
  CAR: [
    { from: 41, primary: '#054F56', secondary: '#D21855' },
    { from: 68, primary: '#111111', secondary: '#C7921F' },
    { from: 73, ...TEAM_COLORS.CAR },
  ],
  CGG: [
    { from: 1, primary: '#314C23', secondary: '#EACD96' },
    { from: 22, primary: '#2B4B18', secondary: '#EDB00E' },
    { from: 47, ...TEAM_COLORS.CGG },
  ],
  CHI: [
    { from: 45, primary: '#1A2333', secondary: '#B9BDBF' },
    { from: 49, ...TEAM_COLORS.CHI },
    { from: 81, primary: '#F80214', secondary: '#61CAFB' },
  ],
  CIN: [
    { from: 45, primary: '#D9620A', secondary: '#1886FE' },
    { from: 64, primary: '#12222C', secondary: '#F96E1B' },
    { from: 79, ...TEAM_COLORS.CIN },
  ],
  CP: [
    { from: 1, primary: '#4C322C', secondary: '#CA9550' },
    { from: 35, primary: '#682A50', secondary: '#F5EDD5' },
    { from: 57, ...TEAM_COLORS.CP },
  ],
  DCB: [
    { from: 1, primary: '#C4071F', secondary: '#111111' },
    { from: 44, primary: '#100C1B', secondary: '#F63527' },
    { from: 79, ...TEAM_COLORS.DCB },
  ],
  DEN: [
    { from: 61, ...TEAM_COLORS.DEN },
    { from: 80, primary: '#2A1610', secondary: '#E09A1F' },
  ],
  DET: [
    { from: 59, ...TEAM_COLORS.DET },
    { from: 80, primary: '#10204E', secondary: '#2F7BEA' },
  ],
  FLO: [
    { from: 45, primary: '#18242F', secondary: '#988555' },
    { from: 63, ...TEAM_COLORS.FLO },
  ],
  MAN: [
    { from: 68, ...TEAM_COLORS.MAN },
    { from: 80, primary: '#4B1FB0', secondary: '#C9CCD6' },
  ],
  MIL: [
    { from: 35, primary: '#4A4E1E', secondary: '#F5CA2E' },
    { from: 45, ...TEAM_COLORS.MIL },
  ],
  MON: [
    { from: 1, primary: '#8B4A35', secondary: '#D4AD8F' },
    { from: 11, primary: '#053167', secondary: '#3177AE' },
    { from: 12, primary: '#09172D', secondary: '#EF6F09' },
    { from: 57, primary: '#0B1934', secondary: '#B2BBC5' },
    { from: 79, ...TEAM_COLORS.MON },
  ],
  MW: [
    { from: 41, primary: '#0053B8', secondary: '#00245E' },
    { from: 78, ...TEAM_COLORS.MW },
  ],
  NO: [
    { from: 45, primary: '#111111', secondary: '#C9A038' },
    { from: 57, ...TEAM_COLORS.NO },
  ],
  OAK: [
    { from: 1, primary: '#0E6A3A', secondary: '#F7CD07' },
    { from: 51, ...TEAM_COLORS.OAK },
    { from: 80, primary: '#0B7A3E', secondary: '#F5B800' },
  ],
  NY: [
    { from: 63, ...TEAM_COLORS.NY },
    { from: 81, primary: '#012C7D', secondary: '#0052EE' },
  ],
  OV: [
    { from: 41, primary: '#6B0417', secondary: '#166C6E' },
    { from: 70, ...TEAM_COLORS.OV },
    { from: 81, primary: '#760529', secondary: '#73BDE9' },
  ],
  SAS: [
    { from: 1, primary: '#964619', secondary: '#EDC98B' },
    { from: 28, primary: '#714D2A', secondary: '#D6CAB1' },
    { from: 57, ...TEAM_COLORS.SAS },
  ],
  SEA: [
    { from: 59, primary: '#010D12', secondary: '#54CA44' },
    { from: 77, primary: '#061B25', secondary: '#6DB42E' },
    { from: 78, ...TEAM_COLORS.SEA },
    { from: 80, primary: '#017A48', secondary: '#C4F916' },
  ],
  STL: [
    { from: 35, primary: '#0D0F17', secondary: '#B11024' },
    { from: 57, ...TEAM_COLORS.STL },
    { from: 81, primary: '#B60114', secondary: '#FCBD02' },
  ],
  TOR: [
    { from: 68, primary: '#791D33', secondary: '#DC6222' },
    { from: 79, ...TEAM_COLORS.TOR },
  ],
};

let currentSeason = 79;

/** The season colours default to; the shell sets it from the calendar's season so every page flips with the logo. */
export function setCurrentSeason(season: number): void {
  currentSeason = season;
}

/** The pair a team wears in a season: the latest era entry that has started, else the base pair. */
export function colorsFor(teamId: string, season: number): { primary: string; secondary: string } | undefined {
  const era = (COLOR_ERAS[teamId] ?? []).filter(e => e.from <= season).sort((a, b) => b.from - a.from)[0];
  return era ?? TEAM_COLORS[teamId];
}

/** `season` is the season the page shows (a past champion, a box score); without it, the current season. */
export function teamTheme(team: Team, league: LeagueId, season: number = currentSeason): TeamTheme {
  const hit = league === 'fba' ? colorsFor(team.teamId, season) : undefined;
  if (!hit) return { primary: team.badge.bg, secondary: team.badge.accent ?? team.badge.bg, ink: team.badge.fg };
  return { primary: hit.primary, secondary: hit.secondary, ink: inkFor(hit.primary) };
}

const lum = (hex: string): number => {
  const n = parseInt(hex.replace('#', '').padEnd(6, '0').slice(0, 6), 16);
  return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
};
const NEAR_WHITE = 0.85;

/** The colour a white scorebug tints with: the primary, or the secondary when the primary is near white (many schools' badge background is). */
export function lightAccent(theme: TeamTheme): string {
  return lum(theme.primary) > NEAR_WHITE && lum(theme.secondary) <= NEAR_WHITE ? theme.secondary : theme.primary;
}

/**
 * The CSS variables for a team. `--team-line` is the colour of thin accents on a light page (card banners, the active tab, bars): the primary,
 * or the secondary when the primary is near white, so a school whose badge background is white still shows its colour.
 */
export function teamVars(theme: TeamTheme): CSSProperties {
  return { '--team': theme.primary, '--team-2': theme.secondary, '--team-ink': theme.ink, '--team-line': lightAccent(theme) } as CSSProperties;
}

/**
 * A team's colours for a filled panel (a title banner, a trophy shelf): the primary, unless it is near white, in which case the secondary
 * leads and the primary becomes the trim, so the panel still reads as the team's.
 */
export function bannerTheme(theme: TeamTheme): TeamTheme {
  const main = lightAccent(theme);
  return main === theme.primary ? theme : { primary: main, secondary: theme.primary, ink: inkFor(main) };
}
