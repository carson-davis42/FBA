import { jcConfTitleRows, jcSeasonLabel } from '../../engine/history/jc';
import { groupLabel } from '../../engine/shared/leagues';
import type { Team } from '../../engine/shared/types';
import { useHistory } from '../api';
import { TeamMark } from '../components/TeamMark';
import { bannerTheme, teamTheme, teamVars } from '../components/teamColors';
import { findTeam } from '../history/useTeams';
import './jc.css';

/** How far back the shelf goes, this season aside. */
export const SHOWN = 10;

interface Past { season: number; team: Team | undefined; name: string }

/** The champions of this conference's tournament before this season, newest first. */
export function pastConfChampions(rows: ReturnType<typeof jcConfTitleRows>, conf: string, season: number, teams: Team[]): Past[] {
  return rows
    .filter(r => r.season < season)
    .flatMap(r => {
      const c = r.confs.find(x => x.conf === conf);
      if (!c?.tournament) return [];
      const team = findTeam(teams, c.tournament, c.tournament);
      return [{ season: r.season, team, name: team?.name ?? c.tournament }];
    })
    .slice(0, SHOWN);
}

const vars = (team: Team | undefined, season: number) => (team ? teamVars(bannerTheme(teamTheme(team, 'fbajc', season))) : undefined);

function Trophy() {
  return (
    <svg className="jc-champ-trophy" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d="M7 4h10v5a5 5 0 0 1-10 0V4Z" fill="currentColor" />
      <path d="M7 5H4v2a4 4 0 0 0 4 4M17 5h3v2a4 4 0 0 1-4 4" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M10 14h4v3h3v2H7v-2h3v-3Z" fill="currentColor" />
    </svg>
  );
}

/**
 * The conference tournament's last ten champions, this season's final at the top. It stands where the bracket goes while the final
 * is being played — the bracket has nothing to fill in until the final buzzer — and gains this season's champion once it has one.
 */
export function ConfChampions({ conf, season, teams, champion = null, finalists = null }: {
  conf: string; season: number; teams: Team[];
  /** The team that has just won it, once the final is over. */
  champion?: string | null;
  /** The two teams playing the final, named until it is decided. */
  finalists?: [string, string] | null;
}) {
  const { seasons } = useHistory('fbajc');
  const past = pastConfChampions(seasons ? jcConfTitleRows(seasons) : [], conf, season, teams);
  const won = champion ? findTeam(teams, champion) : undefined;
  // Who owns the shelf: the team with the most of the seasons shown, this one included.
  const tally = new Map<string, number>();
  for (const name of [...past.map(p => p.name), ...(won ? [won.name] : [])]) tally.set(name, (tally.get(name) ?? 0) + 1);
  const [best] = [...tally].sort((a, b) => b[1] - a[1]);
  const of = past.length + (won ? 1 : 0);

  return (
    <section className="card jc-champs" aria-label={`${conf} tournament champions`}>
      <h3><Trophy />{groupLabel('fbajc', conf)} tournament champions</h3>
      <ol className="jc-champ-list">
        <li className={`jc-champ now${won ? ' won' : ''}`} style={vars(won, season)}>
          <span className="jc-champ-season">{jcSeasonLabel(season)}</span>
          {won ? (
            <>
              <span className="jc-champ-mark"><TeamMark team={won} season={season} size={22} decorative /></span>
              <span className="jc-champ-team">{won.name}</span>
              <span className="jc-champ-tag">Champion</span>
            </>
          ) : (
            <span className="jc-champ-pending">
              {finalists
                ? finalists.map((id, i) => {
                  const t = findTeam(teams, id);
                  return (
                    <span key={id} className="jc-champ-side">
                      {i > 0 && <i>vs</i>}
                      {t && <TeamMark team={t} season={season} size={18} decorative />}
                      {t?.name ?? id}
                    </span>
                  );
                })
                : 'To be decided'}
            </span>
          )}
        </li>
        {past.map(p => (
          <li key={p.season} className="jc-champ" style={vars(p.team, p.season)}>
            <span className="jc-champ-season">{jcSeasonLabel(p.season)}</span>
            <span className="jc-champ-mark">{p.team && <TeamMark team={p.team} season={p.season} size={22} decorative />}</span>
            <span className="jc-champ-team">{p.name}</span>
          </li>
        ))}
      </ol>
      {best && best[1] > 1 && <p className="jc-champ-note">{best[0]} has {best[1]} of the last {of}</p>}
      {past.length === 0 && <p className="jc-champ-note">No past tournament champions on record.</p>}
    </section>
  );
}
