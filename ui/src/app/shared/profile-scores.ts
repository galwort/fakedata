import { Section, Trait } from './profile-filters';

export interface ProfileSubject {
  id: string;
  name: string;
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
  gap: number;
  values: number[];
}

export interface Comparison {
  axes: Axis[];
  count: number;
  matches: { subject: ProfileSubject; gap: number; axes: Axis[] }[];
}

export function median(numbers: number[]): number {
  numbers.sort((a, b) => a - b);
  const mid = Math.floor(numbers.length / 2);
  return numbers.length % 2 ? numbers[mid] : (numbers[mid - 1] + numbers[mid]) / 2;
}

export function compareProfile(data: ProfileData, keys: string[], selected: string[]): Comparison {
  const wanted = data.traits.filter(trait => keys.includes(trait.key));
  const own = data.values(data.current.id, wanted.map(t => t.key), selected);
  const axes: Axis[] = [];
  wanted.forEach((trait, i) => {
    const value = own[i];
    if (value !== undefined) {
      axes.push({ ...trait, value, median: 0 });
    }
  });
  if (!axes.length) return { axes, count: 0, matches: [] };
  const candidates: Candidate[] = [];

  // Each subject has one vote per axis, including the current subject. Never
  // pool individual runs or treat scores missing from a provider as zero.
  const populations = axes.map(axis => [axis.value]);
  const active = axes.map(axis => axis.key);
  for (const subject of data.subjects) {
    if (subject.id === data.current.id) continue;
    const values = data.values(subject.id, active, selected);
    let difference = 0;
    for (let i = 0; i < axes.length; i++) {
      const value = values[i];
      if (value === undefined) continue;
      populations[i].push(value);
      difference += Math.abs(value - axes[i].value);
    }
    if (values.length === active.length && values.every((v): v is number => v !== undefined)) {
      candidates.push({ subject, gap: difference / active.length, values });
    }
  }
  axes.forEach((axis, i) => axis.median = median(populations[i]));
  // Ignore floating point noise in mathematically identical distances.
  candidates.sort((a, b) => Math.abs(a.gap - b.gap) > 1e-10 ? a.gap - b.gap
    : a.subject.name.localeCompare(b.subject.name) || a.subject.id.localeCompare(b.subject.id));
  // Use the same axis order, archive medians and scores used to rank the matches.
  const matches = candidates.slice(0, 3).map(({ subject, gap, values }) => ({
    subject, gap, axes: axes.map((axis, i) => ({ ...axis, value: values[i] })),
  }));
  return { axes, count: candidates.length + 1, matches };
}
