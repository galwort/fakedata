import { average, loadPlaces, parsePlaces, PlaceModel } from './places-data';

describe('Places archive', () => {
  const fixture = () => {
    const places = Array.from({ length: 1000 }, (_, i) => ({
      id: String(i + 1), name: 'Victoria', country: 'Canada', admin: '', continent: 'North America',
    }));
    const questions = [
      'Recognizability', 'Mythology', 'Romance', 'Ambition', 'Sociability',
      'Musical identity', 'Counterculture', 'Cultural influence', 'Visible history', 'Futurism',
    ].map(name => ({ name, key: name.toLowerCase().replace(/ /g, '_'), group: 'Group', question: name + '?' }));
    const models: PlaceModel[] = [
      { id: 'gpt-6.2-astra', name: 'GPT-6.2 Astra', scores: {} },
      { id: 'claude-fable-5-2', name: 'Claude Fable 5.2', scores: {} },
    ];
    for (const { id } of places) {
      models.forEach((model, i) => {
        model.scores[id] = [1, 50, 100].map(n => questions.map((_, j) => j === 0 ? n : i + j));
      });
    }
    return {
      version: 'places-v1', scale: [1, 100], runs: [1, 2, 3], attribution: 'GeoNames, CC BY 4.0',
      places, questions, models,
    };
  };

  it('preserves model, place ID, run and question order and averages before rounding', () => {
    const data = fixture();
    data.places.reverse();
    data.models[1].scores['1'][2][9] = 99;
    const { models } = parsePlaces(data);
    expect(average(models[0].scores['1'], 0)).toBe(151 / 3);
    expect(average(models[0].scores['1'], 9)).toBe(9);
    expect(average(models[1].scores['1'], 9)).toBe(119 / 3);
    expect(average(models[1].scores['1000'], 9)).toBe(10);
  });

  it('rejects incomplete archives, invalid IDs and mismatched score rows', () => {
    const data = fixture();
    for (const id of ['0', '01', '2', '1001', '', 'abc']) {
      data.places[0].id = id;
      expect(() => parsePlaces(data)).toThrow();
    }
    data.places[0].id = '1';
    expect(() => parsePlaces({ ...data, places: data.places.slice(1) })).toThrow();
    const scores = data.models[1].scores;
    delete scores['1000'];
    expect(() => parsePlaces(data)).toThrow();
    scores['1001'] = scores['1'];
    expect(() => parsePlaces(data)).toThrow();
  });

  it('requires the supported models, questions, scale and run order', () => {
    const data = fixture();
    for (const changes of [
      { version: 'unknown' }, { scale: [0, 100] }, { runs: [2, 1, 3] }, { attribution: '' },
      { models: data.models.slice(1) }, { models: [...data.models].reverse() },
      { questions: data.questions.slice(1) }, { questions: [...data.questions].reverse() },
    ]) {
      expect(() => parsePlaces({ ...data, ...changes })).toThrow();
    }
    data.models[0].id = 'unknown';
    expect(() => parsePlaces(data)).toThrow();
    data.models[0].id = 'gpt-6.2-astra';
    data.questions[2].key = data.questions[0].key;
    expect(() => parsePlaces(data)).toThrow();
  });

  it('rejects missing runs, extra questions and invalid scores', () => {
    const data = fixture();
    const scores: Record<string, unknown> = data.models[0].scores;
    const [run] = data.models[0].scores['1'];
    for (const invalid of [null, [run, run], [run, run, null], [run, run, [...run, 5]], [run, run, run.slice(1)]]) {
      scores['1'] = invalid;
      expect(() => parsePlaces(data)).toThrow();
    }
    for (const invalid of [0, 101, 1.5, '50', null, false, undefined]) {
      scores['1'] = [run, run, [...run.slice(1), invalid]];
      expect(() => parsePlaces(data)).toThrow();
    }
  });

  it('shares an in-flight fetch and retries after HTTP and validation errors', async () => {
    const request = spyOn(window, 'fetch').and.returnValues(
      Promise.resolve(new Response('', { status: 503 })),
      Promise.resolve(new Response('{}')),
    );
    const first = loadPlaces();
    expect(loadPlaces()).toBe(first);
    await expectAsync(first).toBeRejected();
    await expectAsync(loadPlaces()).toBeRejected();
    expect(request).toHaveBeenCalledTimes(2);
  });
});
