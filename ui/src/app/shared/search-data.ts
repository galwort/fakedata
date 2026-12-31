import { loadRegistry, peopleDocuments, Person, personAdditions } from '../pages/people/people-data';
import { extendPlaces, loadPlaces, Place } from '../pages/places/places-data';
import { loadAdditions } from './additions';
import { SubjectKind, topicIcon } from './icons';
import { topicLabel, withdrawnTopics } from './palette';
import { profileSlug } from './profile-slugs';
import { loadThingIndex, Thing } from './thing-index';
import { withTimeout } from './with-timeout';

export interface SearchEntry {
  kind: SubjectKind;
  id: string;
  name: string;
  slug: string;
  country?: string;
  iconSvg?: string;
}

function profile(kind: 'people' | 'places', row: Person | Place): SearchEntry {
  return {
    kind, id: row.id, name: row.name, slug: profileSlug(row),
    country: 'country' in row ? row.country : undefined, iconSvg: row.iconSvg,
  };
}

function topics(rows: Thing[]): SearchEntry[] {
  return rows.filter(t => !withdrawnTopics.has(t.id)).map(({ id, displayName, icon }) => ({
    kind: 'things', id, name: topicLabel(id, displayName), slug: id, iconSvg: topicIcon(id, icon),
  }));
}

// Publish the local rosters independently of daily changes. Only the name
// registry is needed for People. Places stores its roster in the archive.
export async function loadSearchEntries(
  publish: (entries: SearchEntry[]) => void,
  sources = { loadRegistry, loadPlaces, loadAdditions, loadThingIndex },
): Promise<void> {
  const entries = new Map<string, SearchEntry>();
  const add = (rows: SearchEntry[]) => {
    if (!rows.length) return;
    for (const row of rows) entries.set(row.kind + '/' + row.id, row);
    publish([...entries.values()]);
  };
  const daily = (kind: 'people' | 'places') => withTimeout(sources.loadAdditions(kind), 4000).catch(() => []);
  const people = daily('people');
  const places = daily('places');
  const requests = [
    sources.loadRegistry().then(async registry => {
      const bundled = personAdditions(registry.people, peopleDocuments(registry));
      add([...registry.people, ...bundled].map(row => profile('people', row)));
      const updates = await people;
      if (updates.length) {
        const docs = peopleDocuments(registry, updates);
        add(personAdditions(registry.people, docs).map(row => profile('people', row)));
      }
    }),
    sources.loadPlaces().then(async base => {
      add(base.places.map(row => profile('places', row)));
      const extended = extendPlaces(base, await places);
      add(extended.places.slice(base.places.length).map(row => profile('places', row)));
    }),
    sources.loadThingIndex().then(async ({ base, updates }) => {
      add(topics(base));
      const changes = await updates;
      add(topics(changes));
      if (!base.length && !changes.length) throw new Error('Things unavailable');
    }),
  ];
  // A missing archive should offer a retry without discarding usable results
  // or allowing a late response to overwrite a subsequent attempt.
  const errors: unknown[] = [];
  await Promise.all(requests.map(request => request.catch(error => errors.push(error))));
  if (errors.length) throw errors[0];
}
