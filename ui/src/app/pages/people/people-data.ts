export interface Award {
  year: number;
  field: string;
  portion: string | null;
  source: string;
}

export interface Person {
  id: string;
  name: string;
  awards: Award[];
}

export interface Registry {
  source: string;
  retrieved: string;
  registryEntries: number;
  people: Person[];
}

export const FACTS = [
  { key: 'awardCount', label: 'Awards', definition: 'Recorded Nobel prizes, not other awards.' },
  { key: 'firstYear', label: 'First award year', definition: 'Earliest year in the Nobel Prize record.' },
  { key: 'latestYear', label: 'Latest award year', definition: 'Most recent year in the Nobel Prize record.' },
  { key: 'fieldCount', label: 'Prize fields', definition: 'Number of distinct Nobel Prize categories.' },
  { key: 'yearSpan', label: 'Years between awards', definition: 'The difference between first and most recent Nobel award years. Zero for one award.' },
  { key: 'awardShare', label: 'Average prize share', definition: 'Mean fraction of the prize awarded across recorded awards, expressed as a percentage.' },
] as const;

type FactKey = typeof FACTS[number]['key'];

export const RUBRICS = [
  ['charisma', 'Charisma', 'Pull created by the speaker’s words and point of view. Text alone cannot measure stage presence.'],
  ['humor', 'Humor', 'How intentionally and effectively the sample uses wit or comic contrast.'],
  ['clarity', 'Clarity', 'How easily the intended audience can follow the main idea.'],
  ['storytelling', 'Storytelling', 'How well events, stakes and resolution serve the message.'],
  ['imagery', 'Imagery', 'How effectively concrete sensory details carry meaning.'],
  ['specificity', 'Specificity', 'How deliberately concrete examples and details replace broad assertions.'],
  ['concision', 'Concision', 'How much of the sample earns its place, relative to its purpose and format.'],
  ['originality', 'Original framing', 'How unexpected and useful the central framing is, not whether the speaker invented the idea.'],
  ['reasoning', 'Reasoning', 'How clearly conclusions follow from the examples and premises presented.'],
  ['structure', 'Structure', 'How plainly sections build toward a coherent conclusion.'],
  ['analogies', 'Analogies', 'How well comparisons clarify rather than distort the target idea.'],
  ['audience', 'Audience awareness', 'How well the speaker makes choices suited to the audience and occasion.'],
  ['warmth', 'Warmth', 'How directly the sample expresses welcome or goodwill.'],
  ['candor', 'Candor', 'How openly the work names tradeoffs, uncertainty or mistakes.'],
  ['precision', 'Precision', 'How carefully wording distinguishes similar concepts.'],
  ['rhythm', 'Verbal rhythm', 'How well sentence length, repetition and cadence serve the text.'],
  ['persuasion', 'Persuasiveness', 'How effectively the argument makes its case to its intended audience.'],
  ['reframing', 'Reframing', 'How effectively the sample invites a different way to see a familiar question.'],
  ['curiosity', 'Visible curiosity', 'How often and well questions open a meaningful line of thought.'],
  ['counterpoints', 'Counterpoints', 'How fairly the sample engages credible competing views.'],
  ['emotional_range', 'Emotional range', 'How deftly distinct emotional registers are handled within the work.'],
  ['explanation', 'Explanatory skill', 'How well new concepts are introduced, related and illustrated for this audience.'],
  ['self_correction', 'Self-correction', 'How plainly the sample revises the speaker’s own initial account.'],
  ['attribution', 'Credit to others', 'How specifically the sample credits collaborators and influences.'],
] as const;

export type RubricKey = typeof RUBRICS[number][0];
export type Metric = FactKey | RubricKey;
export type Rating = { level: 1 | 2 | 3 | 4 | 5; why: string };
export interface Review {
  title: string;
  source: string;
  confidence: 'Limited';
  ratings: Partial<Record<RubricKey, Rating>>;
}

// One rubric-based AI reading of each linked primary source. Observations apply
// only to the work on the link. Unreviewed categories are intentionally absent.
export const REVIEWS: Record<string, Review> = {
  '670': {
    title: '1993 Nobel lecture', source: 'https://www.nobelprize.org/prizes/literature/1993/morrison/lecture/', confidence: 'Limited',
    ratings: {
      charisma: { level: 5, why: 'The confrontation in the opening fable invites the audience to take a side before exposing another interpretation.' },
      storytelling: { level: 5, why: 'A brief encounter becomes the frame for the lecture’s questions about language and responsibility.' },
      imagery: { level: 5, why: 'The held bird gives the abstract problem of protecting language a physical image.' },
      reframing: { level: 5, why: 'The answer redirects the question from whether the old woman knows to what the visitors are responsible for.' },
      analogies: { level: 4, why: 'The explicit reading of the bird as language makes the central comparison interpretable.' },
      reasoning: { level: 4, why: 'The speaker considers both whether the bird is alive and whether it is dead before drawing the responsibility conclusion.' },
    },
  },
  '937': {
    title: '2016 Nobel banquet speech (written text)', source: 'https://www.nobelprize.org/prizes/literature/2016/dylan/speech/', confidence: 'Limited',
    ratings: {
      charisma: { level: 4, why: 'The written address opens modestly and pivots into a concrete, distinctive account of making songs.' },
      humor: { level: 4, why: 'The imaginary Shakespeare fretting about cast, financing and a skull adds a wry punch without losing the point.' },
      storytelling: { level: 4, why: 'The road-trip announcement and recollection of small venues ground the argument in a personal through-line.' },
      concision: { level: 3, why: 'The single thread is easy to trace, though several separate reflections on receiving the award repeat similar ground.' },
      audience: { level: 4, why: 'The attendance-size comparison leads to a pointed recognition of the small Nobel committee.' },
      analogies: { level: 4, why: 'Comparing a songwriter’s studio choices with a playwright’s staging choices makes the craft argument tangible.' },
    },
  },
  '86': {
    title: '1965 Nobel lecture', source: 'https://www.nobelprize.org/prizes/physics/1965/feynman/lecture/', confidence: 'Limited',
    ratings: {
      charisma: { level: 4, why: 'The speaker addresses the audience directly and announces that he will show the messy process omitted by formal papers.' },
      humor: { level: 4, why: 'The introduction imagines three physics winners making their own subject boring and labels some anecdotes entertaining rather than useful.' },
      candor: { level: 5, why: 'The speaker names unsuccessful ideas and says directly that his early formulation was not fully correct.' },
      self_correction: { level: 5, why: 'He first reconstructs his youthful account of the problem and explicitly corrects it from his later perspective.' },
      explanation: { level: 4, why: 'Directly interacting charges are illustrated with a physical shaking example before deeper technical detail.' },
      specificity: { level: 4, why: 'The narrative names particular early books, conceptual difficulties and mechanisms rather than just describing inspiration.' },
    },
  },
  '672': {
    title: '1995 Nobel lecture', source: 'https://www.nobelprize.org/prizes/literature/1995/heaney/lecture/', confidence: 'Limited',
    ratings: {
      charisma: { level: 4, why: 'The distance between the rural childhood scene and the Stockholm occasion establishes a clear personal point of view.' },
      imagery: { level: 5, why: 'Sounds from a stable, kitchen and wireless set establish the childhood scene before cultural themes enter.' },
      storytelling: { level: 5, why: 'A small childhood narrative develops into an account of learning to hear a wider world.' },
      specificity: { level: 5, why: 'The aerial wire, window corner and tree branches make the relationship to radio physically concrete.' },
      rhythm: { level: 4, why: 'Long accumulations of sounds are interrupted by shorter turning points, echoing the stages of listening.' },
    },
  },
  '914': {
    title: '2014 Nobel lecture', source: 'https://www.nobelprize.org/prizes/peace/2014/yousafzai/lecture/', confidence: 'Limited',
    ratings: {
      charisma: { level: 5, why: 'The address moves from a personal moment to speaking directly on behalf of children excluded from school.' },
      humor: { level: 3, why: 'The aside about her brothers’ unflattering nickname briefly undercuts the formality of an award speech.' },
      clarity: { level: 5, why: 'The opening names education, peace and change, and the ending returns to concrete demands about classrooms.' },
      persuasion: { level: 5, why: 'She challenges an audience already convinced of education’s value to act for children beyond their own families.' },
      rhythm: { level: 5, why: 'Repeated short questions contrast guns with books and tanks with schools; repeated last-generation phrasing closes the argument.' },
      emotional_range: { level: 4, why: 'A familial joke, accounts of classmates’ experiences and an ambitious closing appeal use distinct registers.' },
    },
  },
  '783': {
    title: '2004 Nobel lecture', source: 'https://www.nobelprize.org/prizes/peace/2004/maathai/lecture/', confidence: 'Limited',
    ratings: {
      charisma: { level: 4, why: 'The acceptance turns into a direct appeal to younger listeners, then returns to the personal stream scene at the end.' },
      imagery: { level: 5, why: 'Arrowroot leaves, strings of frogs’ eggs and moving tadpoles make the stream’s loss concrete.' },
      structure: { level: 5, why: 'Personal observations lead to planting trees, then to democratic participation and peace, and circle back to the stream.' },
      persuasion: { level: 4, why: 'The practical results of tree planting anchor the argument before the broader appeal to restore what communities lost.' },
      attribution: { level: 4, why: 'The account credits local women’s work, collective planting and specific practices used by communities.' },
      reframing: { level: 4, why: 'Tree planting is recast from a response to shortages into a practice of democracy and reconciliation.' },
    },
  },
  '880': {
    title: '2012 Nobel lecture (English translation)', source: 'https://www.nobelprize.org/prizes/literature/2012/yan/lecture/', confidence: 'Limited',
    ratings: {
      charisma: { level: 4, why: 'The narrator invites the audience into a series of intensely specific childhood memories rather than describing his career abstractly.' },
      humor: { level: 3, why: 'He undercuts an account of confiding in nature by noting that the birds and trees simply ignored him.' },
      storytelling: { level: 5, why: 'Stories of his mother and of the marketplace storyteller explain why he began adapting tales for his own audiences.' },
      imagery: { level: 5, why: 'A broken vacuum bottle, a haystack and coats stitched in lamplight distinguish the individual episodes.' },
      candor: { level: 4, why: 'He recounts overcharging a village customer and leaves his childhood intent unresolved.' },
      emotional_range: { level: 4, why: 'Scenes of shame and loss sit beside quieter affection and comic deflation without erasing their differences.' },
    },
  },
  '809': {
    title: '2006 Nobel lecture', source: 'https://www.nobelprize.org/prizes/peace/2006/yunus/lecture/', confidence: 'Limited',
    ratings: {
      charisma: { level: 4, why: 'The speaker opens with calls from borrowers, then uses his own change of mind as an entry point to the idea.' },
      attribution: { level: 4, why: 'The lecture foregrounds elected borrower representatives attending the ceremony instead of centering only the founder.' },
      specificity: { level: 5, why: 'The account distinguishes guaranteeing loans, repayments and the scaling problem, and illustrates the bank’s model with village projects.' },
      analogies: { level: 4, why: 'The bonsai comparison makes it easy to see the argument that people’s opportunities, rather than their potential, were constrained.' },
      explanation: { level: 4, why: 'The talk explains social business by distinguishing its purpose from maximizing profit and names illustrative business cases.' },
      clarity: { level: 4, why: 'The origin story and concrete examples make the central idea legible despite the breadth of the address.' },
    },
  },
};

export function valueFor(person: Person, key: Metric): number | null {
  const {awards} = person;
  switch (key) {
    case 'awardCount': return awards.length;
    case 'firstYear': return awards[0]?.year ?? null;
    case 'latestYear': return awards[awards.length - 1]?.year ?? null;
    case 'fieldCount': return new Set(awards.map(a => a.field)).size;
    case 'yearSpan': return awards.length ? awards[awards.length - 1].year - awards[0].year : null;
    case 'awardShare': {
      let total = 0;
      for (const award of awards) {
        if (award.portion === '1') { total += 1; continue; }
        if (!award.portion || !/^1\/[1-9]\d*$/.test(award.portion)) return null;
        total += 1 / Number(award.portion.split('/')[1]);
      }
      return awards.length ? Math.round(total * 1000 / awards.length) / 10 : null;
    }
    default: return REVIEWS[person.id]?.ratings[key]?.level ?? null;
  }
}


let pendingRegistry: Promise<Registry> | undefined;

export function loadRegistry(): Promise<Registry> {
  if (!pendingRegistry) {
    pendingRegistry = fetch('assets/people/registry.json').then(async (response) => {
      if (!response.ok) throw new Error('Registry fetch failed');
      return await response.json() as Registry;
    }).catch((error) => {
      pendingRegistry = undefined;
      throw error;
    });
  }
  return pendingRegistry;
}
