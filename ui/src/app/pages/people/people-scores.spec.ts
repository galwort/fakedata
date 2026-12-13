import { RUBRICS, RUBRIC_VERSION } from './people-data';
import { parseScores, valueFor } from './people-scores';

describe('People score archive', () => {
  const run = (clarity: unknown = null) => Object.assign(
    {}, ...RUBRICS.map(([key]) => ({ [key]: key === 'clarity' ? clarity : null })),
  );
  const fixture = () => ({
    version: 1, rubric: RUBRIC_VERSION,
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
  const traits = RUBRICS.map(([key]) => key).sort();
  const slot = (score: number) => String.fromCharCode(...traits.map(key => key === 'clarity' ? score : 0));
  const missing = String.fromCharCode(255).repeat(traits.length);
  const fixture = () => ({
    version: 2, rubric: RUBRIC_VERSION, traits: [...traits],
    providers: [['openai', 'gpt-6.2-astra'], ['anthropic', 'claude-fable-5-2'], ['google', 'gemini-4-carbon']],
    rows: [
      ['1', btoa(slot(1) + missing + slot(100)), null, btoa(slot(0) + slot(83) + slot(45))],
      ['2', null, btoa(slot(74) + slot(34) + missing), null],
    ],
  });

  it('binds the three separate slots by person ID, model, run and exact rubric key', () => {
    const a = parseScores(fixture(), ['2', '1']);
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
