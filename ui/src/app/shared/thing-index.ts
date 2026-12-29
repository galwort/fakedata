import { getApp, getApps, initializeApp } from 'firebase/app';
import { collection, getDocs, getFirestore, query, where } from 'firebase/firestore';
import { environment } from 'src/environments/environment';
import { withdrawnTopics } from './palette';
import { withTimeout } from './with-timeout';

export interface Thing {
  id: string;
  modifiedMs: number;
  values?: number[];
  icon?: string;
  displayName?: string;
  inlineName?: string;
  comparisonId?: string;
}

export function timestamp(value: unknown) {
  return (value as { toMillis?: () => number } | null)?.toMillis?.() ?? 0;
}

export function thingDatabase() {
  const app = getApps().length ? getApp() : initializeApp(environment.firebase);
  return getFirestore(app);
}

async function changes(base: Thing[]): Promise<Thing[]> {
  const db = thingDatabase();
  const cursor = base.reduce((last, t) => Math.max(last, t.modifiedMs), 0);
  const updated = await getDocs(query(collection(db, 'topics'), where('modified_time', '>=', new Date(cursor))));
  const result: Thing[] = [];
  for (const doc of updated.docs) {
    const data = doc.data();
    if (withdrawnTopics.has(doc.id) || !data['runs']) continue;
    const modifiedMs = timestamp(data['modified_time']);
    if (base.some(row => row.id === doc.id && row.modifiedMs === Math.floor(modifiedMs))) continue;
    result.push({
      id: doc.id, modifiedMs, values: data['homeSeries'], icon: data['icon_svg'],
      displayName: data['displayName'], inlineName: data['inlineName'], comparisonId: data['comparisonId'],
    });
  }
  if (!base.length && !result.length) throw new Error('Things unavailable');
  return result;
}

// Share one metadata read between the homepage and header search. The
// bundled snapshot is ready to use before the daily changes arrive.
interface ThingIndex { base: Thing[]; updates: Promise<Thing[]>; }
let pendingIndex: Promise<ThingIndex> | undefined;

async function readIndex(): Promise<ThingIndex> {
  const base = await withTimeout(fetch('assets/home-things.json').then(async response => {
    if (!response.ok) throw new Error('Things snapshot unavailable');
    const rows: Thing[] = await response.json();
    if (!Array.isArray(rows) || !rows.length) throw new Error('Invalid Things snapshot');
    return rows;
  })).catch(() => []);
  const updates = withTimeout(changes(base), 4000).catch(() => {
    pendingIndex = undefined;
    return [];
  });
  return { base, updates };
}

export function loadThingIndex(): Promise<ThingIndex> {
  return pendingIndex ??= readIndex();
}
