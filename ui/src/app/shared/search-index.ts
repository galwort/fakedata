import { words } from './profile-slugs';
import type { SearchEntry } from './search-data';

interface SitePage {
  kind: 'page';
  slug: string;
  name: string;
}

const pages: SitePage[] = ['Home', 'People', 'Places', 'Things', 'About', 'Download'].map(name => ({
  kind: 'page', name, slug: name === 'Home' ? '' : name.toLowerCase(),
}));

export function searchIndex(entries: SearchEntry[]) {
  return [...entries, ...pages].map(entry => ({
    entry,
    path: entry.kind === 'page' ? '/' + entry.slug : '/' + entry.kind + '/' + entry.slug,
    name: words(entry.name),
    country: entry.kind === 'places' && entry.country ? words(entry.country) : '',
  }));
}

export type SearchHit = ReturnType<typeof searchIndex>[number];

// Normalize once per archive update, using the same spelling rules as profile URLs.
export function searchMatches(index: SearchHit[], query: string): SearchHit[] {
  const term = words(query);
  if (!term) return [];
  const parts = term.split('-');
  const groups: SearchHit[][] = [[], [], [], [], [], []];
  for (const hit of index) {
    const { name, country } = hit;
    if (name === term) groups[0].push(hit);
    else if (name.startsWith(term)) groups[1].push(hit);
    else if (name.includes('-' + term)) groups[2].push(hit);
    else if (parts.length > 1 && parts.every(part => name.includes(part))) groups[3].push(hit);
    else if (name.includes(term)) groups[4].push(hit);
    else if (country && parts.every(part => name.includes(part) || country.includes(part))) groups[5].push(hit);
  }
  const results: SearchHit[] = [];
  for (const group of groups) results.push(...group.sort((a, b) => a.name.localeCompare(b.name)));
  return results;
}
