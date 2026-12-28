import { legacyProfileId, profileSlug, withProfileSlugs } from './profile-slugs';

describe('Profile links', () => {
  it('preserves short names, folds accents and keeps apostrophes within words', () => {
    const examples = [
      ['Marie Curie', 'marie-curie'], ['V', 'v'], ['Łódź', 'lodz'], ['Đà Nẵng', 'da-nang'],
      ['Kâzım Karabekir', 'kazim-karabekir'], ['St. John’s', 'st-johns'], ['Nukuʻalofa', 'nukualofa'],
    ];
    for (const [name, slug] of examples) {
      expect(profileSlug({ name, id: '42' })).toBe(slug);
    }
    for (const name of ['6', 'Q23', '---']) {
      const slug = profileSlug({ name, id: 'Q1' });
      expect(slug).toBeTruthy();
      expect(legacyProfileId.test(slug)).toBeFalse();
    }
  });

  it('qualifies bundled namesakes and never changes their links for a later arrival', () => {
    const base = withProfileSlugs([
      { id: '1', name: 'Córdoba', country: 'Argentina' },
      { id: '2', name: 'Córdoba', country: 'Spain' },
      { id: '3', name: 'Paris', country: 'France' },
    ]);
    const added = withProfileSlugs([
      { id: '4', name: 'Paris', country: 'United States' },
      { id: '5', name: 'Paris', country: 'United States', admin: 'Tennessee' },
      { id: '6', name: 'Córdoba', country: 'Mexico' },
    ], base);
    expect(base.map(row => row.slug)).toEqual(['cordoba-argentina', 'cordoba-spain', 'paris']);
    expect(added.map(row => row.slug)).toEqual(['paris-united-states', 'paris-united-states-tennessee', 'cordoba-mexico']);
  });

  it('keeps the earlier person link when a different name folds to the same slug', () => {
    const added = withProfileSlugs([{ id: 'Q12', name: 'Jane Doe' }, { id: 'Q8', name: 'Jane Doé' }], []);
    expect(added.map(row => row.slug)).toEqual(['jane-doe', 'jane-doe-q8']);
  });
});
