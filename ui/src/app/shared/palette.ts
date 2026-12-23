// The classic FiveThirtyEight chart palette.
export const PALETTE = [
  '#008fd5', // blue
  '#fc4f30', // red
  '#e5ae38', // gold
  '#6d904f', // green
  '#810f7c', // purple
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
  ['nigeria', 'Nigeria'],
  ['pakistan', 'Pakistan'],
  ['republican', 'Republican'],
  ['russia', 'Russia'],
  ['self-driving-cars', 'self-driving cars'],
  ['sportsrivalries', 'sports rivalries'],
  ['super-bowl', 'Super Bowl'],
  ['tv', 'TV'],
  ['walmart', 'Walmart'],
  ['wellbeing', 'well-being'],
]);

export function topicTitle(id: string): string {
  const slug = id.replace(/[-_\s]+/g, '-');
  return labels.get(slug) ?? slug.replace(/-/g, ' ');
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
