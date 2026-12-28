import { Router } from '@angular/router';
import { PUBLIC_WORK_RUBRICS, RUBRICS, parsePersonAddition } from '../pages/people/people-data';
import { additionalScores, extendPeople, skillMean, valueFor } from '../pages/people/people-scores';
import { PeoplePage } from '../pages/people/people.page';
import { extendPlaces, PlacesArchive } from '../pages/places/places-data';
import { PlacesPage } from '../pages/places/places.page';
import { AdditionDocument, parseAddition } from './additions';

describe('Daily archive additions', () => {
  const astra = 'gpt-6.2-astra';
  const claude = 'claude-fable-5-2';
  const svg = '<svg xmlns="http://www.w3.org/2000/svg"><circle r="2"/></svg>';
  const person = (id: string): AdditionDocument => ({
    id, data: {
      id, name: 'Example person', source: 'https://www.wikidata.org/wiki/' + id,
      icon_model: 'gpt-6.1-terra', icon_svg: svg,
      scores: { [astra]: Array.from({ length: 165 }, (_, i) => i % 55 + 1 + Math.floor(i / 55)) },
    },
  });

  it('isolates malformed IDs, sources, icons and partial or invalid model runs', () => {
    const valid = person('Q42');
    expect(parseAddition('people', person('q42'), 55)).toBeUndefined();
    for (const change of [
      { id: 'Q43' }, { source: 'https://www.wikidata.org/wiki/Q43' }, { name: '' },
      { icon_svg: 'https://example.org/icon' }, { icon_model: 'unknown' },
      { scores: { [claude]: Array(165).fill(5) } },
      { scores: { [astra]: Array(165).fill(5), [claude]: Array(164).fill(9) } },
      ...[0, 1.1, 101, '90', null].map(value => ({ scores: { [astra]: Array(165).fill(value) } })),
    ]) {
      expect(parseAddition('people', { ...valid, data: { ...valid.data, ...change } }, 55)).toBeUndefined();
    }
  });

  it('matches a backfill only to its named legacy keys and preserves live cards', () => {
    const washington = person('Q23');
    washington.data['name'] = 'George Washington';
    const keys = PUBLIC_WORK_RUBRICS.map(([key]) => key).sort();
    const profile = parsePersonAddition(washington)!;
    expect(profile.scores[claude].map(card => card.length)).toEqual([55, 55, 55]);
    expect(parseAddition('people', washington, 55, [...keys].reverse())!.scores[claude]).toBeUndefined();
    expect(person('Q23').data['scores']).toEqual(washington.data['scores']);
    washington.data['scores'] = { [astra]: Array(165).fill(1), [claude]: Array(165).fill(2) };
    expect(parsePersonAddition(washington)!.scores[claude][0]).toEqual(Array(55).fill(2));
  });

  it('keeps the original people and decodes new scores by sorted skill, model and run', () => {
    const published = parseAddition('people', person('Q42'), 55)!;
    published.name = 'Published name';
    published.scores[claude] = published.scores[astra];
    const original = additionalScores([published]);
    const daily = person('Q43');
    const { people, scores } = extendPeople([published], original, [person('Q42'), person('bad'), daily, daily]);
    expect(people.map(p => p.name)).toEqual(['Published name', 'Example person']);
    expect(people[1].slug).toBe('example-person');
    expect(original.people['Q43']).toBeUndefined();
    const i = PUBLIC_WORK_RUBRICS.map(([key]) => key).sort().indexOf('reasoning');
    expect(valueFor(scores, 'Q43', 'openai', 3, 'reasoning')).toBe(i + 3);
    expect(valueFor(scores, 'Q43', 'anthropic', 1, 'reasoning')).toBeUndefined();
    expect(skillMean(scores, 'Q43', 'reasoning', [])).toBe(i + 2);
    const page = new PeoplePage(jasmine.createSpyObj<Router>('Router', ['navigate']));
    page.setPeople(people, scores);
    page.selectModels([claude]);
    expect(page.view.map(row => row.person.id)).toEqual(['Q42']);
    page.selectModels([]);
    expect(page.view.length).toBe(2);
  });

  it('decodes both daily formats without shifting scores or accepting mixed-width documents', () => {
    const keys = RUBRICS.map(([key]) => key).sort();
    const legacy = person('Q42');
    const extended = person('Q43');
    const latest = Array.from({ length: 216 }, (_, i) => i % 72 + 1 + Math.floor(i / 72));
    extended.data['scores'] = { [astra]: latest };
    expect(parsePersonAddition(legacy)?.scores[astra][0].length).toBe(55);
    expect(parsePersonAddition(extended)?.scores[astra][0].length).toBe(72);
    const { scores } = extendPeople([], additionalScores([]), [legacy, extended]);
    for (const [i, key] of keys.entries()) {
      expect(valueFor(scores, 'Q43', 'openai', 1, key)).toBe(i + 1);
      expect(valueFor(scores, 'Q43', 'openai', 3, key)).toBe(i + 3);
    }
    expect(valueFor(scores, 'Q42', 'openai', 1, 'intelligence')).toBeUndefined();
    expect(valueFor(scores, 'Q43', 'anthropic', 1, 'intelligence')).toBeUndefined();
    for (const invalid of [
      { [astra]: latest.slice(0, 213) },
      { [astra]: latest, [claude]: Array(165).fill(50) },
      { [astra]: Array(165).fill(50), [claude]: latest },
    ]) {
      extended.data['scores'] = invalid;
      expect(parsePersonAddition(extended)).toBeUndefined();
    }
  });

  it('keeps place profiles distinct, averages available runs only and respects active filters', () => {
    const base: PlacesArchive = {
      models: [astra, claude].map(id => ({ id, name: id, scores: {} })),
      places: [],
      questions: Array.from({ length: 10 }, (_, i) => ({ name: String(i), question: '', key: '', group: '' })),
    };
    const place = (id: string) => ({
      id, data: {
        id, source: 'https://www.geonames.org/' + id + '/', name: 'Sète', admin: '', country: 'France', continent: 'Europe',
        scores: { [astra]: Array.from({ length: 30 }, (_, i) => i + 1) },
        icon_svg: svg, icon_model: 'gpt-6.1-terra',
      },
    });
    const first = place('1');
    const second = place('2');
    Object.assign(second.data.scores, { [claude]: Array(30).fill(50) });
    const invalid = place('3');
    invalid.data.country = '';
    const archive = extendPlaces(base, [invalid, first, second, first]);
    expect(base.places.length).toBe(0);
    expect(archive.places.map(p => p.id)).toEqual(['1', '2']);
    expect(archive.places.map(p => p.slug)).toEqual(['sete', 'sete-france']);
    expect(archive.models[1].scores['1']).toBeUndefined();
    expect(archive.models[0].scores['1'][1][9]).toBe(20);
    const page = new PlacesPage(jasmine.createSpyObj<Router>('Router', ['navigate']));
    page.query = 'sete';
    page.setPlaces(archive);
    expect(page.view.map(row => row.values[9])).toEqual([20, 35]);
    page.selectModels([claude]);
    expect(page.view.map(row => row.place.id)).toEqual(['2']);
    expect(page.view[0].values[9]).toBe(50);
  });
});
