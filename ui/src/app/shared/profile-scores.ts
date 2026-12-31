import { Section, Trait } from './profile-filters';
import { MIN_MATCH, pearson } from './trends';

// One score has no variance. Two nonconstant scores always give ±1.
export const MIN_MATCH_TRAITS = 3;

export interface ProfileSubject {
  id: string;
  name: string;
  slug?: string;
  country?: string;
  iconSvg?: string;
}

export interface ProfileData {
  kind: Section;
  current: ProfileSubject;
  region?: string;
  subjects: readonly ProfileSubject[];
  models: string[];
  traits: Trait[];
  defaults: readonly string[];
  // One unrounded estimate per characteristic, using the archive's own averaging rules.
  values: (id: string, keys: string[], models: string[]) => (number | undefined)[];
}

export interface Axis extends Trait {
  value: number;
  median: number;
}

interface Candidate {
  subject: ProfileSubject;
  r: number;
  values: number[];
}

export interface Comparison {
  axes: Axis[];
  matches: { subject: ProfileSubject; r: number; axes: Axis[] }[];
}

export function median(numbers: number[]): number {
  numbers.sort((a, b) => a - b);
  const mid = Math.floor(numbers.length / 2);
  return numbers.length % 2 ? numbers[mid] : (numbers[mid - 1] + numbers[mid]) / 2;
}

function complete(values: (number | undefined)[], length: number): values is number[] {
  return values.length === length && values.every(v => Number.isFinite(v));
}

export function compareProfile(data: ProfileData, models: string[], selectedTraits: readonly string[]): Comparison {
  // The main chart defines the axes for every candidate, in published order.
  const traits = data.traits.filter(trait => selectedTraits.includes(trait.key));
  if (!traits.length) return { axes: [], matches: [] };
  const own = data.values(data.current.id, traits.map(t => t.key), models);
  const visible: (Trait & { value: number })[] = [];
  own.forEach((value, i) => {
    if (value !== undefined && Number.isFinite(value)) visible.push({ ...traits[i], value });
  });
  if (!visible.length) return { axes: [], matches: [] };
  const keys = visible.map(axis => axis.key);
  const reference = visible.map(axis => axis.value);
  const candidates: Candidate[] = [];

  // Each subject has one vote per axis, including the current subject. Never
  // pool individual runs or treat scores missing from a provider as zero.
  const populations = reference.map(value => [value]);
  for (const subject of data.subjects) {
    if (subject.id === data.current.id) continue;
    const values = data.values(subject.id, keys, models);
    values.forEach((value, i) => {
      if (value !== undefined && Number.isFinite(value)) populations[i].push(value);
    });
    if (keys.length >= MIN_MATCH_TRAITS && complete(values, keys.length)) {
      const r = pearson(reference, values);
      if (r !== null && r >= MIN_MATCH) candidates.push({ subject, r, values });
    }
  }
  const axes = visible.map((axis, i) => ({ ...axis, median: median(populations[i]) }));
  candidates.sort((a, b) => Math.abs(a.r - b.r) > 1e-10 ? b.r - a.r
    : a.subject.name.localeCompare(b.subject.name) || a.subject.id.localeCompare(b.subject.id));
  const matches = candidates.slice(0, 3).map(({ subject, r, values }) => ({
    subject, r, axes: axes.map((axis, i) => ({ ...axis, value: values[i] })),
  }));
  return { axes, matches };
}
