import wikidata from '../../../assets/people/descriptions.json';
import { parsePersonAddition, RUBRICS } from './people-data';
import { additionalScores } from './people-scores';
import { personProfile } from './person.page';

describe('People profile subtitle', () => {
  const snapshot: Readonly<Record<string, string>> = wikidata;
  const model = 'gpt-6.2-astra';

  function addition(id: string, description: unknown) {
    return parsePersonAddition({
      id, data: {
        id, description, name: 'Example person', source: 'https://www.wikidata.org/wiki/' + id,
        icon_model: 'gpt-6.1-terra', icon_svg: '<svg xmlns="http://www.w3.org/2000/svg"><circle r="2"/></svg>',
        scores: { [model]: Array(RUBRICS.length * 3).fill(75) },
      },
    })!;
  }

  it('shows the source text in the same header field as Places, keyed by either ID format', () => {
    for (const id of ['6', 'Q41421']) {
      const person = { id, name: 'Example', source: '' };
      const profile = personProfile(person, [person], additionalScores([]));
      expect(profile.region).toBeTruthy();
      expect(profile.region).toBe(snapshot[id]);
    }
  });

  it('prefers a description on the daily document and falls back for older documents', () => {
    for (const description of ['  American basketball player  ', undefined]) {
      const person = addition('Q41421', description);
      const profile = personProfile(person, [person], additionalScores([person]));
      expect(profile.region).toBe(description?.trim() ?? snapshot[person.id]);
    }
  });

  it('leaves the line out without affecting scores if no description is available', () => {
    for (const description of [null, '  ', 17, { text: 'unexpected' }]) {
      const person = addition('Q9999999999', description);
      const profile = personProfile(person, [person], additionalScores([person]));
      expect(profile.region).toBeUndefined();
      expect(profile.values(person.id, ['charisma'], [])).toEqual([75]);
    }
  });
});
