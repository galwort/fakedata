import { getApp, getApps, initializeApp } from 'firebase/app';
import { collection, getDocs, getFirestore } from 'firebase/firestore';
import { environment } from 'src/environments/environment';
import { iconSvg } from './icons';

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
const pending = new Map<Archive, Promise<AdditionDocument[]>>();

// Share one collection read across list, route title and profiles. The bundled
// archives render independently, even if Firestore is slow or unavailable.
export function loadAdditions(kind: Archive): Promise<AdditionDocument[]> {
  const cached = pending.get(kind);
  if (cached) return cached;
  const request = readCollection(kind).catch(() => []);
  pending.set(kind, request);
  return request;
}

async function readCollection(kind: Archive): Promise<AdditionDocument[]> {
  const app = getApps().length ? getApp() : initializeApp(environment.firebase);
  const snapshot = await getDocs(collection(getFirestore(app), kind));
  return snapshot.docs.map(doc => ({ id: doc.id, data: doc.data() }));
}

// A link to an unpublished ID should still finish resolving offline.
export async function findAddition(kind: Archive, id: string): Promise<AdditionDocument | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const docs = await Promise.race([
      loadAdditions(kind),
      new Promise<AdditionDocument[]>(resolve => { timer = setTimeout(() => resolve([]), 4000); }),
    ]);
    return docs.find(doc => doc.id === id);
  } finally {
    clearTimeout(timer);
  }
}

export function parseAddition(kind: Archive, doc: AdditionDocument, width: number): Addition | undefined {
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
  for (const [model, values] of Object.entries(raw)) {
    if ((model !== primary && model !== secondary) || !Array.isArray(values) || values.length !== 3 * width) return undefined;
    for (const value of values) {
      if (!Number.isInteger(value) || value < 1 || value > 100) return undefined;
    }
    scores[model] = [0, 1, 2].map(run => values.slice(run * width, (run + 1) * width));
  }
  if (!scores[primary]) return undefined;
  return { id, name: name.trim(), source, iconSvg: svg, scores };
}
