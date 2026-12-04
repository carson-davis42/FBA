import { Link } from 'react-router-dom';
import type { FranchisesFile, PastBracket as PastBracketDoc, PastSeries, PastSide, Team } from '../../engine/shared/types';
import { ChampBadge, SideRow } from '../playoffs/Bracket';
import { TeamFull } from './useTeams';
import { RoundColumns, type RoundColumn } from '../components/RoundColumns';

const SCORE = /^(\d+)[–-](\d+)(?: (\d?OT))?$/;

function Side({ side, wins, won, teams, franchises, season, showRecords }: { side: PastSide | null; wins: number | string; won: boolean; teams: Team[]; franchises: FranchisesFile | null; season: number; showRecords: boolean }) {
  if (!side) return <SideRow seed={null} name="BYE" wins={null} won={false} />;
  return (
    <SideRow
      seed={side.seed}
      name={<>
        <TeamFull teams={teams} franchises={franchises} name={side.name} season={season} variant="abbr" size={20} />
        {showRecords && side.record && <span className="rec">{side.record}</span>}
      </>}
      wins={wins}
      won={won}
    />
  );
}

interface BracketProps { bracket: PastBracketDoc; teams: Team[]; season: number; franchises: FranchisesFile | null; showRecords: boolean; gameLink?: (seriesId: string) => string }

/** One game or series box: points or wins beside each side, an OT tag, the champion badge on the final. */
function SeriesBox({ s, finals, gameLink, ...rest }: { s: PastSeries; finals: boolean } & Omit<BracketProps, 'bracket'>) {
  const none = s.unscored ? '' : null;
  const m = s.score ? SCORE.exec(s.score) : null;
  const pts = m ? [m[1], m[2]] : null;
  const winHome = s.winner === 'home';
  const box = (
    <div className={`series-box${s.score || s.unscored ? ' past' : ''}${finals ? ' finals' : ''}${s.winner ? ' decided' : ''}`}>
      {finals && s.winner && <ChampBadge />}
      <Side side={s.home} wins={none ?? (pts ? pts[winHome ? 0 : 1] : s.homeWins)} won={s.winner === 'home'} {...rest} />
      <Side side={s.away} wins={none ?? (pts ? pts[winHome ? 1 : 0] : s.awayWins)} won={s.winner === 'away'} {...rest} />
      {m?.[3] && <span className="series-ot">{m[3]}</span>}
    </div>
  );
  // A bye (one side empty) has no game to open.
  return gameLink && s.home && s.away ? <Link className="series-link" to={gameLink(s.id)} aria-label={`${s.home.name} vs ${s.away.name}: open the box score`}>{box}</Link> : box;
}

/** What a round is called by the number of teams still in it: Round of 64, Round of 32, Sweet 16, Elite 8, Final Four, Championship. */
export function roundLabel(rounds: number, round: number): string {
  const teams = 2 ** (rounds - round + 1);
  return teams === 2 ? 'Championship' : teams === 4 ? 'Final Four' : teams === 8 ? 'Elite 8' : teams === 16 ? 'Sweet 16' : `Round of ${teams}`;
}

/** The big brackets (5 or more rounds): one-sided, left to right, a column per round (see RoundColumns for the round focus). */
function ColumnsBracket({ bracket, ...rest }: BracketProps) {
  const R = bracket.rounds;
  const byId = new Map(bracket.series.map(s => [s.id, s]));
  const rounds: RoundColumn[] = Array.from({ length: R }, (_, i) => i + 1).map(r => ({
    key: r,
    label: roundLabel(R, r),
    slots: Array.from({ length: 2 ** (R - r) }, (_, k) => {
      const s = byId.get(`R${r}-${k + 1}`);
      return s && (s.home || s.away) ? <SeriesBox s={s} finals={r === R} {...rest} /> : null;
    }),
  }));
  return <RoundColumns rounds={rounds} className="linked" />;
}

/** The small brackets (up to 16 teams) in the app bracket's style: left half, the final, mirrored right half. */
function TreeBracket({ bracket, ...rest }: BracketProps) {
  const R = bracket.rounds;
  const byId = new Map(bracket.series.map(s => [s.id, s]));
  const pick = (r: number, half: 'left' | 'right'): PastSeries[] => {
    const n = 2 ** (R - r);
    const out: PastSeries[] = [];
    for (let k = half === 'left' ? 1 : n / 2 + 1; k <= (half === 'left' ? n / 2 : n); k++) {
      const s = byId.get(`R${r}-${k}`);
      if (s) out.push(s);
    }
    return out;
  };
  const left = Array.from({ length: R - 1 }, (_, i) => pick(i + 1, 'left'));
  const right = Array.from({ length: R - 1 }, (_, i) => pick(R - 1 - i, 'right'));
  const centre = [byId.get(`R${R}-1`)].filter((s): s is PastSeries => !!s);
  const columns = [
    ...left.map(col => ({ col, dir: 'l' })),
    { col: centre, dir: 'mid' },
    ...right.map(col => ({ col, dir: 'r' })),
  ];
  return (
    <div className="bracket">
      {columns.map(({ col, dir }, k) => (
        <div key={k} className={`bracket-col ${dir}`}>
          {col.map(s => (!s.home && !s.away
            ? <div key={s.id} className="series-box empty" aria-hidden="true" />
            : <SeriesBox key={s.id} s={s} finals={dir === 'mid'} {...rest} />))}
        </div>
      ))}
    </div>
  );
}

/**
 * A transcribed historical bracket. Pages of 32 or more slots (the college pages) are a one-sided bracket with a column per round;
 * smaller ones keep the two-sided tree. A scored game shows its points (with an OT tag), `showRecords` prints each
 * team's record after its name, `layout` forces one of the two views, and `gameLink` makes each played game or series a link to its box score.
 */
export function PastBracket({ bracket, teams, season, franchises = null, showRecords = false, layout = 'auto', gameLink }: {
  bracket: PastBracketDoc; teams: Team[]; season: number; franchises?: FranchisesFile | null; showRecords?: boolean; layout?: 'auto' | 'tree' | 'rounds'; gameLink?: (seriesId: string) => string;
}) {
  const props = { bracket, teams, season, franchises, showRecords, gameLink };
  const rounds = layout === 'rounds' || (layout === 'auto' && bracket.rounds >= 5);
  return rounds ? <ColumnsBracket {...props} /> : <TreeBracket {...props} />;
}
