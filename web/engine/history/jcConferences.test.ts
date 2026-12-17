import { describe, expect, it } from 'vitest';
import { JC_CONFERENCE_EVENTS, conferenceStints } from './jcConferences';

describe('JC_CONFERENCE_EVENTS', () => {
  it('lists each school once a season, in season order, with a first appearance that is new, a drop or a move that names where it came from', () => {
    const keys = JC_CONFERENCE_EVENTS.map(e => `${e[0]}-${e[1]}`);
    expect(new Set(keys).size).toBe(keys.length);
    expect(JC_CONFERENCE_EVENTS.map(e => e[0])).toEqual([...JC_CONFERENCE_EVENTS.map(e => e[0])].sort((a, b) => a - b));
    const first = new Map<string, string>();
    for (const e of JC_CONFERENCE_EVENTS) if (!first.has(e[1])) first.set(e[1], e[3]);
    expect([...new Set(first.values())].sort()).toEqual(['drop', 'move', 'new']);
  });
  it('ends every listed school in its current conference (as of S80)', () => {
    const last = new Map<string, string | null>();
    for (const e of JC_CONFERENCE_EVENTS) last.set(e[1], e[2]);
    expect(last.get('DUKE')).toBeUndefined();
    expect(last.get('ARK')).toBe('SEC');
    expect(last.get('UNLV')).toBe('MWC');
  });
});

describe('conferenceStints', () => {
  it('is the current conference since the beginning for a school with no listed change', () => {
    expect(conferenceStints('DUKE', 'ACC')).toEqual([{ from: null, to: null, conf: 'ACC', state: 'member', begins: 'beginning' }]);
    expect(conferenceStints('X', null)).toEqual([]);
  });
  it('follows a school through its moves, each stretch ending the season before the next', () => {
    expect(conferenceStints('BYU', 'B12')).toEqual([
      { from: 61, to: 69, conf: 'A10', state: 'member', begins: 'new' },
      { from: 70, to: null, conf: 'B12', state: 'member', begins: 'move' },
    ]);
    expect(conferenceStints('URI', 'COL')).toEqual([
      { from: 63, to: 63, conf: 'A10', state: 'member', begins: 'new' },
      { from: 64, to: null, conf: 'COL', state: 'member', begins: 'move' },
    ]);
  });
  it('keeps the conference a school left when its first listed change is a move (Houston: AAC to B12 in S70)', () => {
    expect(conferenceStints('UH', 'B12')).toEqual([
      { from: null, to: 69, conf: 'AAC', state: 'member', begins: 'beginning' },
      { from: 70, to: null, conf: 'B12', state: 'member', begins: 'move' },
    ]);
  });
  it('treats only a school\'s first listed appearance without an origin as a new program', () => {
    const seen = new Set<string>();
    for (const [, id, , kind, from] of JC_CONFERENCE_EVENTS) {
      if (kind === 'new') expect(seen.has(id)).toBe(false);
      if (kind === 'move' && !seen.has(id)) expect(from).toBeTruthy();
      seen.add(id);
    }
  });
  it('shows a dropped school with no recorded conference before it, no games while dropped and its return', () => {
    expect(conferenceStints('STB', 'HOR')).toEqual([
      { from: null, to: 60, conf: null, state: 'unrecorded', begins: 'beginning' },
      { from: 61, to: 64, conf: null, state: 'dropped', begins: 'drop' },
      { from: 65, to: null, conf: 'HOR', state: 'member', begins: 'return' },
    ]);
    expect(conferenceStints('UNLV', 'MWC').map(s => [s.from, s.to, s.conf, s.begins])).toEqual([
      [null, 60, null, 'beginning'], [61, 69, null, 'drop'], [70, 72, 'HOR', 'return'], [73, null, 'MWC', 'move'],
    ]);
  });
});
