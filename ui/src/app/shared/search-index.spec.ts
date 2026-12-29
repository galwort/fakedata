import { SearchEntry } from './search-data';
import { searchIndex, searchMatches } from './search-index';

describe('Header search', () => {
  const entries: SearchEntry[] = [
    { kind: 'places', name: 'Córdoba', id: '1', slug: 'cordoba-spain', country: 'Spain' },
    { kind: 'places', name: 'Córdoba', id: '2', slug: 'cordoba-argentina', country: 'Argentina' },
    { kind: 'people', name: 'Óscar Córdoba', id: '1', slug: 'oscar-cordoba' },
    { kind: 'people', name: 'Irène Joliot-Curie', id: '3', slug: 'irene-joliot-curie' },
    { kind: 'things', name: 'Children’s welfare', id: 'children-s-welfare', slug: 'children-s-welfare' },
    { kind: 'things', name: 'Art', id: 'art', slug: 'art' },
    { kind: 'things', name: 'Art therapy', id: 'art-therapy', slug: 'art-therapy' },
    { kind: 'people', name: 'Arthur', id: '4', slug: 'arthur' },
    { kind: 'people', name: 'Barton', id: '5', slug: 'barton' },
    { kind: 'people', name: 'Bill Arthur', id: '6', slug: 'bill-arthur' },
  ];
  const index = searchIndex(entries);
  const find = (query: string) => searchMatches(index, query).map(hit => hit.path);

  it('keeps namesakes, routes to canonical slugs and can narrow by country', () => {
    expect(find('  CoRdObA  ')).toEqual(['/places/cordoba-spain', '/places/cordoba-argentina', '/people/oscar-cordoba']);
    expect(find('córdoba, spain')).toEqual(['/places/cordoba-spain']);
    expect(find('argentina')).toEqual(['/places/cordoba-argentina']);
  });

  it('matches the words in any order and ignores punctuation and accents', () => {
    expect(find('curie irene')).toEqual(['/people/irene-joliot-curie']);
    expect(find('joliot curie')).toEqual(['/people/irene-joliot-curie']);
    expect(find("children's welfare")).toEqual(['/things/children-s-welfare']);
    expect(find('childrens')).toEqual(['/things/children-s-welfare']);
    expect(find(' --- ')).toEqual([]);
  });

  it('puts exact names ahead of prefixes, word matches and internal matches', () => {
    expect(find('art')).toEqual(['/things/art', '/things/art-therapy', '/people/arthur', '/people/bill-arthur', '/people/barton']);
  });

  it('includes linkable site pages alongside subjects', () => {
    for (const page of ['People', 'Places', 'Things', 'About', 'Download']) {
      expect(find(page)[0]).toBe('/' + page.toLowerCase());
    }
    expect(find('Home')).toEqual(['/']);
  });
});
