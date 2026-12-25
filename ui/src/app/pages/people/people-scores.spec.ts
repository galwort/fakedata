import { EVERYDAY_RUBRICS, PUBLIC_WORK_RUBRICS, RUBRICS, peopleAsset } from './people-data';
import { PROVIDERS, RUNS, addEverydayScores, extendPeople, parseScores, skillMean, valueFor } from './people-scores';

describe('People score archive', () => {
  it('requests the registry and scores with the same release version', () => {
    const registry = new URL(peopleAsset('registry'), 'https://example.org/');
    const scores = new URL(peopleAsset('scores'), 'https://example.org/');
    const everyday = new URL(peopleAsset('everyday'), 'https://example.org/');
    expect(registry.searchParams.get('v')).toBeTruthy();
    expect(everyday.searchParams.get('v')).toBe(registry.searchParams.get('v'));
    expect(scores.searchParams.get('v')).toBe(registry.searchParams.get('v'));
  });

  const run = (clarity: unknown = null) => Object.assign(
    {}, ...PUBLIC_WORK_RUBRICS.map(([key]) => ({ [key]: key === 'clarity' ? clarity : null })),
  );
  const fixture = () => ({
    version: 1, rubric: 'public-work-skills-v2',
    people: {
      '1': {
        openai: { model: 'gpt-a', runs: [run(1), null, run(100)] },
        google: { model: 'gemini-b', runs: [run(32), run(), run(80)] },
      },
      '2': { openai: { model: 'gpt-a', runs: [run(63), run(), run(40)] } },
    },
  });

  it('selects a single person, provider and run without averaging or substituting', () => {
    const archive = parseScores(fixture());
    expect(valueFor(archive, '1', 'openai', 1, 'clarity')).toBe(1);
    expect(valueFor(archive, '1', 'openai', 3, 'clarity')).toBe(100);
    expect(valueFor(archive, '1', 'google', 1, 'clarity')).toBe(32);
    expect(valueFor(archive, '2', 'openai', 1, 'clarity')).toBe(63);
    expect(archive.models.google).toBe('gemini-b');
  });

  it('keeps abstentions distinct from absent people, providers and runs', () => {
    const archive = parseScores(fixture());
    expect(valueFor(archive, '1', 'google', 2, 'clarity')).toBeNull();
    expect(valueFor(archive, '1', 'openai', 2, 'clarity')).toBeUndefined();
    expect(valueFor(archive, '2', 'google', 1, 'clarity')).toBeUndefined();
    expect(valueFor(archive, '3', 'openai', 1, 'clarity')).toBeUndefined();
    expect(valueFor(undefined, '1', 'openai', 1, 'clarity')).toBeUndefined();
  });

  it('weights each model equally across different numbers of available runs', () => {
    const input = fixture();
    input.people['1'].google.runs[1] = run(56);
    const archive = parseScores(input);
    expect(skillMean(archive, '1', 'clarity', [])).toBe(53.25);
    expect(skillMean(archive, '1', 'clarity', ['gemini-b', 'gpt-a'])).toBe(53.25);
    expect(skillMean(archive, '1', 'clarity', ['gpt-a'])).toBe(50.5);
  });

  it('filters by model ID and skips missing scores without filling them from another model', () => {
    const archive = parseScores(fixture());
    expect(skillMean(archive, '1', 'clarity', ['gemini-b'])).toBe(56);
    expect(skillMean(archive, '2', 'clarity', [])).toBe(51.5);
    expect(skillMean(archive, '2', 'clarity', ['gemini-b'])).toBeUndefined();
    expect(skillMean(archive, '1', 'humor', [])).toBeUndefined();
    expect(skillMean(archive, '3', 'clarity', [])).toBeUndefined();
  });

  it('rejects out-of-range or malformed scores and incomplete runs', () => {
    for (const invalid of [0, -1, 101, 3.5, '72', false, {}, []]) {
      const input = fixture();
      input.people['1'].openai.runs[1] = run(invalid);
      expect(() => parseScores(input)).toThrow();
    }
    const data = fixture();
    delete data.people['1'].openai.runs[0].clarity;
    expect(() => parseScores(data)).toThrow();
    const fewer = fixture();
    fewer.people['1'].google.runs.pop();
    expect(() => parseScores(fewer)).toThrow();
  });

  it('does not mix incompatible score sets', () => {
    expect(() => parseScores({ ...fixture(), version: 2 })).toThrow();
    expect(() => parseScores({ ...fixture(), rubric: 'old' })).toThrow();
    expect(() => parseScores({ ...fixture(), people: { '1': { unexpected: {} } } })).toThrow();
    const data = fixture();
    data.people['2'].openai.model = 'different';
    expect(() => parseScores(data)).toThrow();
  });
});

describe('Compact People score archive', () => {
  const ids = ['1', '2'];
  const traits = PUBLIC_WORK_RUBRICS.map(([key]) => key).sort();
  const slot = (score: number) => String.fromCharCode(...traits.map(key => key === 'clarity' ? score : 0));
  const missing = String.fromCharCode(255).repeat(traits.length);
  const fixture = () => ({
    version: 2, rubric: 'public-work-skills-v2', traits: [...traits],
    providers: [['openai', 'gpt-6.2-astra'], ['anthropic', 'claude-fable-5-2'], ['google', 'gemini-4-carbon']],
    rows: [
      ['1', btoa(slot(1) + missing + slot(100)), null, btoa(slot(0) + slot(83) + slot(45))],
      ['2', null, btoa(slot(74) + slot(34) + missing), null],
    ],
  });

  it('binds the three separate slots by person ID, model, run and exact rubric key', () => {
    const a = parseScores(fixture(), ['2', '1']);
    expect(a.numericOnly).toBeFalse();
    expect(a.pendingProviders).toBe('');
    expect(a.providers).toEqual(PROVIDERS);
    expect(valueFor(a, '1', 'openai', 1, 'clarity')).toBe(1);
    expect(valueFor(a, '1', 'openai', 2, 'clarity')).toBeUndefined();
    expect(valueFor(a, '1', 'openai', 3, 'clarity')).toBe(100);
    expect(valueFor(a, '1', 'openai', 3, 'reasoning')).toBeNull();
    expect(valueFor(a, '1', 'anthropic', 1, 'clarity')).toBeUndefined();
    expect(valueFor(a, '1', 'google', 1, 'clarity')).toBeNull();
    expect(valueFor(a, '1', 'google', 2, 'clarity')).toBe(83);
    expect(valueFor(a, '2', 'anthropic', 1, 'clarity')).toBe(74);
  });

  it('rejects unexpected IDs, duplicate rows and incomplete rosters', () => {
    expect(() => parseScores(fixture(), ['1'])).toThrow();
    expect(() => parseScores(fixture(), ['1', '3'])).toThrow();
    const data = fixture();
    data.rows[1][0] = '1';
    expect(() => parseScores(data, ids)).toThrow();
  });

  it('checks trait order, model identity and provider order before decoding', () => {
    const data = fixture();
    data.traits.reverse();
    expect(() => parseScores(data, ids)).toThrow();
    data.traits.reverse();
    data.providers.reverse();
    expect(() => parseScores(data, ids)).toThrow();
    data.providers.reverse();
    data.providers[1][1] = 'unknown-model';
    expect(() => parseScores(data, ids)).toThrow();
    const subset = fixture();
    subset.providers.pop();
    subset.rows.forEach(row => row.pop());
    expect(() => parseScores(subset, ids)).toThrow();
  });

  it('rejects truncated, non-base64, mixed missing or out-of-range data', () => {
    for (const encoded of ['?', '!'.repeat(220), btoa(slot(0) + missing),
      btoa(slot(101) + missing + missing), btoa(slot(255) + missing + missing)]) {
      const data = fixture();
      data.rows[0][1] = encoded;
      expect(() => parseScores(data, ids)).toThrow();
    }
  });
});

describe('Numeric People score archive', () => {
  const ids = Array.from({ length: 1000 }, (_, i) => String(i + 1));
  const expanded = [...ids, 'Q11571', ...Array.from({ length: 980 }, (_, i) => `Q${i + 1}`)];
  const slot = (n: number) => String.fromCharCode(n).repeat(55);
  const block = btoa(slot(1) + slot(50) + slot(100));
  const fixture = (roster = ids) => ({
    version: 2, rubric: 'public-work-skills-v3',
    traits: PUBLIC_WORK_RUBRICS.map(([key]) => key).sort(),
    providers: [['openai', 'gpt-6.2-astra'], ['anthropic', 'claude-fable-5-2'], ['google', 'gemini-4-carbon']],
    rows: roster.map(id => [id, block, block, block] as (string | null)[]),
  });
  const subset = (indexes: number[]) => {
    const data = fixture();
    data.providers = indexes.map(index => data.providers[index]);
    data.rows = ids.map(id => [id, ...indexes.map(i => btoa(slot(i + 1).repeat(3)))]);
    return data;
  };

  it('still decodes all 495,000 original scores without losing the range endpoints', () => {
    const archive = parseScores(fixture(), ids);
    expect(archive.numericOnly).toBeTrue();
    expect(archive.pendingProviders).toBe('');
    expect(archive.providers).toEqual(PROVIDERS);
    let count = 0;
    for (const id of ids) {
      for (const provider of PROVIDERS) {
        for (const run of RUNS) {
          const expected = [1, 50, 100][run - 1];
          for (const [key] of PUBLIC_WORK_RUBRICS) {
            if (valueFor(archive, id, provider.id, run, key) === expected) count++;
          }
        }
      }
    }
    expect(count).toBe(495000);
  });

  it('keeps all 1,981 IDs distinct even when the score rows are reordered', () => {
    const data = fixture(expanded);
    data.rows.find(row => row[0] === 'Q1')![1] = btoa(slot(80).repeat(3));
    data.rows.reverse();
    const archive = parseScores(data, expanded);
    expect(Object.keys(archive.people).length).toBe(1981);
    expect(valueFor(archive, '1', 'openai', 3, 'clarity')).toBe(100);
    expect(valueFor(archive, 'Q1', 'openai', 3, 'clarity')).toBe(80);
    expect(valueFor(archive, 'Q11571', 'google', 2, 'reasoning')).toBe(50);
    expect(skillMean(archive, 'Q11571', 'humor', [])).toBeCloseTo(151 / 3);
  });

  it('rejects partial extensions, mixed releases and malformed or duplicate Wikidata IDs', () => {
    const partial = expanded.slice(0, -1);
    expect(() => parseScores(fixture(partial), partial)).toThrow();
    expect(() => parseScores(fixture(), expanded)).toThrow();
    expect(() => parseScores(fixture(expanded), ids)).toThrow();
    for (const invalid of ['Q', 'Q0', 'Q01', 'q11571', 'Q-1', 'Q1', '11571']) {
      const roster = [invalid, ...expanded.filter(id => id !== 'Q11571')];
      expect(() => parseScores(fixture(roster), roster)).withContext(invalid).toThrow();
    }
    const data = fixture(expanded);
    data.rows[0][0] = 'Q999999';
    expect(() => parseScores(data, expanded)).toThrow();
  });

  it('selects only complete providers and identifies pending providers by name', () => {
    for (const [indexes, pending] of [
      [[0], 'Anthropic and Google'], [[0, 1], 'Google'], [[0, 2], 'Anthropic'],
    ] as const) {
      const archive = parseScores(subset([...indexes]), ids);
      expect(archive.pendingProviders).toBe(pending);
      expect(archive.providers).toEqual(indexes.map(i => PROVIDERS[i]));
      PROVIDERS.forEach(({ id }, i) => {
        const expected = indexes.some(index => index === i) ? i + 1 : undefined;
        expect(valueFor(archive, '1000', id, 3, 'clarity')).toBe(expected);
      });
    }
  });

  it('rejects empty, reordered, duplicate, unknown and unsupported provider sets', () => {
    for (const indexes of [[], [1], [2], [1, 2], [2, 0], [0, 0], [0, 1, 1], [0, 2, 1]]) {
      expect(() => parseScores(subset(indexes), ids)).toThrow();
    }
    const input = subset([0, 2]);
    input.providers[1][1] = 'unknown-model';
    expect(() => parseScores(input, ids)).toThrow();
  });

  it('requires complete numeric data for every person in a staged release', () => {
    for (const indexes of [[0], [0, 1], [0, 2]]) {
      const input = subset(indexes);
      const row = input.rows[0];
      row.push(block);
      expect(() => parseScores(input, ids)).toThrow();
      row.pop();
      row.pop();
      expect(() => parseScores(input, ids)).toThrow();
      for (const invalid of [null, btoa(slot(100) + slot(0) + slot(100)), btoa(slot(255).repeat(3))]) {
        row[indexes.length] = invalid;
        expect(() => parseScores(input, ids)).toThrow();
      }
    }
  });

  it('rejects absent providers, missing runs, abstentions and corrupt bytes', () => {
    for (const encoded of [null, block.slice(1), '?'.repeat(220), btoa(slot(255) + slot(1) + slot(1)),
      ...[0, 101, 255].map(byte => btoa(atob(block).slice(0, -1) + String.fromCharCode(byte)))]) {
      const data = fixture();
      data.rows[0][3] = encoded;
      expect(() => parseScores(data, ids)).toThrow();
    }
  });

  it('requires the full registry, exact models, traits and compact format', () => {
    const data = fixture();
    expect(() => parseScores(data)).toThrow();
    expect(() => parseScores({ ...data, rows: data.rows.slice(1) }, ids.slice(1))).toThrow();
    expect(() => parseScores({ ...data, rows: data.rows.slice(1) }, ids)).toThrow();
    expect(() => parseScores({ ...data, traits: data.traits.slice(1) }, ids)).toThrow();
    expect(() => parseScores({ ...data, providers: data.providers.slice(1) }, ids)).toThrow();
    expect(() => parseScores({ ...data, version: 1, people: {} }, ids)).toThrow();
    data.rows[0][0] = '2';
    expect(() => parseScores(data, ids)).toThrow();
  });
});

describe('Everyday People scores', () => {
  const ids = [
    ...Array.from({length: 1000}, (_, i) => String(i + 1)),
    ...Array.from({length: 981}, (_, i) => 'Q' + (i + 1)),
  ];
  const providers = [['openai', 'gpt-6.2-astra'], ['anthropic', 'claude-fable-5-2']];
  const traits = [
    'ambition', 'assertiveness', 'communication', 'confidence', 'creativity', 'curiosity_interest',
    'empathy_response', 'extroversion', 'focus', 'humility', 'independence', 'intelligence', 'memory',
    'optimism', 'patience', 'self_discipline', 'sensitivity',
  ] as const;
  const packed = (offset: number) => btoa(String.fromCharCode(...Array.from({length: 51}, (_, i) => offset + i + 1)));
  const first = packed(0);
  const second = packed(40);
  const supplement = {
    version: 1, rubric: 'everyday-17-v1', providers, traits,
    rows: [
      ['Q2001', packed(5), packed(35)], ['Q2002', packed(15), packed(25)],
      ...ids.map(id => [id, id === 'Q1' ? packed(10) : first, second]).reverse(),
    ],
  };
  const original = btoa(String.fromCharCode(32).repeat(165));
  const base = parseScores({
    version: 2, rubric: 'public-work-skills-v3', providers,
    traits: PUBLIC_WORK_RUBRICS.map(([key]) => key).sort(),
    rows: ids.map(id => [id, original, original]),
  }, ids);

  it('joins all original people by ID and each of the 17 scores by exact key, model and run', () => {
    expect(EVERYDAY_RUBRICS.map(([key]) => key).sort()).toEqual([...traits]);
    expect(new Set(RUBRICS.map(([key]) => key)).size).toBe(72);
    const scores = addEverydayScores(base, supplement);
    expect(Object.keys(scores.people).length).toBe(1981);
    expect(valueFor(base, 'Q1', 'openai', 1, 'intelligence')).toBeUndefined();
    expect(valueFor(scores, 'Q1', 'openai', 1, 'ambition')).toBe(11);
    expect(valueFor(scores, '1', 'openai', 1, 'ambition')).toBe(1);
    expect(valueFor(scores, 'Q1', 'openai', 1, 'empathy')).toBe(32);
    expect(valueFor(scores, 'Q1', 'anthropic', 1, 'curiosity')).toBe(32);
    for (const [i, key] of traits.entries()) {
      for (const run of RUNS) {
        const n = (run - 1) * 17 + i + 1;
        expect(valueFor(scores, '1', 'openai', run, key)).toBe(n);
        expect(valueFor(scores, '1', 'anthropic', run, key)).toBe(n + 40);
      }
      expect(skillMean(scores, '1', key, [])).toBe(i + 38);
      expect(skillMean(scores, '1', key, [providers[1][1]])).toBe(i + 58);
    }
  });

  it('attaches supplements only to matching daily profiles and keeps missing historical Claude scores absent', () => {
    const archive = addEverydayScores(base, supplement);
    const people = ids.map(id => ({ id, name: id, source: '' }));
    const docs = ['Q2002', 'Q2001'].map(id => ({
      id, data: {
        id, name: id, source: 'https://www.wikidata.org/wiki/' + id,
        icon_model: 'gpt-6.1-terra', icon_svg: '<svg xmlns="http://www.w3.org/2000/svg"><circle r="2"/></svg>',
        scores: { 'gpt-6.2-astra': Array(165).fill(84) },
      },
    }));
    expect(archive.people['Q2001']).toBeUndefined();
    const { people: merged, scores } = extendPeople(people, archive, docs);
    expect(merged.length).toBe(1983);
    expect(valueFor(scores, 'Q2001', 'openai', 2, 'clarity')).toBe(84);
    expect(valueFor(scores, 'Q2001', 'anthropic', 2, 'clarity')).toBeUndefined();
    expect(skillMean(scores, 'Q2001', 'clarity', [])).toBe(84);
    expect(skillMean(scores, 'Q2001', 'clarity', [providers[1][1]])).toBeUndefined();
    expect(valueFor(scores, 'Q2001', 'openai', 1, 'ambition')).toBe(6);
    expect(valueFor(scores, 'Q2001', 'anthropic', 3, 'ambition')).toBe(70);
    expect(valueFor(scores, 'Q2002', 'openai', 1, 'ambition')).toBe(16);
    expect(valueFor(scores, 'Q2002', 'anthropic', 3, 'ambition')).toBe(60);
    expect(skillMean(scores, 'Q2001', 'ambition', [])).toBe(38);
    expect(archive.people['Q2001']).toBeUndefined();
  });

  it('requires complete coverage, the correct providers and three valid numeric runs', () => {
    const { rows } = supplement;
    for (const changes of [
      { version: 2 }, { rubric: 'old' }, { providers: [...providers].reverse() },
      { providers: [providers[0], ['anthropic', 'other']] }, { traits: [...traits].reverse() },
      { rows: rows.slice(0, -1) }, { rows: [rows[0], ...rows] },
      { rows: [['1001', first, second], ...rows] }, { rows: [['Q01', first, second], ...rows] },
      { rows: [['Q1', first], ...rows] }, { rows: [['Q1', first, second, first], ...rows] },
      ...[null, first.slice(1), '!'.repeat(68), ...[0, 101, 255].map(n => btoa(String.fromCharCode(n).repeat(51)))]
        .map(bad => ({ rows: [['Q1', first, bad], ...rows] })),
    ]) {
      expect(() => addEverydayScores(base, { ...supplement, ...changes })).toThrow();
    }
  });
});
