import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { CalendarFile, Franchise, FranchisesFile, HallOfFameFile, JcRecruitingHistoryFile, LogoManifest, MetaFile, PlayerBiosFile, PlayersFile, RecruitingFile, RostersFile, SummaryFile, TeamsFile, TransactionsFile } from '../engine/shared/types';
import { rookieStepId, withExpansionStep, withQualifyingStep, withRookieStep } from '../engine/shared/calendar';
import { EXPANSION_SEASON } from '../engine/shared/expansion';
import { refreshExpansionTeams } from './expansionTeams';
import { repairClassYears } from './classYears';
import { DRAFT_MATCHES, matchDraftPicks, mergePlayerRecords, PLAYER_MERGES, replacePlayerId } from './draftMatches';
import { applyDivisions } from './divisions';
import { schemaForPath } from '../engine/shared/schemaRegistry';
import { assemble } from './assemble';
import { buildD2History, buildLeagueHistory, d2LeagueMoves, D2_TABS } from './d2History';
import { buildDraftHistory, keepLaterDrafts } from './draftHistory';
import { DraftHistoryFile } from '../engine/shared/types';
import { buildPastTransactions } from './pastTransactions';
import { planHistoryImport } from './historyRun';
import { runBracketImport } from './history/mergeBrackets';
import type { BracketEntry } from './history/convertBrackets';
import { buildWcHistory, WC_SHEET_TAB } from './wcHistory';
import { JC_HISTORY_TABS, planJcHistory } from './jcHistoryRun';
import { JC_RECRUITING_TABS, keepSavedClasses, planJcRecruitingHistory } from './jcRecruitingHistory';
import { JC_LAST_SEASON } from './jcHistory';
import { D2_LOGO_FOLDER, wireD2Logos, type D2LogoColors } from './d2Logos';
import { JC_LOGO_FOLDER, wireJcLogos, type JcLogoColors } from './jcLogos';
import { planJcSchools } from './jcSchools';
import { parseNationalChampions } from './sheets/jcHistory';
import { buildLogoManifest, diffLogoManifests } from './logoManifest';
import { missingColorEras, suggestLogoColors } from './logoColors';
import { COLOR_ERAS } from '../app/components/teamColors';
import { Report } from './report';
import { assembleRefresh } from './refresh';
import { applyNameFixes, planNameFixes } from './fixNames';
import { buildClassImport, previousImportProblem } from './recruitingClassImport';
import { d2DraftTabSeason } from './sheets/d2History';
import { draftTabKind } from './sheets/drafts';
import { buildEvents, parseEventsTab } from './sheets/events';
import { parseFranchiseTab } from './sheets/franchises';
import { parseHallOfFameTab } from './sheets/hallOfFame';
import { parseTeamTabCounts } from './sheets/teamTabs';
import { TROPHY_AWARDS, trophyCase } from '../engine/history/trophies';
import { parseCalendarTab, parseD2ReservesTab, parseD2RosterTab, parseFbaRosterTab, parseFreeAgentsTab, parsePickRows } from './sheets/parsers';
import { parsePlayersTab } from './sheets/playersTab';
import { parseClassSection } from './sheets/recruitingClass';
import { parseDataArg, parseFileArg } from './dataArg';
import { withSeasonStart } from './seasonStart';
import { downloadWorkbook, readTabs, readUnderlines } from './sheets/xlsx';
import { parseBracketFile, parseD2Playoffs, parseFbaPlayoffs, parseFbaResults } from './txt/archives';
import { parseRosterTxt } from './txt/rosters';

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = path.resolve(WEB, '..');
const DATA = path.join(WEB, 'data');
const CACHE = path.join(WEB, 'importers', '.cache');
const REPORT = path.join(WEB, 'importers', 'import-report.md');
const SHEETS = {
  rosters: '1f5j4rhYDK7HB8j9Zz-JHDrhRqEYDSxkgfwQcuqP-A2w',
  main: '1p5oLB9lJvsVKIyaiEOOg9luPxGBdY3yy5SOGq7edMUM',
  draft: '1e3YJEurdTk5y2XKHQcgttCbknZZsJOB8RhR10_gG1W4',
  collegeHistory: '1jgB8AI5dMjSXuSNQm3szoeRF5rIYcgmPXin-idAgE84',
  pastStandings: '1FuPd67Vj8L4Zy4J53Z2jZzw_oqEa-1S5Lzztwq-NDpI',
  teamHistory: '1_oz7ULZMsaFInj-ncqs8qUm_5UBBNffJM_x9_ZOvQFU',
  d2: '16oZgCRFdQLF4NVOecz5lhS_xJXI4YTh-NDDM7gQCXAc',
  jcSchools: '1T1gR1wQBVLfzL0o6cO2QKMTDsLDMIo03OJrF4t0CZZ8',
};

const read = (rel: string) => readFileSync(path.join(REPO, rel), 'utf8');

const readJson = <T>(rel: string): T => JSON.parse(readFileSync(path.join(DATA, ...rel.split('/')), 'utf8')) as T;

/** The data folder to write: web/data, or the folder given with --data <dir> (use a scratch copy for checks). */
function dataDir(): string {
  const r = parseDataArg(process.argv, DATA);
  if ('error' in r) {
    console.error(r.error);
    process.exit(1);
  }
  return r.dir;
}

/** The folder given with --data <dir>; exits when absent. Import modes that write history need an explicit folder. */
function requireDataDir(flag: string): string {
  const r = parseDataArg(process.argv, '');
  if ('error' in r || !r.dir) {
    console.error(`${flag} needs --data <dir>: the data folder to read and write (use a scratch copy first).`);
    process.exit(1);
  }
  return r.dir;
}
const readDataJson = <T>(dir: string, rel: string): T | null => {
  const file = path.join(dir, ...rel.split('/'));
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as T) : null;
};
/** Validates `doc` against its path's schema, then writes it; exits without writing on a schema failure. */
function writeDoc(dir: string, rel: string, doc: unknown): void {
  const checked = schemaForPath(rel)?.safeParse(doc);
  if (!checked?.success) {
    console.error(`The built ${rel} fails its schema; nothing was written.${checked && !checked.success ? `\n${checked.error.issues.slice(0, 5).map(i => `${i.path.join('.')}: ${i.message}`).join('\n')}` : ''}`);
    process.exit(1);
  }
  const file = path.join(dir, ...rel.split('/'));
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(doc, null, 2) + '\n');
  console.log(`Wrote ${file}.`);
}
/** Prints a report's warnings and errors to the console (3c imports write no report file). */
function printReport(report: Report): void {
  for (const e of report.entries.filter(x => x.level !== 'info')) console.warn(`${e.level}: [${e.topic}] ${e.message}`);
}

async function refreshRosters(): Promise<void> {
  const meta = readJson<MetaFile>('meta.json');
  const season = meta.currentSeason;
  for (const league of ['fba', 'fbad2']) {
    const rel = `leagues/${league}/S${season}/transactions.json`;
    if (existsSync(path.join(DATA, ...rel.split('/'))) && readJson<TransactionsFile>(rel).entries.length > 0) {
      console.error(`Refusing to refresh: moves have already been made in the app (${rel}). Refreshing would overwrite them.`);
      process.exit(1);
    }
  }
  const report = new Report();
  rmSync(path.join(CACHE, `${SHEETS.rosters}.xlsx`), { force: true });
  rmSync(path.join(CACHE, `${SHEETS.draft}.xlsx`), { force: true });
  console.log('Downloading current Rosters and Draft History sheets...');
  const rostersBook = await downloadWorkbook(SHEETS.rosters, CACHE);
  const faTab = `Free Agents S${season}`;
  const tabs = await readTabs(rostersBook, ['FBA Rosters', 'FBA D2 Rosters', faTab]);
  const underlined = await readUnderlines(rostersBook, 'FBA Rosters');
  const draftBook = await downloadWorkbook(SHEETS.draft, CACHE);
  const pickSeasons = [1, 2, 3, 4].map(i => season + i);
  const draftTabs = await readTabs(draftBook, pickSeasons.map(s => `S${s}`));

  const files = assembleRefresh({
    season,
    players: readJson<PlayersFile>('players.json'),
    fbaTeams: readJson<TeamsFile>('leagues/fba/teams.json'),
    d2Teams: readJson<TeamsFile>('leagues/fbad2/teams.json'),
    fbaSheet: parseFbaRosterTab(tabs['FBA Rosters'], underlined),
    d2Sheet: parseD2RosterTab(tabs['FBA D2 Rosters']),
    reserves: parseD2ReservesTab(tabs['FBA D2 Rosters']),
    freeAgents: parseFreeAgentsTab(tabs[faTab]),
    picks: pickSeasons.flatMap(s => parsePickRows(draftTabs[`S${s}`], s)),
  }, report);

  for (const [rel, doc] of Object.entries(files)) {
    const r = schemaForPath(rel)?.safeParse(doc);
    if (!r?.success) report.error('schema', `${rel}: ${r ? r.error.issues.slice(0, 3).map(i => `${i.path.join('.')} ${i.message}`).join('; ') : 'no schema'}`);
  }
  const reportPath = path.join(WEB, 'importers', 'refresh-report.md');
  writeFileSync(reportPath, report.toMarkdown('Roster refresh report'));
  if (report.hasErrors) {
    console.error(`Refresh found ${report.count('error')} error(s); nothing was written. See web/importers/refresh-report.md`);
    process.exit(1);
  }
  for (const [rel, doc] of Object.entries(files)) {
    const file = path.join(DATA, ...rel.split('/'));
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(doc, null, 2) + '\n');
  }
  console.log(`Refreshed ${Object.keys(files).length} documents (${report.count('warn')} warnings). Report: web/importers/refresh-report.md`);
}

async function importHallOfFame(): Promise<void> {
  const rel = 'leagues/fba/hallOfFame.json';
  const file = path.join(DATA, ...rel.split('/'));
  if (existsSync(file) && !process.argv.includes('--force')) {
    console.error(`${rel} already exists. Re-run with "npm run import -- --hall-of-fame --force" to overwrite it.`);
    process.exit(1);
  }
  const report = new Report();
  rmSync(path.join(CACHE, `${SHEETS.main}.xlsx`), { force: true });
  console.log('Downloading current main sheet...');
  const tabs = await readTabs(await downloadWorkbook(SHEETS.main, CACHE), ['Hall of Fame']);
  const doc = parseHallOfFameTab(tabs['Hall of Fame'], readJson<PlayersFile>('players.json'), report);
  const r = schemaForPath(rel)?.safeParse(doc);
  if (!r?.success) report.error('schema', `${rel}: ${r ? r.error.issues.slice(0, 3).map(i => `${i.path.join('.')} ${i.message}`).join('; ') : 'no schema'}`);
  writeFileSync(path.join(WEB, 'importers', 'hall-of-fame-report.md'), report.toMarkdown('Hall of Fame import report'));
  if (report.hasErrors) {
    console.error(`Hall of Fame import found ${report.count('error')} error(s); nothing was written. See web/importers/hall-of-fame-report.md`);
    process.exit(1);
  }
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(doc, null, 2) + '\n');
  console.log(`Wrote ${rel}: ${doc.classes.length} classes, ${doc.nominees.length} nominees (${report.count('warn')} warnings). Report: web/importers/hall-of-fame-report.md`);
}

async function fixNames(): Promise<void> {
  const report = new Report();
  rmSync(path.join(CACHE, `${SHEETS.main}.xlsx`), { force: true });
  const tabs = await readTabs(await downloadWorkbook(SHEETS.main, CACHE), ['Players']);
  const players = readJson<PlayersFile>('players.json');
  const fixes = planNameFixes(players, parsePlayersTab(tabs['Players']), report);
  writeFileSync(path.join(WEB, 'importers', 'fix-names-report.md'), report.toMarkdown('Name check report'));
  if (!process.argv.includes('--apply')) {
    console.log(`${fixes.length} renames proposed (nothing written). See web/importers/fix-names-report.md, then re-run with --apply.`);
    return;
  }
  const skip = process.argv.flatMap((a, i, all) => (a === '--skip' && all[i + 1] ? [all[i + 1]] : []));
  const next = applyNameFixes(players, fixes, skip);
  const r = schemaForPath('players.json')!.safeParse(next);
  if (!r.success) { console.error('players.json would not validate; nothing written'); process.exit(1); }
  writeFileSync(path.join(DATA, 'players.json'), JSON.stringify(next, null, 2) + '\n');
  console.log(`Renamed ${fixes.filter(f => !skip.includes(f.from)).length} players.`);
}

async function importRecruitingClass(): Promise<void> {
  const meta = readJson<MetaFile>('meta.json');
  const n = meta.currentSeason;
  const boardRel = `leagues/fbajc/S${n - 1}/recruiting.json`;
  const rostersRel = `leagues/fbajc/S${n}/rosters.json`;
  const txRel = `leagues/fbajc/S${n}/transactions.json`;
  if (meta.rosterSeason.fbajc !== n || !existsSync(path.join(DATA, ...rostersRel.split('/')))) {
    console.error(`Set up the S${n} college rosters on the Recruiting page first`);
    process.exit(1);
  }
  const boardFile = path.join(DATA, ...boardRel.split('/'));
  const players = readJson<PlayersFile>('players.json');
  const previous = previousImportProblem(existsSync(boardFile) ? readJson<RecruitingFile>(boardRel) : null, players);
  if (previous) {
    console.error(previous);
    process.exit(1);
  }
  if (existsSync(path.join(DATA, ...boardRel.split('/'))) && !process.argv.includes('--force')) {
    console.error(`${boardRel} already exists. Re-run with "npm run import -- --recruiting-class --force" to overwrite it.`);
    process.exit(1);
  }
  const report = new Report();
  rmSync(path.join(CACHE, `${SHEETS.collegeHistory}.xlsx`), { force: true });
  rmSync(path.join(CACHE, `${SHEETS.main}.xlsx`), { force: true });
  console.log('Downloading the FBAJC history sheet and the main sheet...');
  const recruitingTabs = await readTabs(await downloadWorkbook(SHEETS.collegeHistory, CACHE), ['FBA JC Recruiting']);
  const playersTabs = await readTabs(await downloadWorkbook(SHEETS.main, CACHE), ['Players']);
  const rows = parseClassSection(recruitingTabs['FBA JC Recruiting'], n);
  const txFile = path.join(DATA, ...txRel.split('/'));
  const files = buildClassImport({
    rows,
    classOf: n,
    players,
    bios: readJson<PlayerBiosFile>('leagues/fba/playerBios.json'),
    teams: readJson<TeamsFile>('leagues/fbajc/teams.json'),
    rosters: readJson<RostersFile>(rostersRel),
    tx: existsSync(txFile) ? readJson<TransactionsFile>(txRel) : { league: 'fbajc', season: n, entries: [] },
    calendar: readJson<CalendarFile>('calendar.json'),
    sheet: parsePlayersTab(playersTabs['Players']),
  }, report, { batchId: `import-s${n}-class` });
  for (const f of files) {
    const r = schemaForPath(f.path)?.safeParse(f.doc);
    if (!r?.success) report.error('schema', `${f.path}: ${r ? r.error.issues.slice(0, 3).map(i => `${i.path.join('.')} ${i.message}`).join('; ') : 'no schema'}`);
  }
  writeFileSync(path.join(WEB, 'importers', 'recruiting-class-report.md'), report.toMarkdown(`S${n} class import report`));
  if (report.hasErrors) {
    console.error(`The class import found ${report.count('error')} error(s); nothing was written. See web/importers/recruiting-class-report.md`);
    process.exit(1);
  }
  for (const f of files) {
    const file = path.join(DATA, ...f.path.split('/'));
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(f.doc, null, 2) + '\n');
  }
  console.log(`Wrote ${files.length} documents for the S${n} class: ${rows.length} recruits (${report.count('warn')} warnings). Report: web/importers/recruiting-class-report.md`);
}

/** Every `*.json` under `dir`, by relative path, skipping the save server's backup and journal folders. */
function readJsonDocs(dir: string): Map<string, unknown> {
  const docs = new Map<string, unknown>();
  const walk = (rel: string): void => {
    for (const e of readdirSync(path.join(dir, ...rel.split('/').filter(Boolean)), { withFileTypes: true })) {
      if (e.name === '.backups' || e.name === '.journal') continue;
      const child = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(child);
      else if (e.name.endsWith('.json')) docs.set(child, JSON.parse(readFileSync(path.join(dir, ...child.split('/')), 'utf8')));
    }
  };
  walk('');
  return docs;
}

async function importHistory(): Promise<void> {
  const r = parseDataArg(process.argv, '');
  if ('error' in r || !r.dir) {
    console.error('--history needs --data <dir>: the data folder to read and write (use a scratch copy first).');
    process.exit(1);
  }
  const dir = r.dir;
  const report = new Report();
  rmSync(path.join(CACHE, `${SHEETS.main}.xlsx`), { force: true });
  rmSync(path.join(CACHE, `${SHEETS.pastStandings}.xlsx`), { force: true });
  console.log('Downloading the main sheet and the past standings sheet...');
  const seasons = Array.from({ length: 8 }, (_, k) => 71 + k);
  const tabs = await readTabs(await downloadWorkbook(SHEETS.main, CACHE), ['Championships', 'Awards, Conference Titles, & AS', 'All-FBA Teams', 'Players', 'FBA Awards Won By Player']);
  const standingTabs = await readTabs(await downloadWorkbook(SHEETS.pastStandings, CACHE), seasons.map(s => `S${s}`));

  const files = planHistoryImport({
    docs: readJsonDocs(dir),
    tabs,
    standingTabs,
    ppgText: read('FBA/League-Points-Stats.txt'),
    brackets: JSON.parse(readFileSync(path.join(WEB, 'importers', 'history', 'fbaBrackets.json'), 'utf8')),
  }, report);

  writeFileSync(path.join(WEB, 'importers', 'history-report.md'), report.toMarkdown('History import report'));
  if (report.hasErrors) {
    console.error(`The history import found ${report.count('error')} error(s); nothing was written. See web/importers/history-report.md`);
    process.exit(1);
  }
  for (const [rel, doc] of files) {
    const file = path.join(dir, ...rel.split('/'));
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(doc, null, 2) + '\n');
  }
  const merged = report.entries.filter(e => e.topic === 'duplicates' && e.level === 'info').length;
  const bios = (files.find(f => f[0] === 'leagues/fba/playerBios.json')?.[1] as PlayerBiosFile).bios.length;
  const summaries = files.filter(f => /^leagues\/fba\/S\d+\/summary\.json$/.test(f[0])).length;
  console.log(`Merged ${merged} duplicate players; wrote ${summaries} summaries and ${bios} bios to ${dir} (${report.count('warn')} warnings). Report: web/importers/history-report.md`);
}

/** Rebuilds logos/manifest.json from the FBA Logos folder, after logos are added or renamed. Writes nothing else. */
function refreshLogos(): void {
  const rel = 'logos/manifest.json';
  const report = new Report();
  const manifest = buildLogoManifest(path.join(REPO, 'FBA Logos'), report);
  const checked = schemaForPath(rel)?.safeParse(manifest);
  if (!checked?.success) {
    console.error(`The rebuilt ${rel} fails its schema; nothing was written.`);
    process.exit(1);
  }
  const file = path.join(dataDir(), ...rel.split('/'));
  const before = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as LogoManifest) : null;
  const { added, removed, changed } = diffLogoManifests(before, manifest);
  for (const e of report.entries.filter(x => x.level === 'warn')) console.warn(`warning: ${e.message}`);
  if (added.length + removed.length + changed.length === 0) {
    console.log(`${rel} is already up to date.`);
    warnMissingColors(manifest);
    return;
  }
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(manifest, null, 2) + '\n');
  for (const [label, list] of [['Added', added], ['Removed', removed], ['Changed', changed]] as const) {
    if (list.length) console.log(`${label}: ${list.join(', ')}`);
  }
  console.log(`Wrote ${file}.`);
  warnMissingColors(manifest);
}

/** Every logo a team has worn needs its colour pair in COLOR_ERAS (app/components/teamColors.ts); this says which are missing and suggests a pair from the logo. */
function warnMissingColors(manifest: LogoManifest): void {
  const teamsFile = path.join(dataDir(), 'leagues', 'fba', 'teams.json');
  if (!existsSync(teamsFile)) return;
  const teams = (JSON.parse(readFileSync(teamsFile, 'utf8')) as { teams: { teamId: string; logoFolder: string | null }[] }).teams;
  for (const m of missingColorEras(manifest, teams, COLOR_ERAS)) {
    const suggestion = suggestLogoColors(readFileSync(path.join(REPO, 'FBA Logos', 'FBA_Main', m.folder, m.file)));
    const pair = suggestion ? `suggested { from: ${m.from}, primary: '${suggestion.primary}', secondary: '${suggestion.secondary}' }` : 'no suggestion (the PNG could not be read)';
    console.warn(`warning: ${m.teamId} has a logo from S${m.from} (${m.file}) with no colours. Add it to COLOR_ERAS.${m.teamId} in web/app/components/teamColors.ts: ${pair}`);
  }
}

/** Reads each franchise's name eras from the team history sheet into leagues/fba/franchises.json. Writes nothing else. */
async function importFranchises(): Promise<void> {
  const rel = 'leagues/fba/franchises.json';
  const dir = dataDir();
  rmSync(path.join(CACHE, `${SHEETS.teamHistory}.xlsx`), { force: true });
  console.log('Downloading the team history sheet (about 75 MB)...');
  const book = await downloadWorkbook(SHEETS.teamHistory, CACHE);
  const tabs = await readTabs(book, n => /^[A-Z]+$/.test(n));
  const ids = Object.keys(tabs);
  const franchises: Franchise[] = [];
  for (const id of ids) {
    const { eras, problems } = parseFranchiseTab(tabs[id]);
    for (const p of problems) console.warn(`warning: ${id} ${p}`);
    if (eras.length) franchises.push({ teamId: id, eras });
    else console.warn(`warning: ${id} has no name eras`);
  }
  const doc: FranchisesFile = { franchises };
  if (!franchises.length || !schemaForPath(rel)?.safeParse(doc).success) {
    console.error(`The parsed ${rel} is empty or fails its schema; nothing was written.`);
    process.exit(1);
  }
  const teamsFile = path.join(dir, 'leagues', 'fba', 'teams.json');
  if (existsSync(teamsFile)) {
    const known = new Set((JSON.parse(readFileSync(teamsFile, 'utf8')) as TeamsFile).teams.map(t => t.teamId));
    const extra = franchises.filter(f => !known.has(f.teamId)).map(f => f.teamId);
    if (extra.length) console.log(`Not in teams.json yet: ${extra.join(', ')}`);
  }
  const file = path.join(dir, ...rel.split('/'));
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(doc, null, 2) + '\n');
  const eraCount = franchises.reduce((n, f) => n + f.eras.length, 0);
  console.log(`Wrote ${file}: ${franchises.length} franchises, ${eraCount} name eras.`);
}

/** Reads the draft sheet's S49–S79 FBA and expansion drafts into leagues/fba/draftHistory.json. Writes nothing else. */
async function importDraftHistory(): Promise<void> {
  const dir = requireDataDir('--drafts');
  const players = readDataJson<PlayersFile>(dir, 'players.json');
  const franchises = readDataJson<FranchisesFile>(dir, 'leagues/fba/franchises.json');
  if (!players || !franchises) {
    console.error('--drafts needs players.json and leagues/fba/franchises.json in the data folder (run --franchises first).');
    process.exit(1);
  }
  const given = parseFileArg(process.argv);
  if ('error' in given) {
    console.error(given.error);
    process.exit(1);
  }
  let workbook: string;
  if (given.file) {
    if (!existsSync(given.file)) {
      console.error(`--file: ${given.file} doesn't exist.`);
      process.exit(1);
    }
    console.log(`Reading the draft history from ${given.file}...`);
    workbook = given.file;
  } else {
    rmSync(path.join(CACHE, `${SHEETS.draft}.xlsx`), { force: true });
    console.log('Downloading the draft history sheet...');
    workbook = await downloadWorkbook(SHEETS.draft, CACHE);
  }
  const tabs = await readTabs(workbook, n => { const k = draftTabKind(n); return !!k && k.season <= 79; });
  const report = new Report();
  const doc = buildDraftHistory(tabs, { players, franchises, lastSeason: 79 }, report);
  printReport(report);
  for (const d of doc.drafts) console.log(`S${d.season} ${d.kind}: ${d.picks.filter(p => p.pick !== null).length} picks, ${d.picks.filter(p => p.pick === null).length} undrafted`);
  const existing = readDataJson<DraftHistoryFile>(dir, 'leagues/fba/draftHistory.json');
  const kept = keepLaterDrafts(existing, doc, 79);
  const later = kept.drafts.length - doc.drafts.length;
  if (later > 0) console.log(`Kept ${later} later draft${later === 1 ? '' : 's'} (after S79) from the existing file.`);
  writeDoc(dir, 'leagues/fba/draftHistory.json', DraftHistoryFile.parse(kept));
}

/** Reads the D2 history sheet and the draft sheet's D2 tabs into the D2 season summaries, leagueHistory.json and draftHistory.json. */
async function importD2History(): Promise<void> {
  const dir = requireDataDir('--d2-history');
  const players = readDataJson<PlayersFile>(dir, 'players.json');
  const teams = readDataJson<TeamsFile>(dir, 'leagues/fbad2/teams.json');
  if (!players || !teams) {
    console.error('--d2-history needs players.json and leagues/fbad2/teams.json in the data folder.');
    process.exit(1);
  }
  rmSync(path.join(CACHE, `${SHEETS.d2}.xlsx`), { force: true });
  rmSync(path.join(CACHE, `${SHEETS.draft}.xlsx`), { force: true });
  console.log('Downloading the D2 history and draft sheets...');
  const d2Tabs = await readTabs(await downloadWorkbook(SHEETS.d2, CACHE), Object.values(D2_TABS));
  const draftTabs = await readTabs(await downloadWorkbook(SHEETS.draft, CACHE), n => d2DraftTabSeason(n) !== null);
  const existing = new Map<number, SummaryFile>();
  for (let n = 1; n <= 200; n++) {
    const s = readDataJson<SummaryFile>(dir, `leagues/fbad2/S${n}/summary.json`);
    if (s) existing.set(n, s);
  }
  const report = new Report();
  const out = buildD2History(d2Tabs, draftTabs, { players, teams, existing }, report);
  printReport(report);
  if (report.count('error') > 0) {
    console.error(`Found ${report.count('error')} error(s); nothing was written.`);
    process.exit(1);
  }
  const docs: [string, unknown][] = [
    ...out.summaries.map((s): [string, unknown] => [`leagues/fbad2/S${s.season}/summary.json`, s]),
    ['leagues/fbad2/leagueHistory.json', out.leagueHistory],
    ['leagues/fbad2/draftHistory.json', out.drafts],
  ];
  // Validate everything before the first write, so a bad doc never leaves the others half-written.
  const bad = docs.flatMap(([rel, doc]) => {
    const r = schemaForPath(rel)?.safeParse(doc);
    return r?.success ? [] : [`${rel}: ${r ? r.error.issues.slice(0, 5).map(i => `${i.path.join('.')}: ${i.message}`).join('; ') : 'no schema'}`];
  });
  if (bad.length) {
    console.error(`Some built docs fail their schema; nothing was written.\n${bad.join('\n')}`);
    process.exit(1);
  }
  const apart = out.leagueHistory.teams.filter(h => {
    const open = h.spells.find(sp => sp.to === null);
    return open && teams.teams.some(t => t.teamId === h.teamId && t.group !== open.group);
  }).length;
  if (apart > 0) console.warn(`warning: ${apart} team(s) have a teams.json group that differs from their open league spell; run --d2-leagues first.`);
  for (const [rel, doc] of docs) writeDoc(dir, rel, doc);
  const seasons = out.summaries.map(s => s.season);
  console.log(`Wrote ${out.summaries.length} summaries (S${Math.min(...seasons)}–S${Math.max(...seasons)}), ${out.leagueHistory.teams.length} team league histories, ${out.drafts.drafts.length} drafts (${out.drafts.drafts.reduce((n, d) => n + d.picks.length, 0)} picks).`);
}

/** Moves each D2 team's group in teams.json to the league its open Team League History spell names. */
async function importD2Leagues(): Promise<void> {
  const dir = requireDataDir('--d2-leagues');
  const teams = readDataJson<TeamsFile>(dir, 'leagues/fbad2/teams.json');
  if (!teams) {
    console.error('--d2-leagues needs leagues/fbad2/teams.json in the data folder.');
    process.exit(1);
  }
  rmSync(path.join(CACHE, `${SHEETS.d2}.xlsx`), { force: true });
  console.log('Downloading the D2 history sheet...');
  const tabs = await readTabs(await downloadWorkbook(SHEETS.d2, CACHE), [D2_TABS.leagues]);
  const report = new Report();
  const history = buildLeagueHistory(tabs[D2_TABS.leagues] ?? [], teams, report);
  const { next, moves, problems } = d2LeagueMoves(teams, history);
  printReport(report);
  if (report.count('error') > 0 || problems.length) {
    for (const p of problems) console.error(p);
    console.error('Nothing was written.');
    process.exit(1);
  }
  if (!moves.length) {
    console.log('No league changes.');
    return;
  }
  for (const m of moves) console.log(`${m.name}: ${m.from} → ${m.to}`);
  writeDoc(dir, 'leagues/fbad2/teams.json', next);
}

/** Reads the main sheet's Transactions tab into leagues/fba/pastTransactions.json. Writes nothing else. */
async function importPastTransactions(): Promise<void> {
  const dir = requireDataDir('--transactions');
  const players = readDataJson<PlayersFile>(dir, 'players.json');
  const franchises = readDataJson<FranchisesFile>(dir, 'leagues/fba/franchises.json');
  if (!players || !franchises) {
    console.error('--transactions needs players.json and leagues/fba/franchises.json in the data folder (run --franchises first).');
    process.exit(1);
  }
  rmSync(path.join(CACHE, `${SHEETS.main}.xlsx`), { force: true });
  console.log('Downloading the main history sheet...');
  const tabs = await readTabs(await downloadWorkbook(SHEETS.main, CACHE), ['Transactions']);
  const report = new Report();
  const doc = buildPastTransactions(tabs['Transactions'] ?? [], { players, franchises }, report);
  printReport(report);
  for (const s of doc.seasons) console.log(`S${s.season}: ${s.entries.length} entries`);
  console.log(`${doc.seasons.length} seasons, ${doc.seasons.reduce((n, s) => n + s.entries.length, 0)} entries.`);
  writeDoc(dir, 'leagues/fba/pastTransactions.json', doc);
}

/** Reads the main sheet's Events tab plus importers/history/ruleChanges.json into leagues/fba/events.json. Writes nothing else. */
async function importEvents(): Promise<void> {
  const dir = requireDataDir('--events');
  rmSync(path.join(CACHE, `${SHEETS.main}.xlsx`), { force: true });
  console.log('Downloading the main history sheet...');
  const tabs = await readTabs(await downloadWorkbook(SHEETS.main, CACHE), ['Events']);
  const rules = JSON.parse(readFileSync(path.join(WEB, 'importers', 'history', 'ruleChanges.json'), 'utf8')) as { season: number; lines: string[] }[];
  const doc = buildEvents(parseEventsTab(tabs['Events'] ?? []), rules);
  console.log(`${doc.before.length} pre-FBA notes, ${doc.seasons.length} seasons with notes or rules.`);
  writeDoc(dir, 'leagues/fba/events.json', doc);
}

/** Compares each team tab's trophy counts on the team history sheet with the counts derived from the app's data. Read-only. */
async function checkTrophies(): Promise<void> {
  const dir = requireDataDir('--check-trophies');
  const teams = readDataJson<TeamsFile>(dir, 'leagues/fba/teams.json');
  if (!teams) {
    console.error('--check-trophies needs leagues/fba/teams.json in the data folder.');
    process.exit(1);
  }
  const fbaDir = path.join(dir, 'leagues', 'fba');
  const summaries = readdirSync(fbaDir, { withFileTypes: true })
    .filter(e => e.isDirectory() && /^S\d+$/.test(e.name) && existsSync(path.join(fbaDir, e.name, 'summary.json')))
    .map(e => JSON.parse(readFileSync(path.join(fbaDir, e.name, 'summary.json'), 'utf8')) as SummaryFile);
  const input = {
    summaries,
    teams: teams.teams,
    franchises: readDataJson<FranchisesFile>(dir, 'leagues/fba/franchises.json'),
    hallOfFame: readDataJson<HallOfFameFile>(dir, 'leagues/fba/hallOfFame.json'),
  };
  rmSync(path.join(CACHE, `${SHEETS.teamHistory}.xlsx`), { force: true });
  console.log('Downloading the team history sheet (about 75 MB)...');
  const tabs = await readTabs(await downloadWorkbook(SHEETS.teamHistory, CACHE), n => /^[A-Z]+$/.test(n));
  let mismatches = 0;
  for (const id of Object.keys(tabs)) {
    const sheet = parseTeamTabCounts(tabs[id]);
    if (!sheet) {
      console.warn(`warning: ${id} has no trophy header row`);
      continue;
    }
    const c = trophyCase(id, input);
    const app: Record<string, number> = {
      championships: c.championships.length, finals: c.finals.length, confTitles: c.confTitles.length, tournaments: c.tournaments.length,
      hallOfFamers: c.hallOfFamers.length,
      ...Object.fromEntries(TROPHY_AWARDS.map(a => [a, c.awards.filter(x => x.award === a).length])),
    };
    for (const key of Object.keys(sheet)) {
      if (sheet[key] !== app[key]) {
        console.log(`${id} ${key}: sheet ${sheet[key]}, app ${app[key]}`);
        mismatches++;
      }
    }
  }
  console.log(`${mismatches} mismatches across ${Object.keys(tabs).length} team tabs.`);
}

/** Reads the D2 history sheet's "D2 World Cups" tab into fbawc season summaries, hosts.json and the flags on teams.json. */
async function importWcHistory(): Promise<void> {
  const dir = requireDataDir('--wc-history');
  const players = readDataJson<PlayersFile>(dir, 'players.json');
  const teams = readDataJson<TeamsFile>(dir, 'leagues/fbawc/teams.json');
  if (!players || !teams) {
    console.error('--wc-history needs players.json and leagues/fbawc/teams.json in the data folder.');
    process.exit(1);
  }
  rmSync(path.join(CACHE, `${SHEETS.d2}.xlsx`), { force: true });
  console.log('Downloading the D2 history sheet...');
  const tabs = await readTabs(await downloadWorkbook(SHEETS.d2, CACHE), [WC_SHEET_TAB]);
  const existing = new Map<number, SummaryFile>();
  for (let n = 1; n <= 200; n++) {
    const s = readDataJson<SummaryFile>(dir, `leagues/fbawc/S${n}/summary.json`);
    if (s) existing.set(n, s);
  }
  const report = new Report();
  const out = buildWcHistory(tabs[WC_SHEET_TAB] ?? [], { players, teams, existing }, report);
  printReport(report);
  if (report.count('error') > 0) {
    console.error(`Found ${report.count('error')} error(s); nothing was written.`);
    process.exit(1);
  }
  const docs: [string, unknown][] = [
    ...out.summaries.map((s): [string, unknown] => [`leagues/fbawc/S${s.season}/summary.json`, s]),
    ['leagues/fbawc/hosts.json', out.hosts],
    ['leagues/fbawc/teams.json', out.teams],
  ];
  const bad = docs.flatMap(([rel, doc]) => {
    const r = schemaForPath(rel)?.safeParse(doc);
    return r?.success ? [] : [`${rel}: ${r ? r.error.issues.slice(0, 5).map(i => `${i.path.join('.')}: ${i.message}`).join('; ') : 'no schema'}`];
  });
  if (bad.length) {
    console.error(`Some built docs fail their schema; nothing was written.\n${bad.join('\n')}`);
    process.exit(1);
  }
  for (const [rel, doc] of docs) writeDoc(dir, rel, doc);
  console.log(`Wrote ${out.summaries.length} summaries, ${out.hosts.hosts.length} hosts and flags for ${out.teams.teams.filter(t => t.flag).length} teams.`);
}

/** Reads the FBAJC history workbook (champions, NIT, awards, All-Americans, conference and preseason tabs) into the college league's season summaries S1-S78. Writes nothing else. */
async function importJcHistory(): Promise<void> {
  const dir = requireDataDir('--jc-history');
  const players = readDataJson<PlayersFile>(dir, 'players.json');
  const teams = readDataJson<TeamsFile>(dir, 'leagues/fbajc/teams.json');
  if (!players || !teams) {
    console.error('--jc-history needs players.json and leagues/fbajc/teams.json in the data folder.');
    process.exit(1);
  }
  rmSync(path.join(CACHE, `${SHEETS.collegeHistory}.xlsx`), { force: true });
  console.log('Downloading the FBAJC history sheet...');
  const wanted = new Set(Object.values(JC_HISTORY_TABS).flatMap(n => [n, n.slice(0, 31)]));
  const tabs = await readTabs(await downloadWorkbook(SHEETS.collegeHistory, CACHE), name => wanted.has(name));
  const existing = new Map<number, SummaryFile>();
  for (let n = 1; n <= JC_LAST_SEASON; n++) {
    const s = readDataJson<SummaryFile>(dir, `leagues/fbajc/S${n}/summary.json`);
    if (s) existing.set(n, s);
  }
  const report = new Report();
  const { docs, problems } = planJcHistory({ players, teams, existing, tabs }, report);
  printReport(report);
  for (const e of report.entries.filter(x => x.level === 'info' && x.topic === 'jc-history')) console.log(e.message);
  if (report.count('error') > 0 || problems.length) {
    console.error(`${report.count('error') + problems.length} error(s); nothing was written.${problems.length ? `\n${problems.join('\n')}` : ''}`);
    process.exit(1);
  }
  for (const [rel, doc] of docs) writeDoc(dir, rel, doc);
  console.log(`Wrote ${docs.length} season summaries to ${dir} (${report.count('warn')} warnings).`);
}

/** Reads the "FBA JC School History" sheet (18 conference tabs) into leagues/fbajc/schoolHistory.json: March Madness rounds and conference titles per school, S1-S78. Writes nothing else. */
async function importJcSchools(): Promise<void> {
  const dir = requireDataDir('--jc-schools');
  const teams = readDataJson<TeamsFile>(dir, 'leagues/fbajc/teams.json');
  if (!teams) {
    console.error('--jc-schools needs leagues/fbajc/teams.json in the data folder.');
    process.exit(1);
  }
  rmSync(path.join(CACHE, `${SHEETS.jcSchools}.xlsx`), { force: true });
  rmSync(path.join(CACHE, `${SHEETS.collegeHistory}.xlsx`), { force: true });
  console.log('Downloading the FBAJC school history sheet and the FBAJC history sheet (for the champions cross-check)...');
  const tabs = await readTabs(await downloadWorkbook(SHEETS.jcSchools, CACHE), () => true);
  const champs = await readTabs(await downloadWorkbook(SHEETS.collegeHistory, CACHE), [JC_HISTORY_TABS.champions]);
  const report = new Report();
  const nationalChampions = parseNationalChampions(champs[JC_HISTORY_TABS.champions] ?? [], report);
  const { docs, problems } = planJcSchools({ teams, tabs, nationalChampions, brackets: JSON.parse(readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'history', 'jcBrackets.json'), 'utf8')) }, report);
  printReport(report);
  if (report.count('error') > 0 || problems.length) {
    console.error(`${report.count('error') + problems.length} error(s); nothing was written.${problems.length ? `\n${problems.join('\n')}` : ''}`);
    process.exit(1);
  }
  for (const [rel, doc] of docs) writeDoc(dir, rel, doc);
  console.log(`Wrote ${docs[0]?.[0]} (${report.count('warn')} warnings) to ${dir}.`);
}

/** Reads the "FBA JC Recruiting" and "FBA JC Transfer Portal" tabs into leagues/fbajc/recruitingHistory.json: the S52-S78 classes and portals. Writes nothing else. */
async function importJcRecruitingHistory(): Promise<void> {
  const dir = requireDataDir('--jc-recruiting');
  const players = readDataJson<PlayersFile>(dir, 'players.json');
  const teams = readDataJson<TeamsFile>(dir, 'leagues/fbajc/teams.json');
  if (!players || !teams) {
    console.error('--jc-recruiting needs players.json and leagues/fbajc/teams.json in the data folder.');
    process.exit(1);
  }
  rmSync(path.join(CACHE, `${SHEETS.collegeHistory}.xlsx`), { force: true });
  console.log('Downloading the FBAJC history sheet...');
  const tabs = await readTabs(await downloadWorkbook(SHEETS.collegeHistory, CACHE), Object.values(JC_RECRUITING_TABS));
  const report = new Report();
  const planned = planJcRecruitingHistory({ players, teams, tabs }, report);
  const { problems } = planned;
  const existing = readDataJson<JcRecruitingHistoryFile>(dir, 'leagues/fbajc/recruitingHistory.json');
  const docs = planned.docs.map(([rel, doc]): [string, unknown] => [rel, keepSavedClasses(doc as JcRecruitingHistoryFile, existing)]);
  printReport(report);
  for (const e of report.entries.filter(x => x.level === 'info' && x.topic === 'jc-recruiting')) console.log(e.message);
  if (report.count('error') > 0 || problems.length) {
    console.error(`${report.count('error') + problems.length} error(s); nothing was written.${problems.length ? `\n${problems.join('\n')}` : ''}`);
    process.exit(1);
  }
  for (const [rel, doc] of docs) writeDoc(dir, rel, doc);
  console.log(`Wrote ${docs[0]?.[0]} (${report.count('warn')} warnings) to ${dir}.`);
}

/** Points every college team in leagues/fbajc/teams.json at its file in FBA Logos/FBAJC_Final and gives it its logo's colours. Writes only that doc. */
function importJcLogos(): void {
  const dir = requireDataDir('--jc-logos');
  const teams = readDataJson<TeamsFile>(dir, 'leagues/fbajc/teams.json');
  if (!teams) {
    console.error('--jc-logos needs leagues/fbajc/teams.json in the data folder.');
    process.exit(1);
  }
  const report = new Report();
  const colors = JSON.parse(readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'jcLogoColors.json'), 'utf8')) as JcLogoColors;
  const wired = wireJcLogos(teams, readdirSync(path.join(REPO, 'FBA Logos', JC_LOGO_FOLDER)), report, colors);
  printReport(report);
  if (JSON.stringify(wired) === JSON.stringify(teams)) { console.log('leagues/fbajc/teams.json is already wired.'); return; }
  writeDoc(dir, 'leagues/fbajc/teams.json', wired);
}

/** Points each D2 club with a file in FBA Logos/FBAD2 at it and gives it the logo's colours. Writes only leagues/fbad2/teams.json. */
function importD2Logos(): void {
  const dir = requireDataDir('--d2-logos');
  const teams = readDataJson<TeamsFile>(dir, 'leagues/fbad2/teams.json');
  if (!teams) {
    console.error('--d2-logos needs leagues/fbad2/teams.json in the data folder.');
    process.exit(1);
  }
  const report = new Report();
  const colors = JSON.parse(readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'd2LogoColors.json'), 'utf8')) as D2LogoColors;
  const wired = wireD2Logos(teams, readdirSync(path.join(REPO, 'FBA Logos', D2_LOGO_FOLDER)), report, colors);
  printReport(report);
  if (JSON.stringify(wired) === JSON.stringify(teams)) { console.log('leagues/fbad2/teams.json is already wired.'); return; }
  writeDoc(dir, 'leagues/fbad2/teams.json', wired);
}

/** Puts the transcribed past brackets (importers/history/<kind>Brackets.json) onto the league's season summaries in the --data folder. */
function importBrackets(flag: string, league: 'fbawc' | 'fbad2' | 'fbajc', file: string): void {
  const dir = requireDataDir(flag);
  const entries = JSON.parse(readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'history', file), 'utf8')) as BracketEntry[];
  const { report, problems } = runBracketImport(league, entries, dir);
  if (problems.length) {
    console.error(`Some built docs fail their schema; nothing was written.\n${problems.join('\n')}`);
    process.exit(1);
  }
  console.log(`Brackets: ${report.set} set, ${report.unchanged} unchanged, ${report.missingSummary.length} without a summary${report.missingSummary.length ? ` (${report.missingSummary.join(', ')})` : ''}, ${report.replaced.length} replaced${report.replaced.length ? ` (${report.replaced.join(', ')})` : ''}.`);
}

/** Adds the odd season's qualifying step to calendar.json in the --data folder; writes only when it changed. */
export async function importWcQualifyingStep(): Promise<void> {
  const dir = requireDataDir('--wc-qualifying-step');
  const cal = readDataJson<CalendarFile>(dir, 'calendar.json');
  if (!cal) {
    console.error('--wc-qualifying-step needs calendar.json in the data folder.');
    process.exit(1);
  }
  const next = withQualifyingStep(cal);
  if (next === cal) {
    console.log('Already has the qualifying step');
    return;
  }
  writeDoc(dir, 'calendar.json', next);
  console.log(`Added s${cal.season}-qualifying`);
}

/** Adds the expansion's add-teams step to calendar.json in the --data folder; writes only when it changed. */
export async function importExpansionStep(): Promise<void> {
  const dir = requireDataDir('--expansion-step');
  const cal = readDataJson<CalendarFile>(dir, 'calendar.json');
  if (!cal) {
    console.error('--expansion-step needs calendar.json in the data folder.');
    process.exit(1);
  }
  const next = withExpansionStep(cal);
  if (next === cal) {
    console.log('Already has the expansion step');
    return;
  }
  writeDoc(dir, 'calendar.json', next);
  console.log(`Added s${EXPANSION_SEASON}-add-expansion-teams`);
}

/** `--rookie-step`: adds the "Rate S{n} Rookies" step right after the FBA draft to calendar.json in the --data folder; writes only when it changed. */
export async function importRookieStep(): Promise<void> {
  const dir = requireDataDir('--rookie-step');
  const cal = readDataJson<CalendarFile>(dir, 'calendar.json');
  if (!cal) {
    console.error('--rookie-step needs calendar.json in the data folder.');
    process.exit(1);
  }
  const next = withRookieStep(cal);
  if (next === cal) {
    console.log('Already has the rookie ratings step (or the draft is already done)');
    return;
  }
  writeDoc(dir, 'calendar.json', next);
  console.log(`Added ${rookieStepId(cal.season)}`);
}

/** `--season-start <season> <ISO datetime>`: writes calendar.startedAt on the calendar in the --data folder (for a season begun before the field existed). */
export function importSeasonStart(): void {
  const dir = requireDataDir('--season-start');
  const i = process.argv.indexOf('--season-start');
  const seasonArg = process.argv[i + 1];
  const iso = process.argv[i + 2];
  if (!seasonArg || !iso || seasonArg.startsWith('--') || iso.startsWith('--')) {
    console.error('--season-start needs a season and an ISO datetime: --season-start 79 2026-10-01T18:30:00Z --data <dir>');
    process.exit(1);
  }
  const cal = readDataJson<CalendarFile>(dir, 'calendar.json');
  if (!cal) {
    console.error('--season-start needs calendar.json in the data folder.');
    process.exit(1);
  }
  const r = withSeasonStart(cal, /^\d+$/.test(seasonArg) ? Number(seasonArg) : NaN, iso);
  if (!r.ok) {
    console.error(r.error);
    process.exit(1);
  }
  writeDoc(dir, 'calendar.json', r.calendar);
  console.log(`S${cal.season} started at ${iso}`);
}

/** `--expansion-teams`: points the expansion teams in leagues/fba/teams.json at their current logo folder and colours. Run after `--logos`. */
export async function importExpansionTeams(): Promise<void> {
  const dir = requireDataDir('--expansion-teams');
  const teams = readDataJson<TeamsFile>(dir, 'leagues/fba/teams.json');
  if (!teams) {
    console.error('--expansion-teams needs leagues/fba/teams.json in the data folder.');
    process.exit(1);
  }
  const r = refreshExpansionTeams(teams);
  if (r.changed.length === 0) {
    console.log('The expansion teams already have their current logo and colours');
    return;
  }
  writeDoc(dir, 'leagues/fba/teams.json', r.teams);
  console.log(`Updated ${r.changed.join(', ')}`);
}

/** `--divisions`: writes the S80 division layout (and Atlanta's / St. Louis's conference change) into leagues/fba/teams.json. */
export async function importDivisions(): Promise<void> {
  const dir = requireDataDir('--divisions');
  const teams = readDataJson<TeamsFile>(dir, 'leagues/fba/teams.json');
  if (!teams) {
    console.error('--divisions needs leagues/fba/teams.json in the data folder.');
    process.exit(1);
  }
  const next = applyDivisions(teams);
  if (JSON.stringify(next) === JSON.stringify(teams)) {
    console.log('The teams already have their divisions');
    return;
  }
  writeDoc(dir, 'leagues/fba/teams.json', next);
  console.log('Wrote the S80 divisions to leagues/fba/teams.json');
}

/**
 * `--fix-class-years`: sets each returning college player's class in the current season's rosters to one above last season's (a Fr in the
 * previous season is a So now). `--dry-run` lists the changes without writing. Writes only leagues/fbajc/S{n}/rosters.json.
 */
export async function fixClassYears(): Promise<void> {
  const dir = requireDataDir('--fix-class-years');
  const meta = readDataJson<MetaFile>(dir, 'meta.json');
  const n = meta?.rosterSeason.fbajc;
  const prev = n === undefined ? null : readDataJson<RostersFile>(dir, `leagues/fbajc/S${n - 1}/rosters.json`);
  const cur = n === undefined ? null : readDataJson<RostersFile>(dir, `leagues/fbajc/S${n}/rosters.json`);
  if (n === undefined || !prev || !cur) {
    console.error('--fix-class-years needs meta.json and the last two seasons of leagues/fbajc rosters in the data folder.');
    process.exit(1);
  }
  const players = readDataJson<PlayersFile>(dir, 'players.json');
  const r = repairClassYears(prev, cur);
  for (const c of r.changed) console.log(`${players?.players[c.playerId]?.name ?? c.playerId} (${c.teamId}): ${c.from ?? '—'} -> ${c.to}`);
  if (r.changed.length === 0) {
    console.log(`Every S${n} class year is already one above S${n - 1}`);
    return;
  }
  if (process.argv.includes('--dry-run')) {
    console.log(`${r.changed.length} change(s) found; nothing was written (--dry-run)`);
    return;
  }
  writeDoc(dir, `leagues/fbajc/S${n}/rosters.json`, r.rosters);
  console.log(`Fixed ${r.changed.length} class year(s) in S${n}`);
}

/** Every .json file under `dir` (relative paths with /), skipping the app's backups. */
function jsonFiles(dir: string, rel = ''): string[] {
  return readdirSync(path.join(dir, rel), { withFileTypes: true }).flatMap(e => {
    if (e.name === '.backups' || e.name === 'node_modules') return [];
    const r = rel ? `${rel}/${e.name}` : e.name;
    return e.isDirectory() ? jsonFiles(dir, r) : e.name.endsWith('.json') ? [r] : [];
  });
}

/**
 * `--fix-draft-matches`: gives the draft picks the sheet misspelled their player ids, and merges the two players who exist under two ids
 * (DRAFT_MATCHES and PLAYER_MERGES in draftMatches.ts), rewriting the id in every doc that holds it. `--dry-run` lists the changes without writing.
 */
export async function fixDraftMatches(): Promise<void> {
  const dir = requireDataDir('--fix-draft-matches');
  const players = readDataJson<PlayersFile>(dir, 'players.json');
  const draft = readDataJson<DraftHistoryFile>(dir, 'leagues/fba/draftHistory.json');
  if (!players || !draft) {
    console.error('--fix-draft-matches needs players.json and leagues/fba/draftHistory.json in the data folder.');
    process.exit(1);
  }
  const docs = new Map<string, unknown>();
  const matched = matchDraftPicks(draft, DRAFT_MATCHES);
  for (const c of matched.changed) console.log(c);
  if (matched.changed.length) docs.set('leagues/fba/draftHistory.json', matched.draft);
  let merged = players;
  const files = jsonFiles(dir).filter(f => f !== 'players.json');
  for (const m of PLAYER_MERGES) {
    const next = mergePlayerRecords(merged, m.keep, m.drop, m.name);
    if (next !== merged) console.log(`Merge ${m.drop} into ${m.keep} as ${m.name}`);
    merged = next;
    for (const rel of files) {
      if (!docs.has(rel) && !readFileSync(path.join(dir, rel), 'utf8').includes(`"${m.drop}"`)) continue;
      const r = replacePlayerId(docs.get(rel) ?? readDataJson<unknown>(dir, rel), m.drop, m.keep);
      if (r.changed === 0) continue;
      docs.set(rel, r.doc);
      console.log(`  ${rel}: ${r.changed} place(s)`);
    }
  }
  const total = docs.size + (merged !== players ? 1 : 0);
  if (total === 0) {
    console.log('Every draft pick is matched and no duplicate players remain');
    return;
  }
  if (process.argv.includes('--dry-run')) {
    console.log(`${total} file(s) would change; nothing was written (--dry-run)`);
    return;
  }
  if (merged !== players) writeDoc(dir, 'players.json', merged);
  for (const [rel, doc] of docs) writeDoc(dir, rel, doc);
  console.log(`Wrote ${total} file(s)`);
}

const MODE_FLAGS = ['--logos', '--franchises', '--refresh-rosters', '--hall-of-fame', '--fix-names', '--recruiting-class', '--history', '--drafts', '--transactions', '--events', '--d2-history', '--wc-history', '--jc-history', '--jc-schools', '--jc-recruiting', '--jc-brackets', '--jc-logos', '--d2-logos', '--wc-brackets', '--d2-brackets', '--d2-leagues', '--wc-qualifying-step', '--expansion-step', '--expansion-teams', '--rookie-step', '--divisions', '--fix-class-years', '--fix-draft-matches', '--season-start', '--check-trophies'];

async function main(): Promise<void> {
  const modes = MODE_FLAGS.filter(f => process.argv.includes(f));
  if (modes.length > 1) {
    console.error(`Give one mode flag at a time (got ${modes.join(', ')}).`);
    process.exit(1);
  }
  if (process.argv.includes('--logos')) return refreshLogos();
  if (process.argv.includes('--jc-logos')) return importJcLogos();
  if (process.argv.includes('--d2-logos')) return importD2Logos();
  if (process.argv.includes('--franchises')) return importFranchises();
  if (process.argv.includes('--refresh-rosters')) return refreshRosters();
  if (process.argv.includes('--hall-of-fame')) return importHallOfFame();
  if (process.argv.includes('--fix-names')) return fixNames();
  if (process.argv.includes('--recruiting-class')) return importRecruitingClass();
  if (process.argv.includes('--history')) return importHistory();
  if (process.argv.includes('--drafts')) return importDraftHistory();
  if (process.argv.includes('--transactions')) return importPastTransactions();
  if (process.argv.includes('--events')) return importEvents();
  if (process.argv.includes('--d2-history')) return importD2History();
  if (process.argv.includes('--wc-history')) return importWcHistory();
  if (process.argv.includes('--jc-history')) return importJcHistory();
  if (process.argv.includes('--jc-schools')) return importJcSchools();
  if (process.argv.includes('--jc-recruiting')) return importJcRecruitingHistory();
  if (process.argv.includes('--jc-brackets')) return importBrackets('--jc-brackets', 'fbajc', 'jcBrackets.json');
  if (process.argv.includes('--wc-brackets')) return importBrackets('--wc-brackets', 'fbawc', 'wcBrackets.json');
  if (process.argv.includes('--d2-brackets')) return importBrackets('--d2-brackets', 'fbad2', 'd2Brackets.json');
  if (process.argv.includes('--d2-leagues')) return importD2Leagues();
  if (process.argv.includes('--wc-qualifying-step')) return importWcQualifyingStep();
  if (process.argv.includes('--expansion-step')) return importExpansionStep();
  if (process.argv.includes('--expansion-teams')) return importExpansionTeams();
  if (process.argv.includes('--rookie-step')) return importRookieStep();
  if (process.argv.includes('--divisions')) return importDivisions();
  if (process.argv.includes('--fix-class-years')) return fixClassYears();
  if (process.argv.includes('--fix-draft-matches')) return fixDraftMatches();
  if (process.argv.includes('--season-start')) return importSeasonStart();
  if (process.argv.includes('--check-trophies')) return checkTrophies();
  if (existsSync(path.join(DATA, 'meta.json')) && !process.argv.includes('--force')) {
    console.error('web/data already holds an import. Re-run with "npm run import -- --force" to overwrite all league data.');
    process.exit(1);
  }
  const report = new Report();

  console.log('Downloading Google Sheets (cached in web/importers/.cache)...');
  const rosterTabs = await readTabs(await downloadWorkbook(SHEETS.rosters, CACHE), ['FBA Rosters', 'FBA D2 Rosters']);
  const mainTabs = await readTabs(await downloadWorkbook(SHEETS.main, CACHE), ['FBA Calender']);

  console.log('Parsing sources...');
  const files = assemble({
    fbaTxt: parseRosterTxt(read('FBA/FBARosters.txt'), 'fba'),
    d2Txt: parseRosterTxt(read('FBAD2/FBAD2Rosters'), 'fbad2'),
    jcTxt: parseRosterTxt(read('FBAJC/FBAJCRosters'), 'fbajc'),
    wcTxt: parseRosterTxt(read('FBAWC/FBAWCRosters'), 'fbawc'),
    fbaSheet: parseFbaRosterTab(rosterTabs['FBA Rosters']),
    d2Sheet: parseD2RosterTab(rosterTabs['FBA D2 Rosters']),
    calendar: parseCalendarTab(mainTabs['FBA Calender']),
    fbaResults: parseFbaResults(read('FBA/Results.txt')),
    fbaFinals: parseFbaPlayoffs(read('FBA/Playoffs.txt')),
    d2Finals: parseD2Playoffs(read('FBAD2/Playoffs.txt')),
    jcBracket: parseBracketFile(read('FBAJC/MMBrackets.txt')),
    wcBracket: parseBracketFile(read('FBAWC/MMBrackets.txt')),
    logoManifest: buildLogoManifest(path.join(REPO, 'FBA Logos'), report),
  }, report);

  for (const [rel, doc] of Object.entries(files)) {
    const schema = schemaForPath(rel);
    if (!schema) {
      report.error('schema', `${rel}: no schema registered for this path`);
      continue;
    }
    const r = schema.safeParse(doc);
    if (!r.success) {
      report.error('schema', `${rel}: ${r.error.issues.slice(0, 3).map(i => `${i.path.join('.')} ${i.message}`).join('; ')}`);
    }
  }

  writeFileSync(REPORT, report.toMarkdown('Import report'));
  if (report.hasErrors) {
    console.error(`Import found ${report.count('error')} error(s); nothing was written to web/data. See web/importers/import-report.md`);
    process.exit(1);
  }

  for (const [rel, doc] of Object.entries(files)) {
    const file = path.join(DATA, ...rel.split('/'));
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(doc, null, 2) + '\n');
  }
  console.log(`Wrote ${Object.keys(files).length} documents to web/data (${report.count('warn')} warnings). Report: web/importers/import-report.md`);
}

main().catch(err => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
