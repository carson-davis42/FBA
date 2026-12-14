import type { CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { inkFor } from '../../engine/shared/ink';
import { lightAccent, teamVars, type TeamTheme } from '../components/teamColors';
import './history.css';

/** A team's colours as a banner background: the primary, or the secondary for a team whose primary is near white. */
function bannerStyle(theme: TeamTheme): CSSProperties {
  const main = lightAccent(theme);
  return teamVars(main === theme.primary ? theme : { primary: main, secondary: theme.primary, ink: inkFor(main) });
}

/** One title, in the champion's colours: who won it, the score, who they beat and the MVP. Team names are passed in already linked. */
export function ChampionBanner({ season, to, theme, label = 'Champions', champion, scoreLabel = 'Series', score, runnerUp, mvpLabel, mvp }: {
  /** "S79", or a longer label such as "S1 · FFL S46" whose tail is set smaller. */
  season: string;
  to: string;
  theme?: TeamTheme;
  label?: string;
  champion: ReactNode;
  scoreLabel?: string;
  /** Already formatted ("4–3"), or null when none is recorded. */
  score: string | null;
  runnerUp: ReactNode | null;
  mvpLabel: string;
  mvp: ReactNode | null;
}) {
  const [main, ...tail] = season.split(' · ');
  const [wins, losses] = (score ?? '').split('–');
  return (
    <li className="champ-row" style={theme ? bannerStyle(theme) : undefined}>
      <Link className="champ-season" to={to}>{main}{tail.length > 0 && <small> · {tail.join(' · ')}</small>}</Link>
      <div className="champ-winner">
        <span className="champ-label">{label}</span>
        <span className="champ-team">{champion}</span>
      </div>
      <div className="champ-series">
        <span className="champ-label">{scoreLabel}</span>
        <span className="champ-score">{losses === undefined ? score || '—' : <><b>{wins}</b>–<span>{losses}</span></>}</span>
      </div>
      <div className="champ-opponent">
        <span className="champ-label">Defeated</span>
        <span className="champ-team">{runnerUp ?? '—'}</span>
      </div>
      {mvp && (
        <div className="champ-mvp">
          <span className="champ-label">{mvpLabel}</span>
          <span className="champ-mvp-name">{mvp}</span>
        </div>
      )}
    </li>
  );
}

/** The buttons that pick which championship a history page shows. */
export function TitleTabs({ tabs, value, onPick }: { tabs: { key: string; label: string }[]; value: string; onPick: (key: string) => void }) {
  return (
    <div className="chips" role="group" aria-label="Championship">
      {tabs.map(t => <button key={t.key} type="button" className="chip" aria-pressed={value === t.key} onClick={() => onPick(t.key)}>{t.label}</button>)}
    </div>
  );
}
