import withdrawals from '../../../../api/withdrawn_topics.json';

// The classic FiveThirtyEight chart palette.
export const PALETTE = [
  'var(--fd-blue)', // blue
  'var(--fd-red)', // red
  'var(--fd-gold)', // gold
  'var(--fd-green)', // green
  'var(--fd-purple)', // purple
];

// Keep Firestore IDs stable for links, score history and colors. These labels
// are also used mid-sentence, where CSS title casing can't fix the spelling.
const labels = new Map([
  ['ai', 'AI'],
  ['amazon', 'Amazon'],
  ['america', 'America'],
  ['american-football', 'American football'],
  ['apple', 'Apple'],
  ['bangladesh', 'Bangladesh'],
  ['brazil', 'Brazil'],
  ['britain', 'Britain'],
  ['british-monarchy', 'British monarchy'],
  ['children-s-welfare', 'children’s welfare'],
  ['canada', 'Canada'],
  ['china', 'China'],
  ['democrat', 'Democrat'],
  ['earth', 'Earth'],
  ['france', 'France'],
  ['germany', 'Germany'],
  ['google', 'Google'],
  ['india', 'India'],
  ['indonesia', 'Indonesia'],
  ['italy', 'Italy'],
  ['japan', 'Japan'],
  ['lgbtq-rights', 'LGBTQ rights'],
  ['meta', 'Meta'],
  ['mexico', 'Mexico'],
  ['microsoft', 'Microsoft'],
  ['nfl', 'NFL'],
  ['nigeria', 'Nigeria'],
  ['pakistan', 'Pakistan'],
  ['republican', 'Republican'],
  ['russia', 'Russia'],
  ['self-driving-cars', 'self-driving cars'],
  ['sportsrivalries', 'sports rivalries'],
  ['super-bowl', 'Super Bowl'],
  ['tv', 'TV'],
  ['us-china-relations', 'US–China relations'],
  ['us-cuba-relations', 'US-Cuba relations'],
  ['us-politics', 'US politics'],
  ['women-s-soccer', 'women’s soccer'],
  ['walmart', 'Walmart'],
  ['wellbeing', 'well-being'],
]);

// A withdrawn publication keeps its historic ID and score runs in Firestore.
// This editorial decision is independent of how new candidates are reviewed.
export const withdrawnTopics: ReadonlySet<string> = new Set(withdrawals);

export function topicTitle(id: string, displayName?: unknown): string {
  if (typeof displayName === 'string' && displayName.trim()) return displayName.trim();
  const slug = id.replace(/[-_\s]+/g, '-');
  return labels.get(slug) ?? slug.replace(/-/g, ' ');
}

// A tab completes the same sentence as the home banner. Remember the inline
// spelling for back navigation, when Ionic can reuse a page without fetching it.
const inlineNames = new Map<string, string>();
export function thingTabTitle(id: string, inlineName?: unknown): string {
  if (typeof inlineName === 'string' && inlineName.trim()) inlineNames.set(id, inlineName.trim());
  return 'data on ' + topicTitle(id, inlineNames.get(id));
}

// Standalone headings on Things and The Latest use sentence case. Keep
// mixed-case openings such as iPhone and eBay, and leave later words alone.
export function topicHeading(id: string, displayName?: unknown): string {
  return topicTitle(id, displayName).replace(/^\p{Ll}(?!\p{Lu})/u, letter => letter.toUpperCase());
}

// Search and featured comparisons retain the supplied spelling when available.
export function topicLabel(id: string, displayName?: unknown): string {
  return typeof displayName === 'string' && displayName.trim() ? displayName.trim() : topicHeading(id);
}

// Deterministic color per topic, so a topic looks the same everywhere.
export function colorFor(key: string): string {
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash << 5) - hash + key.charCodeAt(i);
    hash |= 0;
  }
  return PALETTE[Math.abs(hash) % PALETTE.length];
}
