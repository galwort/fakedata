import { additionalScores } from '../pages/people/people-scores';
import { PEOPLE_DEFAULTS } from '../pages/people/people-traits';
import { personProfile } from '../pages/people/person.page';
import { placeProfile } from '../pages/places/place.page';
import { PLACE_DEFAULTS } from '../pages/places/places-traits';
import { ProfileFilters } from './profile-filters';
import { ProfileComponent } from './profile.component';
import { compareProfile, median, ProfileData } from './profile-scores';

describe('Profile comparisons', () => {
  const models = ['gpt-6.2-astra', 'claude-fable-5-2'];
  const person = (id: string, a: number, b?: number) => {
    const scores: Record<string, number[][]> = { [models[0]]: [a, a, a + 1].map(n => Array(72).fill(n)) };
    if (b) scores[models[1]] = [b, b, b].map(n => Array(72).fill(n));
    return { id, name: id, scores, iconSvg: '', source: '' };
  };

  it('uses one full precision score per person and includes available daily subjects', () => {
    const people = [person('Q1', 10, 70), person('Q2', 20), person('Q3', 60, 90)];
    const data = personProfile(people[0], people, additionalScores(people));
    const all = compareProfile(data, [...PEOPLE_DEFAULTS], []);
    expect(all.axes.map(a => a.key)).toEqual([...PEOPLE_DEFAULTS]);
    expect(all.count).toBe(3);
    expect(all.axes[0].value).toBeCloseTo(241 / 6, 10);
    expect(all.axes[0].median).toBeCloseTo(241 / 6, 10);
    expect(data.models).toEqual(models);
    expect(all.matches[0].subject.id).toBe('Q2');
    expect(all.matches[0].gap).toBeCloseTo(119 / 6, 10);
    const claude = compareProfile(data, ['cooking'], [models[1]]);
    expect(claude.count).toBe(2);
    expect(claude.axes.length).toBe(1);
    expect(claude.axes[0].value).toBe(70);
    expect(claude.axes[0].median).toBe(80);
    expect(claude.matches.map(m => m.subject.id)).toEqual(['Q3']);
    expect(claude.matches[0].axes).toEqual([{ ...claude.axes[0], value: 90 }]);
  });

  it('keeps the same comparison population when both models are selected on a one-model addition', () => {
    const people = [person('Q1', 10), person('Q2', 20, 80)];
    const filters = new ProfileFilters();
    const profile = new ProfileComponent(filters);
    profile.data = personProfile(people[0], people, additionalScores(people));
    profile.ngOnChanges();
    const all = profile.result.axes[0].median;
    filters.set('people', models, PEOPLE_DEFAULTS);
    profile.restore();
    expect(profile.result.axes[0].median).toEqual(all);
    filters.set('people', [models[0]], PEOPLE_DEFAULTS);
    profile.restore();
    expect(profile.result.axes[0].median).toBeLessThan(all);
  });

  it('uses the published question index when the view changes order', () => {
    const keys = ['futurism', 'romance', 'recognizability'];
    const places = ['1', '2'].map(id => ({ id, name: id, country: 'US', continent: 'North America', admin: '' }));
    const data = placeProfile(places[0], {
      questions: keys.map(key => ({ key, name: key, question: key, group: 'place' })), places,
      models: [{ id: models[0], name: 'A', scores: {
        '1': [[10, 55, 92], [20, 59, 90], [30, 60, 85]],
        '2': [[10, 40, 80], [10, 40, 80], [10, 40, 80]],
      } }],
    });
    const overview = compareProfile(data, [...PLACE_DEFAULTS], []);
    expect(overview.axes.map(a => a.key)).toEqual(['recognizability', 'futurism']);
    expect(overview.axes.map(a => a.value)).toEqual([89, 20]);
    expect(overview.axes.map(a => a.median)).toEqual([84.5, 15]);
    expect(overview.matches[0].gap).toBe(9.5);
    expect(overview.matches[0].axes.map(a => [a.key, a.value, a.median])).toEqual([
      ['recognizability', 80, 84.5], ['futurism', 10, 15],
    ]);
    const single = compareProfile(data, ['romance'], []);
    expect(single.axes[0].median).toBe(49);
    expect(single.axes[0].value).toBe(58);
    expect(single.matches[0].gap).toBe(18);
    expect(single.matches[0].axes).toEqual([{ ...single.axes[0], value: 40 }]);
  });

  it('excludes self and incomplete matches, breaks ties deterministically and reranks by selected axes', () => {
    const grid = [[50, 50], [52, 55], [48, 45], [50, 70], [49], [65, 49]];
    const subjects = ['Me', 'Z', 'A', 'B', 'Unknown', 'C'].map((name, i) => ({ id: String(i), name }));
    const data: ProfileData = {
      kind: 'people', current: subjects[0], subjects, defaults: ['0', '1'], models: ['test'],
      traits: ['0', '1'].map(key => ({ key, description: '', group: '', label: key })),
      values: (id, keys) => keys.map(key => grid[+id][+key]),
    };
    const result = compareProfile(data, ['0','1'], []);
    expect(result.matches.map(m => m.subject.name)).toEqual(['A', 'Z', 'C']);
    expect(compareProfile(data, ['0'], []).matches[0].subject.name).toBe('B');
    expect(compareProfile(data, ['1'], []).matches[0].subject.name).toBe('C');
    expect(median([90, 9, 11])).toBe(11);
  });

  it('keeps filter choices isolated by section and does not mutate defaults', () => {
    const filters = new ProfileFilters();
    const initial = filters.get('people', PEOPLE_DEFAULTS);
    expect(initial.traits.length).toBe(6);
    expect(initial.models).toEqual([]);
    filters.set('people', [models[0]], ['acting']);
    filters.get('people', PEOPLE_DEFAULTS).traits.pop();
    expect(filters.get('people', PEOPLE_DEFAULTS)).toEqual({ models: [models[0]], traits: ['acting'] });
    expect(filters.get('places', PLACE_DEFAULTS)).toEqual({ models: [], traits: [...PLACE_DEFAULTS] });
    expect(PLACE_DEFAULTS.length).toBe(6);
  });
});
