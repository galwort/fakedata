import { RUBRICS, RUBRIC_VERSION, RubricKey, SCORE_MAX, SCORE_MIN, loadRegistry } from './people-data';

export const PROVIDERS = [
  { id: 'openai', name: 'OpenAI', model: 'gpt-6.2-astra' },
  { id: 'anthropic', name: 'Anthropic', model: 'claude-fable-5-2' },
  { id: 'google', name: 'Google', model: 'gemini-4-carbon' },
] as const;
export type Provider = typeof PROVIDERS[number]['id'];
export const RUNS = [1, 2, 3] as const;
export type Run = typeof RUNS[number];
export type Score = number | null | undefined; // null = abstained, undefined = no run
type ScoreSet = Readonly<Record<RubricKey, number | null>>;
type Review = { model: string; runs: readonly (ScoreSet | null)[] };
type PersonReviews = Partial<Record<Provider, Review>>;
export interface ScoreArchive {
  people: Readonly<Record<string, PersonReviews>>;
  models: Partial<Record<Provider, string>>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function validRun(value: unknown): value is ScoreSet | null {
  if (value === null) return true;
  if (!isRecord(value) || Object.keys(value).length !== RUBRICS.length) return false;
  return RUBRICS.every(([key]) => {
    const score = value[key];
    return score === null || (typeof score === 'number' && Number.isInteger(score)
      && score >= SCORE_MIN && score <= SCORE_MAX);
  });
}

// Version 2 packs three run slots per model in rubric-key order. Each byte
// is an actual 1–100 score, 0 for abstention, or 255 throughout a missing run.
const traits = RUBRICS.map(([key]) => key).sort();
const missingRun = String.fromCharCode(255).repeat(traits.length);

function unpackRuns(encoded: unknown): Review['runs'] {
  const length = RUNS.length * traits.length;
  if (typeof encoded !== 'string' || encoded.length !== 4 * Math.ceil(length / 3)) {
    throw new Error('Invalid packed length');
  }
  const bytes = atob(encoded);
  if (bytes.length !== length) throw new Error('Truncated score data');
  return RUNS.map((_, index) => {
    const slot = bytes.slice(index * traits.length, (index + 1) * traits.length);
    if (slot === missingRun) return null;
    const run = {} as Record<RubricKey, number | null>;
    traits.forEach((key, i) => {
      const value = slot.charCodeAt(i);
      if (value > SCORE_MAX) throw new Error('Invalid packed score');
      run[key] = value === 0 ? null : value;
    });
    return run;
  });
}

function unpackScores(data: Record<string, unknown>, registryIds?: readonly string[]): ScoreArchive {
  const rows = data['rows'];
  const providers = PROVIDERS.map(p => [p.id, p.model]);
  if (data['rubric'] !== RUBRIC_VERSION || JSON.stringify(data['traits']) !== JSON.stringify(traits)
      || JSON.stringify(data['providers']) !== JSON.stringify(providers)
      || !Array.isArray(rows) || !registryIds || rows.length !== registryIds.length) {
    throw new Error('Incompatible score archive');
  }
  const expected = new Set(registryIds);
  const people: Record<string, PersonReviews> = {};
  const models: ScoreArchive['models'] = {};
  for (const row of rows) {
    if (!Array.isArray(row) || row.length !== PROVIDERS.length + 1
        || typeof row[0] !== 'string' || !/^[1-9]\d*$/.test(row[0]) || !expected.delete(row[0])) {
      throw new Error('Duplicate or unknown score row');
    }
    const reviews: PersonReviews = {};
    PROVIDERS.forEach(({ id, model }, index) => {
      const encoded: unknown = row[index + 1];
      if (encoded === null) return;
      reviews[id] = { model, runs: unpackRuns(encoded) };
      models[id] = model;
    });
    people[row[0]] = reviews;
  }
  return { people, models };
}

export function parseScores(data: unknown, registryIds?: readonly string[]): ScoreArchive {
  if (isRecord(data) && data['version'] === 2) return unpackScores(data, registryIds);
  if (!isRecord(data) || data['version'] !== 1 || data['rubric'] !== RUBRIC_VERSION || !isRecord(data['people'])) {
    throw new Error('Unsupported score archive');
  }
  const people: Record<string, PersonReviews> = {};
  const models: ScoreArchive['models'] = {};
  for (const [id, entry] of Object.entries(data['people'])) {
    if (!/^[1-9]\d*$/.test(id) || !isRecord(entry)) throw new Error('Invalid person');
    const reviews: PersonReviews = {};
    for (const [key, value] of Object.entries(entry)) {
      const provider = PROVIDERS.find(p => p.id === key)?.id;
      if (!provider || !isRecord(value)) throw new Error('Invalid provider');
      const model = value['model'];
      const runs = value['runs'];
      if (typeof model !== 'string' || !model.trim() || (models[provider] && models[provider] !== model)) {
        throw new Error('Expected one model per provider in this archive');
      }
      if (!Array.isArray(runs) || runs.length !== RUNS.length || !runs.every(validRun)) {
        throw new Error('Invalid score data');
      }
      models[provider] = model;
      reviews[provider] = { model, runs };
    }
    people[id] = reviews;
  }
  return { people, models };
}

export function valueFor(
  scores: ScoreArchive | undefined, id: string, provider: Provider, run: Run, key: RubricKey,
): Score {
  return scores?.people[id]?.[provider]?.runs[run - 1]?.[key];
}

let pending: Promise<ScoreArchive> | undefined;

export function loadScores(): Promise<ScoreArchive> {
  if (!pending) {
    pending = Promise.all([loadRegistry(), fetch('assets/people/scores.json')]).then(async ([registry, response]) => {
      if (!response.ok) throw new Error('Scores fetch failed');
      return parseScores(await response.json(), registry.people.map(person => person.id));
    }).catch(error => {
      pending = undefined;
      throw error;
    });
  }
  return pending;
}
