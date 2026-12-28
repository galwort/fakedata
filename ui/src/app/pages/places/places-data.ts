import { AdditionDocument, additions, parseAddition } from '../../shared/additions';
import { withProfileSlugs } from '../../shared/profile-slugs';
import { withTimeout } from '../../shared/with-timeout';

export interface Place {
  id: string;
  name: string;
  slug?: string;
  country: string;
  admin: string;
  continent: string;
  source?: string;
  iconSvg?: string;
}

export interface Question {
  name: string;
  group: string;
  question: string;
  key: string;
}

export interface PlaceModel {
  name: string;
  id: string;
  // scores[GeoNames ID][run number - 1][index in questions]
  scores: Record<string, number[][]>;
}

export interface PlacesArchive {
  places: Place[];
  questions: Question[];
  models: PlaceModel[];
}

const questionKeys = [
  'recognizability', 'mythology', 'romance', 'ambition', 'sociability',
  'musical_identity', 'counterculture', 'cultural_influence', 'visible_history', 'futurism',
];
const modelsInOrder = [
  { id: 'gpt-6.2-astra', name: 'GPT-6.2 Astra' },
  { id: 'claude-fable-5-2', name: 'Claude Fable 5.2' },
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function hasText(value: unknown): value is string {
  return typeof value === 'string' && !!value.trim();
}

function validRuns(runs: unknown): boolean {
  if (!Array.isArray(runs) || runs.length !== 3) return false;
  for (const run of runs) {
    if (!Array.isArray(run) || run.length !== questionKeys.length) return false;
    for (const score of run) {
      if (!Number.isInteger(score) || score < 1 || score > 100) return false;
    }
  }
  return true;
}

export function parsePlaces(data: unknown): PlacesArchive {
  if (!isRecord(data) || data['version'] !== 'places-v1'
      || JSON.stringify(data['scale']) !== '[1,100]' || JSON.stringify(data['runs']) !== '[1,2,3]'
      || !hasText(data['attribution'])) {
    throw new Error('Unsupported Places archive');
  }
  const places = data['places'];
  const questions = data['questions'];
  const models = data['models'];
  if (!Array.isArray(places) || places.length !== 1000
      || !Array.isArray(questions) || questions.length !== questionKeys.length
      || !Array.isArray(models) || models.length !== modelsInOrder.length) {
    throw new Error('Incomplete Places archive');
  }
  const ids = new Set<string>();
  for (const place of places) {
    if (!isRecord(place) || !hasText(place['id']) || !/^[1-9]\d*$/.test(place['id']) || ids.has(place['id'])
        || !hasText(place['name']) || !hasText(place['country']) || !hasText(place['continent'])
        || typeof place['admin'] !== 'string') {
      throw new Error('Invalid or duplicate place');
    }
    ids.add(place['id']);
  }
  questionKeys.forEach((key, i) => {
    const q = questions[i];
    if (!isRecord(q) || q['key'] !== key || !hasText(q['name']) || q['name'].toLowerCase().replace(/ /g, '_') !== key
        || !hasText(q['group']) || !hasText(q['question'])) {
      throw new Error('Unexpected Places question');
    }
  });
  modelsInOrder.forEach(({ id, name }, i) => {
    const model = models[i];
    if (!isRecord(model) || model['id'] !== id || model['name'] !== name) {
      throw new Error('Unexpected Places model');
    }
    const scores = model['scores'];
    if (!isRecord(scores) || Object.keys(scores).length !== ids.size) {
      throw new Error('Incomplete Places scores');
    }
    for (const [placeId, runs] of Object.entries(scores)) {
      if (!ids.has(placeId) || !validRuns(runs)) throw new Error('Invalid Places scores');
    }
  });
  return { places: withProfileSlugs(places), questions, models };
}

export function average(runs: number[][], index: number): number {
  return runs.reduce((sum, run) => sum + run[index], 0) / runs.length;
}

export function extendPlaces(base: PlacesArchive, docs: AdditionDocument[]): PlacesArchive {
  if (!docs.length) return base;
  const ids = new Set(base.places.map(place => place.id));
  const daily: Place[] = [];
  const models = base.models.map(model => ({ ...model, scores: { ...model.scores } }));
  for (const doc of docs) {
    if (ids.has(doc.id)) continue;
    const addition = parseAddition('places', doc, questionKeys.length, questionKeys);
    if (!addition) continue;
    const { country, admin, continent } = doc.data;
    if (!hasText(country) || !hasText(continent) || typeof admin !== 'string') continue;
    const { scores, ...place } = addition;
    daily.push({ ...place, country, admin, continent });
    ids.add(place.id);
    for (const model of models) {
      const runs = scores[model.id];
      if (runs) model.scores[place.id] = runs;
    }
  }
  if (!daily.length) return base;
  const places = [...base.places, ...withProfileSlugs(daily, base.places)];
  return { ...base, places, models };
}

export async function findPlace(key: string) {
  const archive = await loadPlaces();
  const matches = (place: Place) => place.id === key || place.slug === key;
  return archive.places.find(matches)
    ?? extendPlaces(archive, await additions('places')).places.find(matches);
}

let pending: Promise<PlacesArchive> | undefined;

export function loadPlaces(): Promise<PlacesArchive> {
  if (!pending) {
    pending = withTimeout(fetch('assets/places/scores.json').then(async response => {
      if (!response.ok) throw new Error('Places fetch failed');
      return parsePlaces(await response.json());
    })).catch(error => {
      pending = undefined;
      throw error;
    });
  }
  return pending;
}
