import { mean } from '../../shared/models';
import { withTimeout } from '../../shared/with-timeout';
import { Addition, AdditionDocument } from '../../shared/additions';
import {
  EVERYDAY_RUBRICS, EVERYDAY_VERSION, LEGACY_RUBRIC_VERSION, Person, PUBLIC_WORK_RUBRICS,
  RUBRICS, RUBRIC_VERSION, RubricKey, SCORE_MAX, SCORE_MIN, loadRegistry, parsePersonAddition, peopleAsset,
} from './people-data';

export const PROVIDERS = [
  { id: 'openai', name: 'OpenAI', model: 'gpt-6.2-astra' },
  { id: 'anthropic', name: 'Anthropic', model: 'claude-fable-5-2' },
  { id: 'google', name: 'Google', model: 'gemini-4-carbon' },
] as const;
export type Provider = typeof PROVIDERS[number]['id'];
export const RUNS = [1, 2, 3] as const;
export type Run = typeof RUNS[number];
export type Score = number | null | undefined; // null = abstained, undefined = no run
type ScoreSet = Readonly<Partial<Record<RubricKey, number | null>>>;
type Review = { model: string; runs: readonly (ScoreSet | null)[] };
type PersonReviews = Partial<Record<Provider, Review>>;
export interface ScoreArchive {
  readonly numericOnly: boolean;
  readonly providers: readonly (typeof PROVIDERS[number])[];
  readonly pendingProviders: string;
  people: Readonly<Record<string, PersonReviews>>;
  // Scores for daily IDs have no standalone profile until the matching document is available.
  readonly dailySupplements?: Readonly<Record<string, PersonReviews>>;
  models: Partial<Record<Provider, string>>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function validRun(value: unknown): value is ScoreSet | null {
  if (value === null) return true;
  if (!isRecord(value) || Object.keys(value).length !== PUBLIC_WORK_RUBRICS.length) return false;
  return PUBLIC_WORK_RUBRICS.every(([key]) => {
    const score = value[key];
    return score === null || (typeof score === 'number' && Number.isInteger(score)
      && score >= SCORE_MIN && score <= SCORE_MAX);
  });
}

// Format 2 packs three runs per model in rubric-key order. Only the legacy
// rubric allows 0 for abstention or 255 throughout a missing run.
const publicWorkTraits = PUBLIC_WORK_RUBRICS.map(([key]) => key).sort();
const everydayTraits = EVERYDAY_RUBRICS.map(([key]) => key).sort();
const allTraits = RUBRICS.map(([key]) => key).sort();
const missingRun = String.fromCharCode(255).repeat(publicWorkTraits.length);

function unpackRuns(encoded: unknown, traits: readonly RubricKey[], numericOnly: boolean): Review['runs'] {
  const length = RUNS.length * traits.length;
  if (typeof encoded !== 'string' || encoded.length !== 4 * Math.ceil(length / 3)) {
    throw new Error('Invalid packed length');
  }
  const bytes = atob(encoded);
  if (bytes.length !== length) throw new Error('Truncated score data');
  return RUNS.map((_, index) => {
    const slot = bytes.slice(index * traits.length, (index + 1) * traits.length);
    if (!numericOnly && slot === missingRun) return null;
    const run: Partial<Record<RubricKey, number | null>> = {};
    traits.forEach((key, i) => {
      const value = slot.charCodeAt(i);
      if (value > SCORE_MAX || (numericOnly && value < SCORE_MIN)) throw new Error('Invalid packed score');
      run[key] = value === 0 ? null : value;
    });
    return run;
  });
}

const nobelId = /^[1-9]\d*$/;
const wikidataId = /^Q[1-9]\d*$/;

// The original release uses Nobel IDs only. The expanded release keeps them
// intact and adds a separate set of Wikidata IDs, so "1" and "Q1" never alias.
function validRoster(ids: readonly string[], numericOnly: boolean): boolean {
  let nobel = 0;
  let wikidata = 0;
  for (const id of ids) {
    if (typeof id !== 'string') return false;
    if (nobelId.test(id)) nobel++;
    else if (numericOnly && wikidataId.test(id)) wikidata++;
    else return false;
  }
  return !numericOnly || (nobel === 1000 && (wikidata === 0 || wikidata === 981));
}

function unpackScores(data: Record<string, unknown>, registryIds?: readonly string[]): ScoreArchive {
  const rows = data['rows'];
  const numericOnly = data['rubric'] === RUBRIC_VERSION;
  // Only a whole provider can be pending, never an individual person, run or skill.
  const [openai, anthropic, google] = PROVIDERS;
  const groups = numericOnly ? [[openai], [openai, anthropic], [openai, google], PROVIDERS] : [PROVIDERS];
  const header = JSON.stringify(data['providers']);
  const providers = groups.find(group => JSON.stringify(group.map(p => [p.id, p.model])) === header);
  if ((!numericOnly && data['rubric'] !== LEGACY_RUBRIC_VERSION)
      || !registryIds || !validRoster(registryIds, numericOnly)
      || JSON.stringify(data['traits']) !== JSON.stringify(publicWorkTraits)
      || !providers
      || !Array.isArray(rows) || rows.length !== registryIds.length) {
    throw new Error('Incompatible score archive');
  }
  const expected = new Set(registryIds);
  const people: Record<string, PersonReviews> = {};
  const models: ScoreArchive['models'] = {};
  for (const row of rows) {
    if (!Array.isArray(row) || row.length !== providers.length + 1
        || typeof row[0] !== 'string' || !expected.delete(row[0])) {
      throw new Error('Duplicate or unknown score row');
    }
    const reviews: PersonReviews = {};
    providers.forEach(({ id, model }, index) => {
      const encoded: unknown = row[index + 1];
      if (!numericOnly && encoded === null) return;
      reviews[id] = { model, runs: unpackRuns(encoded, publicWorkTraits, numericOnly) };
      models[id] = model;
    });
    people[row[0]] = reviews;
  }
  const pendingProviders = numericOnly ? PROVIDERS.filter(p => !models[p.id]).map(p => p.name).join(' and ') : '';
  return { numericOnly, providers, pendingProviders, people, models };
}

export function parseScores(data: unknown, registryIds?: readonly string[]): ScoreArchive {
  if (isRecord(data) && data['version'] === 2) return unpackScores(data, registryIds);
  if (!isRecord(data) || data['version'] !== 1 || data['rubric'] !== LEGACY_RUBRIC_VERSION || !isRecord(data['people'])) {
    throw new Error('Unsupported score archive');
  }
  const people: Record<string, PersonReviews> = {};
  const models: ScoreArchive['models'] = {};
  for (const [id, entry] of Object.entries(data['people'])) {
    if (!nobelId.test(id) || !isRecord(entry)) throw new Error('Invalid person');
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
  return { numericOnly: false, providers: PROVIDERS, pendingProviders: '', people, models };
}

const everydayProviders = PROVIDERS.slice(0, 2);

// Merge by model and run, never by row position. A daily provider can have
// only the new scores, or a complete newer scorecard which takes precedence.
function withSupplement(original: PersonReviews, supplement: PersonReviews): PersonReviews {
  const reviews = { ...original };
  for (const { id } of everydayProviders) {
    const added = supplement[id]!;
    const prior = original[id];
    reviews[id] = prior ? {
      model: prior.model,
      runs: prior.runs.map((run, i) => ({ ...added.runs[i], ...run })),
    } : added;
  }
  return reviews;
}

export function addEverydayScores(base: ScoreArchive, data: unknown): ScoreArchive {
  const ids = Object.keys(base.people);
  const providers = everydayProviders.map(({id, model}) => [id, model]);
  if (!base.numericOnly || ids.length !== 1981 || !validRoster(ids, true)
    || !everydayProviders.every(({id, model}) => base.models[id] === model)
    || !isRecord(data) || data['version'] !== 1 || data['rubric'] !== EVERYDAY_VERSION
    || JSON.stringify(data['providers']) !== JSON.stringify(providers)
    || JSON.stringify(data['traits']) !== JSON.stringify(everydayTraits)
    || !Array.isArray(data['rows']) || data['rows'].length < ids.length) {
    throw new Error('Incompatible everyday score archive');
  }
  const expected = new Set(ids);
  const people: Record<string, PersonReviews> = {};
  const dailySupplements: Record<string, PersonReviews> = {};
  for (const row of data['rows']) {
    if (!Array.isArray(row) || row.length !== everydayProviders.length + 1 || typeof row[0] !== 'string') {
      throw new Error('Invalid everyday score row');
    }
    const personId = row[0];
    const registered = expected.delete(personId);
    if (!registered && (!wikidataId.test(personId) || people[personId] || dailySupplements[personId])) {
      throw new Error('Duplicate or invalid everyday score ID');
    }
    const reviews: PersonReviews = {};
    everydayProviders.forEach(({ id, model }, i) => {
      reviews[id] = { model, runs: unpackRuns(row[i + 1], everydayTraits, true) };
    });
    if (registered) people[personId] = withSupplement(base.people[personId], reviews);
    else dailySupplements[personId] = reviews;
  }
  if (expected.size) throw new Error('Missing everyday score row');
  return { ...base, people, dailySupplements };
}

export function valueFor(
  scores: ScoreArchive | undefined, id: string, provider: Provider, run: Run, key: RubricKey,
): Score {
  return scores?.people[id]?.[provider]?.runs[run - 1]?.[key];
}

// Each model counts once even when some of its runs or skill ratings are missing.
export function skillMean(
  scores: ScoreArchive, id: string, key: RubricKey, selected: readonly string[],
): number | undefined {
  return mean(scores.providers.map(provider => {
    const review = scores.people[id]?.[provider.id];
    if (!review || (selected.length && !selected.includes(review.model))) return undefined;
    return mean(review.runs.map(run => run?.[key]));
  }));
}

let pending: Promise<ScoreArchive> | undefined;

// Daily scores use the same alphabetical key order as the packed archive,
// but only models actually present on a document have published a review.
export function additionalScores(additions: Addition[]): ScoreArchive {
  const people: Record<string, PersonReviews> = {};
  const models: ScoreArchive['models'] = {};
  for (const addition of additions) {
    const reviews: PersonReviews = {};
    for (const { id, model } of PROVIDERS) {
      const runs = addition.scores[model];
      if (!runs) continue;
      models[id] = model;
      reviews[id] = { model, runs: runs.map(values => {
        const traits = values.length === publicWorkTraits.length ? publicWorkTraits : allTraits;
        if (values.length !== traits.length) throw new Error('Invalid daily score width');
        const run: Partial<Record<RubricKey, number>> = {};
        traits.forEach((key, i) => { run[key] = values[i]; });
        return run;
      }) };
    }
    people[addition.id] = reviews;
  }
  const providers = PROVIDERS.filter(({ id }) => models[id]);
  return { people, providers, models, numericOnly: true, pendingProviders: '' };
}

export function extendPeople(people: Person[], scores: ScoreArchive, docs: AdditionDocument[]) {
  const ids = new Set(people.map(person => person.id));
  const additions: Addition[] = [];
  for (const doc of docs) {
    if (ids.has(doc.id)) continue;
    const addition = parsePersonAddition(doc);
    if (!addition) continue;
    additions.push(addition);
    ids.add(doc.id);
  }
  if (!additions.length) return { people, scores };
  const extra = additionalScores(additions);
  const peopleScores = { ...scores.people };
  for (const { id } of additions) {
    const supplement = scores.dailySupplements?.[id];
    peopleScores[id] = supplement ? withSupplement(extra.people[id], supplement) : extra.people[id];
  }
  const models = { ...extra.models, ...scores.models };
  const providers = PROVIDERS.filter(({ id }) => models[id]);
  return {
    people: [...people, ...additions],
    scores: { ...scores, providers, models, people: peopleScores },
  };
}

export function loadScores(): Promise<ScoreArchive> {
  if (!pending) {
    pending = withTimeout(Promise.all([
      loadRegistry(), fetch(peopleAsset('scores')), fetch(peopleAsset('everyday')),
    ]).then(async ([registry, response, everyday]) => {
      if (!response.ok || !everyday.ok) throw new Error('Scores fetch failed');
      const [original, supplement] = await Promise.all([response.json(), everyday.json()]);
      const base = parseScores(original, registry.people.map(person => person.id));
      return addEverydayScores(base, supplement);
    })).catch(error => {
      pending = undefined;
      throw error;
    });
  }
  return pending;
}
