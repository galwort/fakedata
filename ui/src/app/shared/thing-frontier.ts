import data from '../../assets/thing-frontier.json';
import { FIRST_YEAR, FRONTIER_MODELS, LAST_YEAR, modelId, Relevance } from './trends';

interface ThingArchive {
  firstYear: number;
  models: string[];
  scores: Record<string, number[][]>;
  legacyMean?: Record<string, number[]>;
}

const archive: ThingArchive = data;
const width = LAST_YEAR - FIRST_YEAR + 1;
const runCount = 3;
const archivedRuns = new Map<string, Relevance[]>();
export const archivedThingIds = Object.keys(archive.scores);

function completeRun(run: Relevance): boolean {
  for (let year = FIRST_YEAR; year <= LAST_YEAR; year++) {
    const value = run[year];
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1) return false;
  }
  return true;
}

function runFor(id: string, model: string, values: number[], offset = 0): Relevance {
  const run: Relevance = { topic: id, model };
  for (let i = 0; i < width; i++) run[FIRST_YEAR + i] = values[offset + i] / 100;
  return run;
}

// A complete set in Firestore supersedes the bundled set for that model.
// During a partial migration keep the intact set, never a mixture of copies.
export function mergeThingRuns(id: string, records: Relevance[], source: ThingArchive = archive): Relevance[] {
  const packed = source.scores[id];
  if (!Array.isArray(packed) || source.firstYear !== FIRST_YEAR) return records;
  let result = records;
  source.models.forEach((model, index) => {
    const values = packed[index];
    if (!FRONTIER_MODELS.includes(model) || !Array.isArray(values) || values.length !== runCount * width
      || !values.every(value => Number.isInteger(value) && value >= 0 && value <= 100)) return;
    const existing = records.filter(run => modelId(run) === model && completeRun(run));
    const runs = existing.length >= runCount ? existing.slice(0, runCount)
      : Array.from({ length: runCount }, (_, i) => runFor(id, model, values, i * width));
    result = result.filter(run => modelId(run) !== model).concat(runs);
  });
  return result;
}

// The homepage and comparison pool only need one vote per model. A compact
// GPT-4o mean avoids a second copy of every historical run in the bundle.
export function archivedThingRuns(id: string, source: ThingArchive = archive): Relevance[] {
  // Ionic retains detail pages on its navigation stack. Share decoded scores
  // across them instead of keeping another copy per page.
  const cached = source === archive ? archivedRuns.get(id) : undefined;
  if (cached) return cached;
  const legacy = source.legacyMean?.[id];
  if (!Array.isArray(legacy) || legacy.length !== width
    || !legacy.every(value => Number.isFinite(value) && value >= 0 && value <= 100)) return [];
  const runs = mergeThingRuns(id, [runFor(id, 'gpt-4o', legacy)], source);
  if (runs.length === 1) return [];
  if (source === archive) archivedRuns.set(id, runs);
  return runs;
}
