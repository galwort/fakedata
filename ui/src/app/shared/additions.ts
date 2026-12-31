import { getApp, getApps, initializeApp } from 'firebase/app';
import { collection, getDocs, getFirestore } from 'firebase/firestore';
import { environment } from 'src/environments/environment';
import backfill from '../../assets/profile-frontier.json';
import { iconSvg } from './icons';
import { withTimeout } from './with-timeout';

type Archive = 'people' | 'places';
export interface AdditionDocument { id: string; data: Record<string, unknown>; }
export interface Addition {
  id: string;
  name: string;
  source: string;
  iconSvg: string;
  scores: Record<string, number[][]>;
}

const primary = 'gpt-6.2-astra';
const secondary = 'claude-fable-5-2';
const missingCards: Record<Archive, Record<string, { name: string; keys: string[]; values: number[] }>> = backfill;
const pending = new Map<Archive, Promise<AdditionDocument[]>>();

// Share one collection read across list, route title and profiles. The bundled
// archives render independently, even if Firestore is slow or unavailable.
export function loadAdditions(kind: Archive): Promise<AdditionDocument[]> {
  // Optional additions must never hide an already usable local archive.
  return additions(kind).catch(() => []);
}

export function additions(kind: Archive): Promise<AdditionDocument[]> {
  const cached = pending.get(kind);
  if (cached) return cached;
  const request = withTimeout(readCollection(kind)).catch(error => {
    pending.delete(kind);
    throw error;
  });
  pending.set(kind, request);
  return request;
}

async function readCollection(kind: Archive): Promise<AdditionDocument[]> {
  const app = getApps().length ? getApp() : initializeApp(environment.firebase);
  const snapshot = await getDocs(collection(getFirestore(app), kind));
  if (snapshot.metadata.fromCache && snapshot.empty) throw new Error('Daily archive unavailable');
  return mergeAdditions([], snapshot.docs.map(doc => ({ id: doc.id, data: doc.data() })));
}

// Keep namesake routes in publication order. If a supplemental record has
// since been published to Firestore, its live version is authoritative.
export function mergeAdditions(bundled: AdditionDocument[], live: AdditionDocument[]): AdditionDocument[] {
  const byId = new Map([...bundled, ...live].map(doc => [doc.id, doc]));
  const time = (doc: AdditionDocument) =>
    (doc.data['insert_time'] as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
  return [...byId.values()]
    .sort((a, b) => time(a) - time(b) || a.id.localeCompare(b.id));
}

export function parseAddition(
  kind: Archive, doc: AdditionDocument, width: number, keys?: readonly string[]
): Addition | undefined {
  const { id, data } = doc;
  if (typeof id !== 'string' || !data || typeof data !== 'object') return undefined;
  const source = kind === 'people' ? 'https://www.wikidata.org/wiki/' + id : 'https://www.geonames.org/' + id;
  const validId = kind === 'people' ? /^Q[1-9]\d*$/ : /^[1-9]\d*$/;
  if (!validId.test(id) || data['id'] !== id || (data['source'] !== source && data['source'] !== source + '/')) {
    return undefined;
  }
  const name = data['name'];
  const svg = iconSvg(data['icon_svg']);
  const raw = data['scores'];
  if (typeof name !== 'string' || !name.trim() || !svg || data['icon_model'] !== 'gpt-6.1-terra'
    || !raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;

  const scores: Addition['scores'] = {};
  // The first ten daily documents predate dual scoring. Match the immutable
  // source ID, name and rubric width. A complete live record takes priority.
  const supplement = missingCards[kind][id];
  const matches = supplement?.name === name && keys?.length === width && supplement.keys.length === width
    && keys.every((key, index) => supplement.keys[index] === key);
  const cards = matches && !(secondary in raw) ? { ...raw, [secondary]: supplement.values } : raw;
  for (const [model, values] of Object.entries(cards)) {
    if ((model !== primary && model !== secondary) || !Array.isArray(values) || values.length !== 3 * width) return undefined;
    for (const value of values) {
      if (!Number.isInteger(value) || value < 1 || value > 100) return undefined;
    }
    scores[model] = [0, 1, 2].map(run => values.slice(run * width, (run + 1) * width));
  }
  if (!scores[primary]) return undefined;
  return { id, name: name.trim(), source, iconSvg: svg, scores };
}
