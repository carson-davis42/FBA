import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { bannerTheme, teamVars, type TeamTheme } from '../components/teamColors';
import './history.css';

export type HonorTone = 'gold' | 'silver' | 'bronze' | 'accent' | 'plain';
export type HonorIcon = 'trophy' | 'medal' | 'banner' | 'star' | 'ball' | 'flag' | 'crown' | 'people' | 'board' | 'net';

const GLYPH: Record<HonorIcon, ReactNode> = {
  trophy: <><path d="M6.5 3h11v5.5a5.5 5.5 0 0 1-11 0z" /><path d="M6.5 4.5h-3a3.5 3.5 0 0 0 3.5 4M17.5 4.5h3a3.5 3.5 0 0 1-3.5 4" /><path d="M12 14v3.5M8 21h8M9.5 17.5h5V21" /></>,
  medal: <><circle cx="12" cy="15" r="5.5" /><path d="M12 12.6l1 2.1 2.3.3-1.7 1.6.4 2.3-2-1.1-2 1.1.4-2.3-1.7-1.6 2.3-.3z" /><path d="M7.5 3l2.2 5.4M16.5 3l-2.2 5.4" /></>,
  banner: <><path d="M5.5 3h13v16l-6.5-4-6.5 4z" /></>,
  star: <><path d="M12 3.3l2.6 5.5 6 .9-4.3 4.2 1 6-5.3-2.8-5.3 2.8 1-6L3.4 9.7l6-.9z" /></>,
  ball: <><circle cx="12" cy="12" r="8.6" /><path d="M12 3.4v17.2M3.4 12h17.2" /><path d="M5.6 6.1c3.7 2.8 9.1 2.8 12.8 0M5.6 17.9c3.7-2.8 9.1-2.8 12.8 0" /></>,
  flag: <><path d="M5.5 21V3.5M5.5 4.5h12.5l-2.4 4.2 2.4 4.2H5.5" /></>,
  crown: <><path d="M4 19h16" /><path d="M4 19 2.8 7l5.3 4L12 4.5 15.9 11l5.3-4L20 19" /></>,
  people: <><circle cx="9.2" cy="8" r="3.3" /><path d="M3.6 19.2a5.6 5.6 0 0 1 11.2 0" /><path d="M16.2 5.2a3.3 3.3 0 0 1 0 5.6M17.4 13.9a5.6 5.6 0 0 1 3 5.3" /></>,
  board: <><rect x="3.5" y="4.5" width="17" height="16" rx="2" /><path d="M3.5 9.5h17M8 3v3M16 3v3M7.5 13h4M7.5 16.8h8" /></>,
  net: <><path d="M4 4.5h16v4H4z" /><path d="M6.5 8.5l1.5 7h8l1.5-7M8 12h8" /></>,
};

/** A small round glyph for an honour's card. */
export function HonorGlyph({ icon }: { icon: HonorIcon }) {
  return (
    <span className="honor-icon" aria-hidden="true">
      <svg viewBox="0 0 24 24">{GLYPH[icon]}</svg>
    </span>
  );
}

/** The honour cards of a page, side by side as the width allows. */
export function HonorGrid({ children }: { children: ReactNode }) {
  return <div className="honor-grid">{children}</div>;
}

/**
 * One kind of honour: its glyph and name, how many there are, and the seasons or people underneath. `empty` is shown in place of the
 * body when the count is 0, so a page keeps the same shape for a team with nothing in that row.
 */
export function HonorCard({ title, icon, tone = 'plain', count, empty, wide, span2, children }: {
  title: string; icon: HonorIcon; tone?: HonorTone; count?: number; empty?: ReactNode; wide?: boolean; span2?: boolean; children?: ReactNode;
}) {
  const bare = count === 0;
  return (
    <section className={`honor-card ${tone}${wide ? ' wide' : ''}${span2 && !wide ? ' span2' : ''}${bare ? ' bare' : ''}`}>
      <div className="honor-head">
        <HonorGlyph icon={icon} />
        <h2>{title}</h2>
        {count !== undefined && <span className="honor-count">{count}</span>}
      </div>
      {bare ? <p className="honor-empty">{empty ?? 'None yet'}</p> : children}
    </section>
  );
}

/** Seasons as a row of chips in the card's tone, each linking to its season page. */
export function SeasonChips({ list, href, label }: { list: { season: number; text: string; title?: string }[]; href: (season: number) => string; label?: string }) {
  return (
    <ul className="chips" aria-label={label}>
      {list.map((s, i) => (
        <li key={`${s.season}-${i}`}><Link className="chip tone" to={href(s.season)} title={s.title}>{s.text}</Link></li>
      ))}
    </ul>
  );
}

/** Rows of label and value inside an honour card: an award and its winners, a season and who it went to. */
export function HonorRows({ children, label }: { children: ReactNode; label?: string }) {
  return <ul className="honor-rows" aria-label={label}>{children}</ul>;
}

export function HonorRow({ k, children }: { k: ReactNode; children: ReactNode }) {
  return <li><span className="k">{k}</span><span className="v">{children}</span></li>;
}

/** A title won: the season on a hanging banner, with what it was and whom it was won against underneath. */
export function TitleBanner({ season, to, label, note }: { season: string; to: string; label: string; note?: ReactNode }) {
  return (
    <li>
      <Link className="banner" to={to}>
        <span className="banner-rod" aria-hidden="true" />
        <span className="banner-season">{season}</span>
        <span className="banner-label">{label}</span>
        {note && <span className="banner-note">{note}</span>}
      </Link>
    </li>
  );
}

/**
 * The rafters: a team's titles as banners in its own colours. With none hung yet it says so, so the shelf still marks where they would go.
 */
export function TrophyShelf({ title, theme, mark, empty, children, count }: {
  title: string; theme?: TeamTheme; mark?: ReactNode; empty: string; children: ReactNode; count: number;
}) {
  return (
    <div className="trophy-shelf" style={theme ? teamVars(bannerTheme(theme)) : undefined}>
      {mark && <div className="shelf-mark" aria-hidden="true">{mark}</div>}
      <h2 className="shelf-title">{title}</h2>
      {count === 0 ? <p className="shelf-empty">{empty}</p> : <ul className="banners">{children}</ul>}
    </div>
  );
}
