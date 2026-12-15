import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../d2/random';
import type { Team } from '../shared/types';
import { drawHost, hostCandidates, nextHostSeason } from './hostDraw';

const t = (teamId: string, name: string, city?: string, country?: string) => ({ teamId, name, abbr: teamId, city, country }) as unknown as Team;
const d2 = [t('A', 'Rome FC', 'Rome', 'Italy'), t('B', 'Rome B', 'Rome', 'Italy'), t('C', 'Oslo', 'Oslo', 'Norway'), t('D', 'Lima', 'Lima', 'Peru'), t('E', 'Nowhere')];
const hosts = [{ season: 82, city: 'London', country: 'England' }, { season: 84, city: 'Oslo', country: 'Norway' }, { season: 86, city: 'Ottawa', country: 'Canada' }];

describe('World Cup host draw', () => {
  it('names the season two after the last host', () => {
    expect(nextHostSeason(hosts, 80)).toBe(88);
    expect(nextHostSeason([], 80)).toBe(82);
  });
  it('offers cities with a D2 team that have not hosted, once each', () => {
    expect(hostCandidates(d2, hosts)).toEqual([{ city: 'Lima', country: 'Peru', teams: ['Lima'] }, { city: 'Rome', country: 'Italy', teams: ['Rome FC', 'Rome B'] }]);
  });
  it('draws one of them at random and adds it for the next season', () => {
    const seen = new Set<string>();
    for (let i = 1; i < 40; i++) {
      const r = drawHost(d2, hosts, 80, mulberry32(i));
      if (!r.ok) throw new Error(r.problems.join());
      expect(r.season).toBe(88);
      expect(r.file.hosts).toHaveLength(4);
      seen.add(r.host.city);
    }
    expect([...seen].sort()).toEqual(['Lima', 'Rome']);
  });
  it('refuses when every city has hosted', () => {
    expect(drawHost([t('C', 'Oslo', 'Oslo', 'Norway')], hosts, 80, mulberry32(1)).ok).toBe(false);
  });
});
