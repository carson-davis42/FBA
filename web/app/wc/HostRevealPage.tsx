import { useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { mulberry32 } from '../../engine/d2/random';
import type { MetaFile, TeamsFile, WcHostsFile } from '../../engine/shared/types';
import { drawHost, nextHostSeason } from '../../engine/wc/hostDraw';
import { docFailure, docSettled, useDoc, useSaving } from '../api';
import { PageHeader } from '../components/PageHeader';
import { commitDocs } from '../roster/commit';
import '../offseason/envelope.css';
import './wc.css';

const OPEN_MS = 2200;
const still = (): boolean => typeof window.matchMedia !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
type Phase = 'sealed' | 'opening' | 'open';

/** After a World Cup: an envelope that names the next host city, drawn at random from the cities with a D2 team that have not hosted. */
export function HostRevealPage() {
  const meta = useDoc<MetaFile>('meta.json');
  const hostsDoc = useDoc<WcHostsFile>('leagues/fbawc/hosts.json');
  const d2 = useDoc<TeamsFile>('leagues/fbad2/teams.json');
  const saving = useSaving();
  const [phase, setPhase] = useState<Phase>('sealed');
  const [error, setError] = useState('');
  // The host drawn in this visit: it shows in the opened envelope, and again from hosts.json after a reload.
  const [drawn, setDrawn] = useState<{ season: number; city: string; country: string; teams: string[] } | null>(null);
  const busy = useRef(false);

  const head = <PageHeader kicker="World Cup" title="Next World Cup host" />;
  const failure = meta.error ?? docFailure(hostsDoc) ?? docFailure(d2);
  if (failure) return <section className="wc-page">{head}<p className="error">{failure.message}</p></section>;
  if (!meta.data || !docSettled(hostsDoc) || !docSettled(d2)) return <section className="wc-page">{head}<p className="muted">Loading…</p></section>;
  const hosts = hostsDoc.data?.hosts ?? [];
  const season = meta.data.currentSeason;
  // After the draw is saved the next unrevealed season moves on, so the envelope keeps naming the season it drew.
  const target = drawn?.season ?? nextHostSeason(hosts, season);
  const shown = drawn;

  const draw = async () => {
    if (busy.current || phase !== 'sealed') return;
    busy.current = true;
    setError('');
    try {
      const r = drawHost(d2.data?.teams ?? [], hosts, season, mulberry32(Date.now()));
      if (!r.ok) { setError(r.problems.join(' ')); return; }
      await commitDocs(`S${r.season} World Cup host: ${r.host.city}, ${r.host.country}`, [{ path: 'leagues/fbawc/hosts.json', doc: r.file }], { 'leagues/fbawc/hosts.json': hostsDoc.version });
      setDrawn({ season: r.season, ...r.host });
      if (still()) setPhase('open');
      else { setPhase('opening'); setTimeout(() => setPhase('open'), OPEN_MS); }
    } catch (e) {
      setError((e as Error).message);
      hostsDoc.reload();
    } finally {
      busy.current = false;
    }
  };

  return (
    <section className="wc-page">
      {head}
      <div className="card envelope-stage">
          <div className={`envelope-table${phase === 'open' ? ' showing' : ''}`}>
            {phase === 'open' && shown && (
              <div className="pick-card big" role="status">
                <span className="pick-card-no">S{shown.season} World Cup host</span>
                <strong className="pick-card-name">{shown.city}</strong>
                <span className="pick-card-via">{shown.country}</span>
                <span className="pick-card-via">Home of {shown.teams.join(', ')}</span>
              </div>
            )}
            {phase !== 'open' && (
              <button type="button" className={`envelope gold${phase === 'opening' ? ' opening' : ''}`} disabled={phase === 'opening' || saving}
                style={{ '--open-ms': `${OPEN_MS}ms` } as CSSProperties} aria-label={`Open the envelope for the S${target} World Cup host`} onClick={() => void draw()}>
                <span className="envelope-back" aria-hidden="true" />
                <span className="envelope-letter" aria-hidden="true">?</span>
                <span className="envelope-front" aria-hidden="true" />
                <span className="envelope-flap" aria-hidden="true" />
                <span className="envelope-seal" aria-hidden="true">S{target}</span>
              </button>
            )}
          </div>
          <p className="envelope-hint muted">{phase === 'open' ? 'The host is saved.' : phase === 'opening' ? 'Opening…' : `Click the envelope to reveal the S${target} host.`}</p>
      </div>
      {error && <p className="error">{error}</p>}
      <p><Link to="/league/fbawc/worldcup">Back to the World Cup</Link></p>
    </section>
  );
}
