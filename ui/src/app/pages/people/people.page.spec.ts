import { Router } from '@angular/router';
import { ProfileFilters } from '../../shared/profile-filters';
import { additionalScores } from './people-scores';
import { PeoplePage } from './people.page';

describe('People archive columns', () => {
  const astra = 'gpt-6.2-astra';
  const claude = 'claude-fable-5-2';
  const runs = (n: number) => Array.from({ length: 3 }, () => Array(72).fill(n));
  const people = ['Alice', 'Bob'].map((name, i) => ({
    id: String(i + 1), name, source: '', iconSvg: '',
    scores: { [astra]: runs(10 + i * 40), [claude]: runs(60 - i * 20) },
  }));
  const scores = additionalScores(people);
  const router = jasmine.createSpyObj<Router>('Router', ['navigate']);

  it('keeps search, sort and skill choices when names arrive before scores', () => {
    const filters = new ProfileFilters();
    filters.set('people', [astra], ['humor']);
    const page = new PeoplePage(router, filters);
    expect(page.loading).toBeTrue();
    expect(page.columns.map(c => c.key)).toEqual(['humor']);
    page.searchQuery = 'bob';
    page.setPeople(people, undefined, true);
    expect(page.view.map(r => r.person.name)).toEqual(['Bob']);
    expect(page.scoresPending).toBeTrue();
    page.selectTraits(['creativity']);
    page.sortBy('creativity');
    page.setPeople(people, scores);
    expect(page.loading).toBeFalse();
    expect(page.selected).toEqual([astra]);
    expect(page.columns.map(c => c.key)).toEqual(['creativity']);
    expect(page.sortField).toBe('creativity');
    expect(page.view.map(r => r.values.creativity)).toEqual([50]);
  });

  it('starts with the six default skills in profile order, sorts every skill and removes hidden sorts', () => {
    const page = new PeoplePage(router);
    page.setPeople(people, scores);
    expect(page.columns.map(c => c.key)).toEqual([
      'creativity', 'intelligence', 'extroversion', 'sensitivity', 'charisma', 'empathy_response',
    ]);
    page.selectTraits(page.traits.map(t => t.key));
    expect(page.columns.length).toBe(38);
    for (const column of page.columns) {
      page.sortBy(column.key);
      expect(page.view[0].person.name).toBe('Bob');
    }
    page.selectTraits(['reasoning']);
    expect(page.sortField).toBe('name');
    expect(page.view[0].person.name).toBe('Alice');
  });

  it('keeps names and the selected model when all skill columns are cleared', () => {
    const filters = new ProfileFilters();
    const page = new PeoplePage(router, filters);
    page.setPeople(people, scores);
    page.selectModels([claude]);
    page.sortBy('reasoning');
    page.selectTraits([]);
    expect(page.columns).toEqual([]);
    expect(page.sortField).toBe('name');
    expect(page.view.map(row => row.person.name)).toEqual(['Alice', 'Bob']);
    expect(filters.get('people', page.defaults)).toEqual({ models: [claude], traits: [] });
    page.selectTraits(['humor']);
    expect(page.view[0].values.humor).toBe(60);
  });

  it('restores filters on load, on daily data merge and on return from profiles', () => {
    const filters = new ProfileFilters();
    filters.set('people', [astra], ['adaptability']);
    const page = new PeoplePage(router, filters);
    page.selectModels([]);
    page.setPeople(people, scores);
    expect(page.selectedTraits).toEqual(['adaptability']);
    page.sortBy('adaptability');
    expect(page.view[0].values.adaptability).toBe(50);
    page.selectModels([claude]);
    page.selectTraits(['reasoning', 'adaptability']);
    expect(filters.get('people', [])).toEqual({ models: [claude], traits: ['reasoning', 'adaptability'] });
    page.setPeople(people, scores);
    expect(page.view[0].values.adaptability).toBe(60);
    page.searchQuery = 'bob';
    filters.set('people', [], ['cooking']);
    page.ionViewWillEnter();
    expect(page.view.map(row => row.values.cooking)).toEqual([45]);
    expect(page.columns.map(c => c.key)).toEqual(['cooking']);
  });
});
