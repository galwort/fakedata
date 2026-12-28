import { profileSlug } from '../../shared/profile-slugs';
import { colorFor, topicTitle } from '../../shared/palette';

interface Subject {
  id: string;
  slug?: string;
  name: string;
}

export interface Headline {
  route: '/people' | '/places' | '/things';
  slug: string;
  title: string;
  color: string;
}

// Partial Fisher–Yates shuffle. Never reorder the cached archive or Latest cards.
function sample<T>(source: readonly T[], count: number): T[] {
  const pool = [...source];
  const size = Math.min(count, pool.length);
  for (let i = 0; i < size; i++) {
    const j = i + Math.floor(Math.random() * (pool.length - i));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, size);
}

export function buildRotation(
  things: readonly { id: string; inlineName?: string }[],
  people: readonly Subject[],
  places: readonly Subject[],
  limit: number,
): Headline[] {
  const count = Math.min(things.length || limit, limit);
  const profiles = (route: '/people' | '/places', subjects: readonly Subject[]): Headline[] =>
    sample(subjects, count).map(subject => ({
      route, slug: profileSlug(subject), title: subject.name, color: colorFor(subject.id),
    }));
  // The link completes "Data on …". Legacy topics already have sentence
  // labels in the catalog, while new topics supply their own spelling.
  const topics = sample(things, count).map(({ id, inlineName }): Headline =>
    ({ route: '/things', slug: id, title: topicTitle(id, inlineName), color: colorFor(id) }));

  // Pick a random starting order, then give every available archive one turn
  // per round. The largest collection shouldn't crowd the others out.
  const groups = sample([topics, profiles('/people', people), profiles('/places', places)], 3);
  const result: Headline[] = [];
  for (let i = 0; i < count; i++) {
    for (const group of groups) {
      if (group[i]) result.push(group[i]);
    }
  }
  return result;
}
