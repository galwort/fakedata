// Scores, artwork and comparisons keep their source IDs. Only the last URL
// segment is derived from the name. Reserve numeric and Wikidata IDs for old links.
export const legacyProfileId = /^q?\d+$/i;

interface Subject {
  id: string;
  name: string;
  slug?: string;
  country?: string;
  admin?: string;
}

export function words(name: string) {
  return name.normalize('NFKD').toLowerCase()
    .replace(/\p{M}/gu, '').replace(/[’'ʻ]/g, '')
    .replace(/ł/g, 'l').replace(/ø/g, 'o').replace(/ı/g, 'i').replace(/đ/g, 'd').replace(/ß/g, 'ss')
    .replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
}

export function profileSlug(subject: Subject): string {
  if (subject.slug) return subject.slug;
  const name = words(subject.name);
  return name && !legacyProfileId.test(name) ? name : 'profile-' + (name || subject.id.toLowerCase());
}

// Qualify every namesake in the original roster. New records arrive in
// publication order and only the newcomer needs a suffix, so a new subject
// cannot take over an existing URL or rename an earlier daily addition.
export function withProfileSlugs<T extends Subject>(rows: T[], published?: Subject[]) {
  const used = new Set<string>();
  if (published) {
    for (const row of published) {
      used.add(profileSlug(row));
      used.add(words(row.name));
    }
  } else {
    const seen = new Set<string>();
    for (const row of rows) {
      const name = profileSlug(row);
      if (seen.has(name)) used.add(name);
      seen.add(name);
    }
  }
  return rows.map(row => {
    let slug = profileSlug(row);
    if (used.has(slug) && row.country) slug += '-' + words(row.country);
    if (used.has(slug) && row.admin) slug += '-' + words(row.admin);
    if (used.has(slug)) slug += '-' + row.id.toLowerCase();
    while (used.has(slug)) slug += '-2';
    used.add(slug);
    return { ...row, slug };
  });
}
