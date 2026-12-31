import { fakeAsync, flushMicrotasks, tick } from '@angular/core/testing';
import { PUBLISHED_RUBRICS } from '../pages/people/people-data';
import { AdditionDocument } from './additions';
import { loadSearchEntries, SearchEntry } from './search-data';
import { Thing } from './thing-index';

describe('Site search data', () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg"><circle r="3"/></svg>';
  const person = { id: '1', name: 'René Test', source: '' };
  const place = { id: '1', name: 'Sète', country: 'France', continent: 'Europe', admin: '' };
  const base = [{ id: 'children-s-welfare', modifiedMs: 1 }, { id: 'ai-in-news-media', modifiedMs: 2 }];
  const sources = {
    loadRegistry: async () => ({ source: '', retrieved: '', registryEntries: 1, people: [person] }),
    loadPlaces: async () => ({ places: [place], questions: [], models: [] }),
    loadAdditions: async () => [],
    loadThingIndex: async () => ({ base, updates: Promise.resolve([]) }),
  };

  it('publishes independent snapshots while waiting for daily updates and replaces revised topics by ID', fakeAsync(() => {
    const snapshots: SearchEntry[][] = [];
    let finish!: (rows: Thing[]) => void;
    const updates = new Promise<Thing[]>(resolve => finish = resolve);
    loadSearchEntries(rows => snapshots.push(rows), {
      ...sources, loadThingIndex: async () => ({ base, updates }),
    });
    flushMicrotasks();
    const bundled = snapshots[snapshots.length - 1];
    expect(bundled.length).toBe(3);
    expect(bundled.map(e => e.slug).sort()).toEqual(['children-s-welfare', 'rene-test', 'sete']);
    expect(bundled.find(e => e.kind === 'things')?.name).toBe('Children’s welfare');
    finish([
      { id: 'children-s-welfare', modifiedMs: 3, icon: svg },
      { id: 'bangladeshi-politics', modifiedMs: 4, displayName: 'Bangladeshi politics', icon: svg },
      { id: 'new-thing', modifiedMs: 4, displayName: 'iPhone sales', icon: svg },
    ]);
    flushMicrotasks();
    const latest = snapshots[snapshots.length - 1];
    expect(latest.length).toBe(4);
    expect(latest.find(e => e.id === 'children-s-welfare')?.iconSvg).toBe(svg);
    expect(latest.find(e => e.id === 'new-thing')?.name).toBe('iPhone sales');
    expect(bundled.length).toBe(3);
  }));

  it('uses profile validation, namesake URLs, country and inline artwork for daily additions', async () => {
    const daily = (id: string, name: string, source: string, width: number): AdditionDocument => ({
      id, data: {
        ...place, id, name, source, icon_svg: svg, icon_model: 'gpt-6.1-terra',
        scores: { 'gpt-6.2-astra': Array(width * 3).fill(60), 'claude-fable-5-2': Array(width * 3).fill(40) },
      },
    });
    const personDoc = daily('Q12', person.name, 'https://www.wikidata.org/wiki/Q12', 38);
    personDoc.data['scoreKeys'] = PUBLISHED_RUBRICS.map(([key]) => key).sort();
    const placeDoc = daily('12', place.name, 'https://www.geonames.org/12', 10);
    let rows: SearchEntry[] = [];
    await loadSearchEntries(items => rows = items, {
      ...sources,
      loadAdditions: async kind => [kind === 'people' ? personDoc : placeDoc, { id: 'bad', data: {} }],
    });
    expect(rows.length).toBe(5);
    expect(rows.find(e => e.id === 'Q12')?.slug).toBe('rene-test-q12');
    expect(rows.find(e => e.id === '12')).toEqual({
      id: '12', kind: 'places', name: 'Sète', slug: 'sete-france', country: 'France', iconSvg: svg,
    });
  });

  it('keeps partial results on failure and bounds optional additions', fakeAsync(() => {
    let rows: SearchEntry[] = [];
    let error: Error | undefined;
    loadSearchEntries(items => rows = items, {
      ...sources,
      loadRegistry: async () => { throw new Error('Registry unavailable'); },
      loadAdditions: () => new Promise(() => {}),
    }).catch(reason => error = reason);
    flushMicrotasks();
    expect(rows.map(row => row.kind).sort()).toEqual(['places', 'things']);
    expect(error).toBeUndefined();
    tick(4000);
    expect(error?.message).toBe('Registry unavailable');
  }));

  it('indexes the supplemental roster by name and icon before the daily read finishes', fakeAsync(() => {
    const row = {
      id: 'Q88', data: {
        id: 'Q88', name: 'Supplemental person', source: 'https://www.wikidata.org/wiki/Q88',
        version: 2, scoreKeys: PUBLISHED_RUBRICS.map(([key]) => key).sort(),
        scores: { 'gpt-6.2-astra': Array(114).fill(56), 'claude-fable-5-2': Array(114).fill(64) },
        icon_svg: svg, icon_model: 'gpt-6.1-terra',
      },
    };
    let rows: SearchEntry[] = [];
    loadSearchEntries(items => rows = items, {
      ...sources,
      loadRegistry: async () => ({ ...await sources.loadRegistry(), supplement: [row] }),
      loadAdditions: () => new Promise(() => {}),
    });
    flushMicrotasks();
    expect(rows.find(item => item.id === 'Q88')).toEqual(jasmine.objectContaining({
      kind: 'people', slug: 'supplemental-person', iconSvg: svg,
    }));
    tick(4000);
    expect(rows.filter(item => item.id === 'Q88').length).toBe(1);
  }));
});
