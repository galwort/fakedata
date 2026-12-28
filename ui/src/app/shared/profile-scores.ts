import { Section, Trait } from './profile-filters';
import { MIN_MATCH, pearson } from './trends';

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

// Compare the full profiles once per model selection. A small set of visible
// axes can give a misleadingly high correlation, even for very different profiles.
export function compareProfile(data: ProfileData, selected: string[]): Comparison {
  const keys = data.traits.map(t => t.key);
  const own = data.values(data.current.id, keys, selected);
  const reference = complete(own, keys.length) ? own : null;
  const candidates: Candidate[] = [];

  // Each subject has one vote per axis, including the current subject. Never
  // pool individual runs or treat scores missing from a provider as zero.
  const populations = keys.map((): number[] => []);
  for (const subject of data.subjects) {
    const self = subject.id === data.current.id;
    const values = self ? own : data.values(subject.id, keys, selected);
    values.forEach((value, i) => {
      if (value !== undefined && Number.isFinite(value)) populations[i].push(value);
    });
    if (!self && reference && complete(values, keys.length)) {
      const r = pearson(reference, values);
      if (r !== null && r >= MIN_MATCH) candidates.push({ subject, r, values });
    }
  }
  const axes: Axis[] = [];
  own.forEach((value, i) => {
    if (value !== undefined && Number.isFinite(value)) {
      axes.push({ ...data.traits[i], value, median: median(populations[i]) });
    }
  });
  candidates.sort((a, b) => Math.abs(a.r - b.r) > 1e-10 ? b.r - a.r
    : a.subject.name.localeCompare(b.subject.name) || a.subject.id.localeCompare(b.subject.id));
  const matches = candidates.slice(0, 3).map(({ subject, r, values }) => ({
    subject, r, axes: axes.map((axis, i) => ({ ...axis, value: values[i] })),
  }));
  return { axes, matches };
}

export function visibleComparison(full: Comparison, keys: readonly string[]): Comparison {
  const visible = (axis: Axis) => keys.includes(axis.key);
  const axes = full.axes.filter(visible);
  const matches = axes.length ? full.matches.map(m => ({ ...m, axes: m.axes.filter(visible) })) : [];
  return { axes, matches };
}
