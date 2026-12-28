import { Router } from '@angular/router';
import { ProfileFilters } from '../../shared/profile-filters';
import { PlacesArchive } from './places-data';
import { PlacesPage } from './places.page';

describe('Places archive columns', () => {
  const questions = ['recognizability', 'mythology', 'romance', 'ambition', 'sociability',
    'musical_identity', 'counterculture', 'cultural_influence', 'visible_history', 'futurism']
    .map(key => ({ key, name: key, group: 'Group', question: key + '?' }));
  const runs = (n: number) => Array.from({ length: 3 }, () => questions.map((_, i) => n + i));
  const archive: PlacesArchive = {
    places: ['A', 'B'].map(name => ({ id: name, name, country: 'Italy', continent: 'Europe', admin: '' })),
    questions,
    models: [
      { id: 'one', name: 'One', scores: { A: runs(20), B: runs(60) } },
      { id: 'two', name: 'Two', scores: { A: runs(50), B: runs(30) } },
    ],
  };
  const router = jasmine.createSpyObj<Router>('Router', ['navigate']);

  it('shows the selected headings and keeps the search across a delayed response', () => {
    const filters = new ProfileFilters();
    filters.set('places', ['one'], ['cultural_influence']);
    const page = new PlacesPage(router, filters);
    expect(page.loading).toBeTrue();
    expect(page.columns.map(c => c.label)).toEqual(['cultural influence']);
    page.query = 'B';
    page.setPlaces(archive);
    expect(page.loading).toBeFalse();
    expect(page.selected).toEqual(['one']);
    expect(page.columns.map(c => c.key)).toEqual(['cultural_influence']);
    expect(page.view.map(r => r.place.id)).toEqual(['B']);
  });

  it('preserves the original score indexes in the overview, all columns and single selections', () => {
    const page = new PlacesPage(router);
    page.setPlaces(archive);
    expect(page.columns.map(c => c.key)).toEqual([
      'recognizability', 'sociability', 'counterculture', 'cultural_influence', 'visible_history', 'futurism',
    ]);
    expect(page.columns.map(c => c.index)).toEqual([0, 4, 6, 7, 8, 9]);
    page.selectTraits(page.traits.map(t => t.key));
    expect(page.columns.length).toBe(10);
    for (const c of page.columns) {
      page.sortBy(c.index);
      expect(page.view[0].place.id).toBe('B');
      expect(page.view[0].values[c.index]).toBe(45 + questions.findIndex(q => q.key === c.key));
    }
    page.selectTraits(['mythology']);
    expect(page.field).toBe(-1);
    expect(page.columns.map(c => c.index)).toEqual([1]);
  });

  it('combines profile choices with archive search and model selection after navigation', () => {
    const filters = new ProfileFilters();
    const page = new PlacesPage(router, filters);
    page.selectTraits(['ambition']);
    page.setPlaces(archive);
    expect(page.selectedTraits.length).toBe(6);
    page.selectModels(['two']);
    page.selectTraits(['futurism']);
    expect(filters.get('places', [])).toEqual({ models: ['two'], traits: ['futurism'] });
    expect(page.view[0].values[9]).toBe(59);
    page.selectTraits([]);
    expect(filters.get('places', [])).toEqual({ models: ['two'], traits: [] });
    expect(page.columns).toEqual([]);
    expect(page.view.map(row => row.place.id)).toEqual(['A', 'B']);
    filters.set('places', ['one'], ['cultural_influence']);
    page.query = 'B';
    page.ionViewWillEnter();
    expect(page.columns.map(c => c.index)).toEqual([7]);
    expect(page.view.map(row => row.values[7])).toEqual([67]);
  });
});
