import { collection, getDocs, query, where } from 'firebase/firestore';
import { AdditionDocument, loadAdditions } from '../../shared/additions';
import { SubjectKind, topicIcon } from '../../shared/icons';
import { colorFor, topicLabel, withdrawnTopics } from '../../shared/palette';
import { profileSlug } from '../../shared/profile-slugs';
import { median, ProfileSubject } from '../../shared/profile-scores';
import { loadThingIndex, Thing, thingDatabase, timestamp } from '../../shared/thing-index';
import { archivedThingRuns } from '../../shared/thing-frontier';
import { FIRST_YEAR, LAST_YEAR, seriesFor } from '../../shared/trends';
import { withTimeout } from '../../shared/with-timeout';
import { loadRegistry, peopleDocuments } from '../people/people-data';
import { extendPeople, loadScores, skillMean } from '../people/people-scores';
import { PEOPLE_DEFAULTS, PEOPLE_TRAITS } from '../people/people-traits';
import { average, extendPlaces, loadPlaces } from '../places/places-data';
import { PLACE_DEFAULTS, placeTraits } from '../places/places-traits';

export interface HomeCard {
  id: string;
  slug?: string;
  kind: SubjectKind;
  title: string;
  inlineName?: string;
  icon?: string;
  color: string;
  meta: string;
  modifiedMs: number;
  comparisonId?: string;
  // Things use annual relevance (0–1). Profiles show the six default axes (1–100).
  values: number[];
  medians?: number[];
}

export type HomeArchive = RankedArchive | { kind: 'things'; cards: HomeCard[]; measures: string[] };

export interface RankedArchive {
  kind: 'people' | 'places';
  cards: HomeCard[];
  measures: string[];
  score: (card: HomeCard, index: number) => number | undefined;
}

export function routeFor(card: HomeCard) {
  if (card.kind === 'things') return ['/things', card.id];
  return ['/' + card.kind, card.slug ?? profileSlug({ id: card.id, name: card.title })];
}

// Like the detail pages, fall back to the bundled roster if Firestore is offline.
async function live<T>(request: Promise<T>, fallback: T): Promise<T> {
  try {
    return await withTimeout(request, 4000);
  } catch {
    return fallback;
  }
}

function profiles(
  kind: 'people' | 'places', subjects: ProfileSubject[], docs: AdditionDocument[],
  measures: string[], width: number, score: RankedArchive['score'],
): RankedArchive {
  const additions = new Map(docs.map(d => [d.id, d.data]));
  const cards: HomeCard[] = [];
  for (const subject of subjects) {
    const { id, name, country, iconSvg } = subject;
    const addition = additions.get(id);
    const partner = addition?.['comparisonId'];
    const card: HomeCard = {
      kind, id, slug: profileSlug(subject), title: name, color: colorFor(id), icon: iconSvg,
      meta: kind === 'people' ? 'Person · ' + measures.length + ' skills' : 'Place · ' + country,
      modifiedMs: timestamp(addition?.['insert_time']),
      comparisonId: typeof partner === 'string' ? partner : undefined,
      values: [],
    };
    for (let i = 0; i < width; i++) {
      const value = score(card, i);
      if (value !== undefined && Number.isFinite(value)) card.values.push(value);
    }
    if (card.values.length === width) cards.push(card);
  }
  if (kind === 'places' && cards.length) {
    const medians = cards[0].values.map((_, i) => median(cards.map(c => c.values[i])));
    for (const card of cards) card.medians = medians;
  }
  return { kind, cards, measures, score };
}

export async function homePeople(): Promise<RankedArchive> {
  const [registry, base, daily] = await Promise.all([
    loadRegistry(), loadScores(), live(loadAdditions('people'), []),
  ]);
  const docs = peopleDocuments(registry, daily);
  const { people, scores } = extendPeople(registry.people, base, docs);
  return profiles('people', people, docs, PEOPLE_TRAITS.map(t => t.label), PEOPLE_DEFAULTS.length,
    (card, index) => skillMean(scores, card.id, PEOPLE_TRAITS[index].key, []));
}

export async function homePlaces(): Promise<RankedArchive> {
  const [base, docs] = await Promise.all([loadPlaces(), live(loadAdditions('places'), [])]);
  const archive = extendPlaces(base, docs);
  const traits = placeTraits(archive.questions);
  return profiles('places', archive.places, docs, traits.map(t => t.label), PLACE_DEFAULTS.length,
    (card, index) => {
      const runs: number[][] = [];
      for (const m of archive.models) runs.push(...(m.scores[card.id] ?? []));
      return runs.length ? average(runs, traits[index].index) : undefined;
    });
}

const years = Array.from({ length: LAST_YEAR - FIRST_YEAR + 1 }, (_, i) => FIRST_YEAR + i);
function complete(values: unknown): values is number[] {
  return Array.isArray(values) && values.length === years.length
    && values.every(v => Number.isFinite(v) && v >= 0 && v <= 1);
}

async function withSeries(result: Thing[]): Promise<Thing[]> {
  // Read uncached daily series in batches. The static archive already has
  // complete model means for the backfill, including the GPT-4o history.
  const legacy = result.filter(t => !complete(t.values) && !archivedThingRuns(t.id).length);
  for (let i = 0; i < legacy.length; i += 30) {
    const group = legacy.slice(i, i + 30);
    const runs = await getDocs(query(collection(thingDatabase(), 'relevance'), where('topic', 'in', group.map(t => t.id))));
    const data = runs.docs.map(d => d.data());
    for (const thing of group) {
      const records = data.filter(record => record['topic'] === thing.id);
      if (years.every(year => records.some(r => r[year] !== undefined || (year === 2011 && r['20111'] !== undefined)))) {
        thing.values = seriesFor(records);
      }
    }
  }
  return result;
}

export function mergeThings(base: Thing[], updates: Thing[]): HomeArchive {
  const cards = new Map<string, HomeCard>();
  for (const item of [...base, ...updates]) {
    const { id, modifiedMs, displayName, inlineName, comparisonId } = item;
    const archived = archivedThingRuns(id);
    const values = archived.length ? seriesFor(archived) : item.values;
    if (withdrawnTopics.has(id) || !complete(values)) continue;
    cards.set(id, {
      kind: 'things', id, modifiedMs, values, comparisonId, color: colorFor(id),
      title: topicLabel(id, displayName), inlineName: inlineName ?? displayName,
      icon: topicIcon(id, item.icon), meta: 'Thing · ' + FIRST_YEAR + '–' + LAST_YEAR,
    });
  }
  return { kind: 'things', cards: Array.from(cards.values()), measures: [] };
}

export async function homeThings(): Promise<HomeArchive> {
  const { base, updates } = await loadThingIndex();
  return mergeThings(base, await live(updates.then(withSeries), []));
}
