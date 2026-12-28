import { FIRST_YEAR, LAST_YEAR } from '../../shared/trends';
import catalogue from './comparisons.json';
import { HomeArchive, HomeCard, RankedArchive } from './home-data';

export interface Pair {
  first: HomeCard;
  second: HomeCard;
  measures: string[];
  year?: number;
}

export interface Ranking {
  archive: RankedArchive;
  best: boolean;
  index: number;
  rows: { card: HomeCard; score: number; rank: number }[];
}

// Resolve both IDs within the same archive. A removed, offline or not-yet-scored
// entry must never produce a blank chart or link to another kind of subject.
export function comparisons(archives: HomeArchive[]): Pair[] {
  const pairs: Pair[] = [];
  for (const { kind, cards, measures } of archives) {
    const index = new Map(cards.map(c => [c.id, c]));
    const seen = new Set<string>();
    function add(a: string, b: string, year?: number) {
      const key = [a, b].sort().join('/');
      const first = index.get(a);
      const second = index.get(b);
      if (!first || !second || a === b || seen.has(key)) return;
      seen.add(key);
      pairs.push({ first, second, measures, year });
    }
    if (kind === 'things') {
      for (const [a, b, year] of catalogue.things) add(String(a), String(b), Number(year));
    } else {
      for (const [a, b] of catalogue[kind]) add(a, b);
    }
    for (const card of cards) {
      if (typeof card.comparisonId === 'string') add(card.id, card.comparisonId);
    }
  }
  return pairs;
}

export function sample<T>(items: T[], previous?: T): T {
  const pool = previous && items.length > 1 ? items.filter(item => item !== previous) : items;
  return pool[Math.floor(Math.random() * pool.length)];
}

export function ranking(archive: RankedArchive, best: boolean, index: number): Ranking {
  const rows: Ranking['rows'] = [];
  for (const card of archive.cards) {
    const score = archive.score(card, index);
    // Remove just floating-point noise so that identical averages share a rank.
    if (score !== undefined && Number.isFinite(score)) rows.push({ card, score: +score.toFixed(8), rank: 0 });
  }
  rows.sort((a, b) => (best ? b.score - a.score : a.score - b.score)
    || a.card.title.localeCompare(b.card.title) || a.card.id.localeCompare(b.card.id));
  const top = rows.slice(0, 5);
  top.forEach((item, i) => {
    item.rank = i > 0 && item.score === top[i - 1].score ? top[i - 1].rank : i + 1;
  });
  return { archive, best, index, rows: top };
}

export function randomRanking(archives: RankedArchive[], previous?: Ranking) {
  // Sample the archive separately so a long list of skills doesn't crowd out Places.
  const archive = sample(archives);
  const best = Math.random() < .5;
  let index = Math.floor(Math.random() * archive.measures.length);
  if (archive === previous?.archive && best === previous.best && index === previous.index) {
    index = (index + 1) % archive.measures.length;
  }
  return ranking(archive, best, index);
}

// A daily pair has no editorial date. Prefer a change of lead, then the
// year when the gap moved furthest from where it began.
function highlight(a: number[], b: number[]) {
  const gaps = a.map((v, i) => v - b[i]);
  let choice = 0;
  let distance = 0;
  for (let i = 1; i < gaps.length; i++) {
    if (gaps[0] && gaps[i] * gaps[0] <= 0) return i;
    const change = Math.abs(gaps[i] - gaps[0]);
    if (change > distance) {
      choice = i;
      distance = change;
    }
  }
  return choice;
}

export function trendStory({ first, second, year }: Pair) {
  const a = first.values.map(v => Math.round(v * 100));
  const b = second.values.map(v => Math.round(v * 100));
  const i = year === undefined ? highlight(a, b) : year - FIRST_YEAR;
  const date = i + FIRST_YEAR;
  const gap = Math.abs(a[i] - b[i]);
  const start = Math.abs(a[0] - b[0]);
  const leader = a[i] > b[i] ? first : second;
  let caption: string;
  if (a[i] === b[i]) {
    caption = 'Both scored ' + a[i] + '% for relevance in ' + date + '.';
  } else if (date === LAST_YEAR && !start) {
    caption = 'Tied in ' + FIRST_YEAR + ', the two finished ' + gap + ' points apart in ' + date + '.';
  } else if (date === LAST_YEAR && (a[i] - b[i]) * (a[0] - b[0]) >= 0 && start !== gap) {
    caption = 'The gap ' + (gap < start ? 'narrowed' : 'grew') + ' from ' + start +
      ' points in ' + FIRST_YEAR + ' to ' + gap + ' in ' + date + '.';
  } else {
    const change = i > 0 && (a[i] - b[i]) * (a[i - 1] - b[i - 1]) < 0;
    caption = leader.title + (change ? ' took the lead in ' : ' led in ') + date +
      ', ' + Math.max(a[i], b[i]) + '% to ' + Math.min(a[i], b[i]) + '%.';
  }
  return { a, b, index: i, caption };
}
