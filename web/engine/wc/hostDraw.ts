import { randInt, type Rng } from '../d2/random';
import type { Team, WcHostsFile } from '../shared/types';

export interface HostCandidate { city: string; country: string; teams: string[] }

const norm = (s: string): string => s.trim().toLowerCase();

/** The next World Cup season with no host yet: two seasons after the last host, never at or before `after`. */
export function nextHostSeason(hosts: WcHostsFile['hosts'], after: number): number {
  const last = hosts.reduce((m, h) => Math.max(m, h.season), 0);
  let s = last > 0 ? last + 2 : after + 2;
  while (s <= after) s += 2;
  return s;
}

/** Cities with a D2 team that have not hosted a World Cup (named in the hosts so far), one entry per city with the teams based there. */
export function hostCandidates(d2Teams: Team[], hosts: WcHostsFile['hosts']): HostCandidate[] {
  const hosted = new Set(hosts.map(h => norm(h.city)));
  const by = new Map<string, HostCandidate>();
  for (const t of d2Teams) {
    if (!t.city || !t.country || hosted.has(norm(t.city))) continue;
    const key = `${norm(t.city)}|${norm(t.country)}`;
    const e = by.get(key) ?? { city: t.city, country: t.country, teams: [] };
    e.teams.push(t.name);
    by.set(key, e);
  }
  return [...by.values()].sort((a, b) => a.city.localeCompare(b.city));
}

/** Draws the next host at random from the cities that have not hosted. */
export function drawHost(
  d2Teams: Team[], hosts: WcHostsFile['hosts'], after: number, rng: Rng,
): { ok: true; season: number; host: HostCandidate; file: WcHostsFile } | { ok: false; problems: string[] } {
  const season = nextHostSeason(hosts, after);
  if (hosts.some(h => h.season === season)) return { ok: false, problems: [`S${season} already has a host`] };
  const pool = hostCandidates(d2Teams, hosts);
  if (pool.length === 0) return { ok: false, problems: ['Every city with a D2 team has hosted'] };
  const host = pool[randInt(rng, 0, pool.length - 1)];
  return { ok: true, season, host, file: { hosts: [...hosts, { season, city: host.city, country: host.country }].sort((a, b) => a.season - b.season) } };
}
