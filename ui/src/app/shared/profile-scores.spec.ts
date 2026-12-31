import { RUBRICS } from '../pages/people/people-data';
import { additionalScores, skillMean } from '../pages/people/people-scores';
import { PEOPLE_DEFAULTS } from '../pages/people/people-traits';
import { personProfile } from '../pages/people/person.page';
import { placeProfile } from '../pages/places/place.page';
import { PLACE_DEFAULTS } from '../pages/places/places-traits';
import { ProfileFilters } from './profile-filters';
import { ProfileComponent } from './profile.component';
import { compareProfile, median, ProfileData } from './profile-scores';

describe('Profile comparisons', () => {
  const models = ['gpt-6.2-astra', 'claude-fable-5-2'];
  const keys = RUBRICS.map(([key]) => key).sort();
  const person = (id: string, a: number, b?: number) => {
    const run = (n: number) => keys.map(key => key === 'charisma' ? n + 5 : n);
    const scores: Record<string, number[][]> = { [models[0]]: [a, a, a + 1].map(run) };
    if (b) scores[models[1]] = [b, b, b].map(run);
    return { id, name: id, scores, iconSvg: '', source: '' };
  };

  it('uses one full precision score per person and includes available daily subjects', () => {
    const people = [person('Q1', 10, 70), person('Q2', 20), person('Q3', 60, 90)];
    const data = personProfile(people[0], people, additionalScores(people));
    const all = compareProfile(data, [], PEOPLE_DEFAULTS);
    expect(all.axes.map(a => a.key)).toEqual([...PEOPLE_DEFAULTS]);
    expect(all.axes[0].value).toBeCloseTo(241 / 6, 10);
    expect(all.axes[0].median).toBeCloseTo(241 / 6, 10);
    expect(data.models).toEqual(models);
    expect(all.matches.map(m => m.subject.id)).toEqual(['Q2', 'Q3']);
    expect(all.matches[0].r).toBeCloseTo(1, 10);
    const claude = compareProfile(data, [models[1]], ['cooking', 'charisma', 'creativity']);
    expect(claude.axes.map(a => a.key)).toEqual(['creativity', 'charisma', 'cooking']);
    expect(claude.axes[0].value).toBe(70);
    expect(claude.axes[0].median).toBe(80);
    expect(claude.matches.map(m => m.subject.id)).toEqual(['Q3']);
    expect(claude.matches[0].axes.map(a => a.value)).toEqual([90, 95, 90]);
  });

  it('keeps hidden scores in daily records without using them for Similar People', () => {
    const people = [person('Q1', 40), person('Q2', 40)];
    // A large difference on a hidden skill would otherwise reverse this match.
    people.forEach((p, i) => p.scores[models[0]].forEach(run => run[keys.indexOf('stamina')] = i ? 1 : 100));
    const scores = additionalScores(people);
    expect(skillMean(scores, 'Q1', 'stamina', [])).toBe(100);
    expect(skillMean(scores, 'Q2', 'stamina', [])).toBe(1);
    const comparison = compareProfile(personProfile(people[0], people, scores), [], keys);
    expect(comparison.axes.length).toBe(38);
    expect(comparison.axes.some(a => a.key === 'stamina')).toBeFalse();
    expect(comparison.matches[0].r).toBeCloseTo(1, 10);
    expect(comparison.matches[0].axes.length).toBe(38);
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
    const keys = ['futurism', 'sociability', 'recognizability', 'romance'];
    const places = ['1', '2'].map(id => ({ id, name: id, country: 'US', continent: 'North America', admin: '' }));
    const data = placeProfile(places[0], {
      questions: keys.map(key => ({ key, name: key, question: key, group: 'place' })), places,
      models: [{ id: models[0], name: 'A', scores: {
        '1': [[10, 55, 92, 10], [20, 59, 90, 10], [30, 60, 85, 10]],
        '2': [[10, 40, 80, 95], [10, 40, 80, 95], [10, 40, 80, 95]],
      } }],
    });
    const overview = compareProfile(data, [], PLACE_DEFAULTS);
    expect(overview.axes.map(a => a.key)).toEqual(['recognizability', 'sociability', 'futurism']);
    expect(overview.axes.map(a => a.value)).toEqual([89, 58, 20]);
    expect(overview.axes.map(a => a.median)).toEqual([84.5, 49, 15]);
    expect(overview.matches[0].r).toBeCloseTo(0.9901044283, 9);
    expect(overview.matches[0].axes.map(a => [a.key, a.value, a.median])).toEqual([
      ['recognizability', 80, 84.5], ['sociability', 40, 49], ['futurism', 10, 15],
    ]);
    expect(compareProfile(data, [], keys).matches).toEqual([]);
  });

  function profiles(grid: Record<string, (number | undefined)[]>): ProfileData {
    const subjects = Object.keys(grid).map(name => ({ id: name, name }));
    const defaults = grid[subjects[0].id].map((_, i) => String(i));
    return {
      kind: 'people', current: subjects[0], subjects, defaults, models: ['test'],
      traits: defaults.map(key => ({ key, description: '', group: '', label: key })),
      values: (id, keys) => keys.map(key => grid[id][+key]),
    };
  }

  it('ranks by r, breaks ties by name and avoids trivial correlations with fewer than three scores', () => {
    const data = profiles({
      Me: [10, 20, 30], Z: [12, 21, 30], A: [50, 60, 70], B: [10, 20, 5], C: [10, 12, 20], D: [10, 11, 23],
    });
    const result = compareProfile(data, [], data.defaults);
    expect(result.matches.map(m => m.subject.name)).toEqual(['A', 'Z', 'C']);
    for (const traits of [[], ['0'], ['0', '1']]) {
      const filtered = compareProfile(data, [], traits);
      expect(filtered.axes.map(axis => axis.key)).toEqual(traits);
      expect(filtered.matches).toEqual([]);
    }
    expect(median([90, 9, 11])).toBe(11);
  });

  it('includes available scores in medians even when a profile cannot qualify as a match', () => {
    const data = profiles({
      Me: [10, 20, 30], Partial: [20, 40], Flat: [45, 45, 45], Inverse: [20, 10, 1], Weak: [10, 50, 11],
    });
    const filtered = compareProfile(data, [], data.defaults);
    expect(filtered.matches).toEqual([]);
    expect(filtered.axes.map(axis => axis.median)).toEqual([20, 40, 20.5]);
    const partial = compareProfile({ ...data, current: data.subjects[1] }, [], data.defaults);
    expect(partial.matches).toEqual([]);
    expect(partial.axes.length).toBe(2);
  });

  it('aligns each match with the available axes when a middle score is missing', () => {
    const data = profiles({
      Me: [10, undefined, 20, 30], A: [40, 95, 50, 60], B: [20, 65, undefined, 40],
    });
    const result = compareProfile(data, [], data.defaults);
    expect(result.axes.map(a => a.key)).toEqual(['0', '2', '3']);
    expect(result.axes.map(a => a.median)).toEqual([20, 35, 40]);
    expect(result.matches.map(m => m.subject.name)).toEqual(['A']);
    expect(result.matches[0].axes.map(a => a.value)).toEqual([40, 50, 60]);
    expect(result.matches[0].r).toBeCloseTo(1, 10);
  });

  it('reranks the entire archive on trait changes and restores the matching charts on return', () => {
    const filters = new ProfileFilters();
    const profile = new ProfileComponent(filters);
    profile.data = profiles({
      Me: [10, 20, 30, 80], A: [10, 22, 29, 81], B: [10, 11, 29, 84],
      C: [10, 12, 20, 80], D: [40, 50, 60, 1],
    });
    profile.ngOnChanges();
    const full = profile.result;
    expect(full.matches.map(m => m.subject.name)).toEqual(['A', 'B', 'C']);
    expect(full.matches[0].r).toBeCloseTo(0.9991741804, 9);
    const traits = ['0', '1', '2'];
    profile.select([], traits);
    expect(profile.result.axes.map(a => a.key)).toEqual(traits);
    expect(profile.result.matches.map(m => m.subject.name)).toEqual(['D', 'A', 'C']);
    expect(profile.result.matches[1].r).toBeCloseTo(0.9886540462, 9);
    for (const match of profile.result.matches) {
      expect(match.axes.map(a => a.key)).toEqual(traits);
      expect(match.axes.map(a => a.median)).toEqual(profile.result.axes.map(a => a.median));
    }
    filters.set('people', [], profile.data.defaults);
    profile.restore();
    expect(profile.result).toEqual(full);
  });

  it('refreshes the scores and matches for new models or data', () => {
    const profile = new ProfileComponent(new ProfileFilters());
    const people = [person('Q1', 10, 70), person('Q2', 20), person('Q3', 60, 90)];
    profile.data = personProfile(people[0], people, additionalScores(people));
    profile.ngOnChanges();
    expect(profile.result.matches.length).toBe(2);
    profile.select([models[1]], [...PEOPLE_DEFAULTS]);
    expect(profile.result.matches.map(m => m.subject.name)).toEqual(['Q3']);
    expect(profile.result.matches[0].axes[0].value).toBe(90);
    people.push(person('Q0', 40, 60));
    profile.data = personProfile(people[0], people, additionalScores(people));
    profile.ngOnChanges();
    expect(profile.result.matches.map(m => m.subject.name)).toEqual(['Q0', 'Q3']);
  });

  it('keeps filter choices isolated by section and does not mutate defaults', () => {
    const filters = new ProfileFilters();
    const initial = filters.get('people', PEOPLE_DEFAULTS);
    expect(initial.traits.length).toBe(6);
    expect(initial.models).toEqual([]);
    filters.set('people', [models[0]], ['planning']);
    filters.get('people', PEOPLE_DEFAULTS).traits.pop();
    expect(filters.get('people', PEOPLE_DEFAULTS)).toEqual({ models: [models[0]], traits: ['planning'] });
    expect(filters.get('places', PLACE_DEFAULTS)).toEqual({ models: [], traits: [...PLACE_DEFAULTS] });
    expect(PLACE_DEFAULTS.length).toBe(6);
  });
});
