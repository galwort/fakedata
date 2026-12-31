import { Timestamp } from 'firebase/firestore';
import peopleSkills from '../../../../../api/people_skills.json';
import supplement from '../../../assets/people-supplement.json';
import { Addition, AdditionDocument, additions, mergeAdditions, parseAddition } from '../../shared/additions';
import { withProfileSlugs } from '../../shared/profile-slugs';
import { withTimeout } from '../../shared/with-timeout';

export interface Person {
  id: string;
  name: string;
  slug?: string;
  source: string;
  iconSvg?: string;
  description?: string;
}

export interface Registry {
  source: string;
  retrieved: string;
  registryEntries: number;
  people: Person[];
  // Keep the smaller version-2 documents out of the historical packed roster.
  supplement?: AdditionDocument[];
}

export const LEGACY_RUBRIC_VERSION = 'public-work-skills-v2';
export const RUBRIC_VERSION = 'public-work-skills-v3';

// The tuple order is stable: key, display label, observable behavior, domain.
export const RUBRICS = [
  ["charisma", "Charisma", "Holds attention through a distinctive and compelling public presence. Text alone supports only verbal presence.", "Communication"],
  ["humor", "Humor", "Uses intentional wit, timing or comic contrast effectively for the audience.", "Communication"],
  ["clarity", "Clarity", "Makes the central message easy for the intended audience to follow.", "Communication"],
  ["storytelling", "Storytelling", "Uses events, stakes and their resolution to communicate something meaningful.", "Communication"],
  ["rhythm", "Verbal rhythm", "Uses pace, repetition or sentence cadence deliberately in speech or writing.", "Communication"],
  ["concision", "Concision", "Conveys the intended message with few unnecessary words for the format.", "Communication"],
  ["explanation", "Teaching", "Builds an unfamiliar concept from useful examples or steps for the intended learners.", "Communication"],
  ["analogies", "Analogies", "Uses an apt comparison to illuminate unfamiliar ideas without distorting them.", "Communication"],
  ["persuasion", "Persuasion", "Makes an effective case for a particular conclusion or action.", "Communication"],
  ["audience", "Audience awareness", "Adapts the framing or register to a specific audience or occasion.", "Communication"],
  ["warmth", "Warmth", "Expresses welcome or goodwill directly in a public interaction or work.", "Social"],
  ["listening", "Active listening", "Shows understanding of another person’s point before responding or changing course.", "Social"],
  ["empathy", "Perspective-taking", "Articulates another viewpoint with context and care, without claiming to know private feelings.", "Social"],
  ["rapport", "Rapport building", "Uses shared context, reciprocal interaction or callbacks to build a connection.", "Social"],
  ["negotiation", "Negotiation", "Identifies interests and makes workable tradeoffs in a documented exchange.", "Social"],
  ["feedback", "Giving feedback", "Communicates actionable, specific feedback while explaining what needs attention.", "Social"],
  ["de_escalation", "De-escalation", "Reduces the intensity of a documented conflict and returns attention to the issue.", "Social"],
  ["improvisation", "Improvisation", "Responds effectively in real time to an unexpected contribution or constraint.", "Social"],
  ["originality", "Creative framing", "Introduces a distinctive, useful central angle; does not claim historical priority.", "Creativity"],
  ["imagery", "Imagery", "Uses concrete sensory details to carry meaning or mood.", "Creativity"],
  ["composition", "Visual composition", "Organizes visual elements to guide attention and convey the intended effect.", "Creativity"],
  ["design", "Functional design", "Makes a usable artifact that responds coherently to a real need or constraint.", "Creativity"],
  ["writing", "Writing craft", "Uses purposeful word choice and coherent prose in a finished written work.", "Creativity"],
  ["structure", "Structure", "Organizes sections or steps so that their order advances the work.", "Creativity"],
  ["emotional_range", "Emotional range", "Uses distinct emotional registers effectively within the presented work or performance.", "Creativity"],
  ["musicianship", "Musicianship", "Controls phrasing, expression, tone or harmony in an observable performance.", "Creativity"],
  ["acting", "Acting", "Sustains a coherent performance through observable choices in voice, expression or movement.", "Creativity"],
  ["reasoning", "Reasoning", "Connects claims to premises with a defensible chain of inference.", "Thinking and learning"],
  ["counterpoints", "Counterpoints", "Engages credible objections rather than caricaturing a different view.", "Thinking and learning"],
  ["curiosity", "Inquiry", "Asks questions that reveal useful uncertainty and open productive investigations.", "Thinking and learning"],
  ["reframing", "Reframing", "Identifies and changes a limiting assumption about an already established problem.", "Thinking and learning"],
  ["self_correction", "Self-correction", "Revises an initial claim or approach in response to evidence and says why.", "Thinking and learning"],
  ["precision", "Precision", "Makes important distinctions and describes boundaries or conditions accurately.", "Thinking and learning"],
  ["specificity", "Specificity", "Uses concrete examples or details rather than generic assertions.", "Thinking and learning"],
  ["numeracy", "Numeracy", "Correctly interprets quantitative comparisons, probabilities or measurements in context.", "Thinking and learning"],
  ["systems_thinking", "Systems thinking", "Recognizes interacting parts, feedback loops or downstream effects in a documented situation.", "Thinking and learning"],
  ["experimentation", "Experimentation", "Tests alternatives or controls, interprets the results, and updates the next step.", "Thinking and learning"],
  ["planning", "Planning", "Specifies the sequence, dependencies and resources for a documented task.", "Practical"],
  ["craftsmanship", "Craftsmanship", "Executes a hands-on craft with observable quality, fit or finishing.", "Practical"],
  ["repair", "Repair", "Diagnoses a fault and restores its function using a documented method.", "Practical"],
  ["cooking", "Cooking", "Uses technique, preparation and timing to achieve the intended culinary result in demonstrated work.", "Practical"],
  ["technical_execution", "Technical execution", "Produces a working technical artifact whose behavior or constraints can be checked.", "Practical"],
  ["adaptability", "Adaptability", "Changes a plan effectively after a real constraint changes or a first attempt fails.", "Practical"],
  ["resourcefulness", "Resourcefulness", "Uses available materials, time or tools effectively under a real constraint.", "Practical"],
  ["attribution", "Sharing credit", "Names and credits identifiable contributors to the presented work.", "Teamwork"],
  ["candor", "Candor", "States uncertainty, failure or tradeoffs plainly in a public account.", "Teamwork"],
  ["coordination", "Team coordination", "Aligns responsibilities, handoffs and timing among multiple documented contributors.", "Teamwork"],
  ["facilitation", "Facilitation", "Keeps a group exchange focused while making room for relevant participation.", "Teamwork"],
  ["mentoring", "Mentoring", "Helps a learner progress over time through tailored guidance in documented work.", "Teamwork"],
  ["delegation", "Delegation", "Assigns or transfers a responsibility with enough context and authority to complete it.", "Teamwork"],
  ["movement_precision", "Movement precision", "Executes a purposeful sequence of movements accurately in a comparable public performance.", "Physical and performance"],
  ["balance_control", "Balance and control", "Maintains or recovers stability while performing a documented moving or static task.", "Physical and performance"],
  ["stamina", "Performance stamina", "Maintains the relevant level of execution across a documented sustained performance.", "Physical and performance"],
  ["reaction", "Reaction timing", "Responds promptly and suitably to a timed or visible external cue in a documented task.", "Physical and performance"],
  ["fine_motor", "Fine-motor control", "Performs precise small movements, such as instrument fingering or tool handling, in visible public work.", "Physical and performance"],
  ["communication", "Communication", "Gets a point across and resolves misunderstandings in everyday exchanges.", "Communication"],
  ["creativity", "Creativity", "Generates original ideas or unexpected solutions across situations.", "Creativity"],
  ["empathy_response", "Empathy", "Notices when others are struggling and responds to their needs with care.", "Social"],
  ["focus", "Focus", "Stays on task despite distractions or competing demands.", "Thinking and learning"],
  ["memory", "Memory", "Recalls information and experiences accurately after time has passed.", "Thinking and learning"],
  ["patience", "Patience", "Handles delays, repetition and frustration calmly.", "Social"],
  ["ambition", "Ambition", "Pursues increasingly challenging goals beyond immediate demands.", "Practical"],
  ["assertiveness", "Assertiveness", "Speaks up for personal needs or convictions despite opposition.", "Social"],
  ["confidence", "Confidence", "Shows trust in their own judgment and abilities when acting.", "Social"],
  ["curiosity_interest", "Curiosity", "Seeks out unfamiliar subjects or experiences to learn more.", "Thinking and learning"],
  ["extroversion", "Extroversion", "Seeks out and initiates social interaction when free to choose.", "Social"],
  ["humility", "Humility", "Acknowledges personal limitations and gives others their due.", "Social"],
  ["independence", "Independence", "Acts and makes decisions without relying on direction or reassurance.", "Practical"],
  ["optimism", "Optimism", "Expresses expectations of good outcomes even during setbacks.", "Thinking and learning"],
  ["self_discipline", "Self-discipline", "Follows through on commitments despite temptations or short-term discomfort.", "Practical"],
  ["sensitivity", "Sensitivity", "Shows strong emotional reactions to criticism or emotionally charged events.", "Social"],
  ["intelligence", "Intelligence", "Grasps unfamiliar ideas and applies what was learned to new situations.", "Thinking and learning"]
] as const;

// Keep the two published blocks independent. The original 55 keys determine
// both public-work releases and the first daily scorecards.
export const PUBLIC_WORK_RUBRICS = RUBRICS.slice(0, 55);
export const EVERYDAY_RUBRICS = RUBRICS.slice(PUBLIC_WORK_RUBRICS.length);
// Shared with the daily scorer. Never use this subset to unpack historical score files.
export const PUBLISHED_RUBRICS = RUBRICS.filter(([key]) => peopleSkills.includes(key));
export const EVERYDAY_VERSION = 'everyday-17-v1';
export type RubricKey = typeof RUBRICS[number][0];
export const SCORE_MIN = 1;
export const SCORE_MAX = 100;

// Bump the release once for all People assets so cached rows and names stay in sync.
export function peopleAsset(name: 'registry' | 'scores' | 'everyday'): string {
  return `assets/people/${name}.json?v=people-72-1`;
}

let pendingRegistry: Promise<Registry> | undefined;

export function supplementDocuments(rows: Array<{ id: string; insert_time: string }>): AdditionDocument[] {
  const docs: AdditionDocument[] = [];
  for (const row of rows) {
    const time = Date.parse(row.insert_time);
    if (!Number.isFinite(time)) continue;
    docs.push({ id: row.id, data: { ...row, insert_time: Timestamp.fromMillis(time) } });
  }
  return docs;
}

export function peopleDocuments(registry: Registry, daily: AdditionDocument[] = []): AdditionDocument[] {
  return registry.supplement?.length ? mergeAdditions(registry.supplement, daily) : daily;
}

export function loadRegistry(): Promise<Registry> {
  if (!pendingRegistry) {
    pendingRegistry = withTimeout(fetch(peopleAsset('registry')).then(async (response) => {
      if (!response.ok) throw new Error('Registry fetch failed');
      const registry = await response.json() as Registry;
      return {
        ...registry, people: withProfileSlugs(registry.people),
        supplement: supplementDocuments(supplement),
      };
    })).catch((error) => {
      pendingRegistry = undefined;
      throw error;
    });
  }
  return pendingRegistry;
}

const dailyKeys = PUBLISHED_RUBRICS.map(([key]) => key).sort();
const archivedKeys = RUBRICS.map(([key]) => key).sort();
const legacyKeys = PUBLIC_WORK_RUBRICS.map(([key]) => key).sort();

export type PersonAddition = Person & Addition & { scoreKeys?: readonly RubricKey[] };

export function parsePersonAddition(doc: AdditionDocument): PersonAddition | undefined {
  const keys = doc.data?.['scoreKeys'];
  const keyed = doc.data?.['version'] === 2 || keys !== undefined;
  if (keyed && (!Array.isArray(keys) || keys.length !== dailyKeys.length ||
    !dailyKeys.every((key, i) => keys[i] === key))) return undefined;

  // Earlier additions had no key list and some originally had only one model.
  const person = keyed
    ? parseAddition('people', doc, dailyKeys.length, dailyKeys)
    : parseAddition('people', doc, archivedKeys.length, archivedKeys)
      ?? parseAddition('people', doc, legacyKeys.length, legacyKeys);
  if (!person || (keyed && Object.keys(person.scores).length !== 2)) return undefined;
  const addition: PersonAddition = person;
  if (keyed) addition.scoreKeys = dailyKeys;
  const description = doc.data['description'];
  if (typeof description === 'string' && description.trim()) addition.description = description.trim();
  return addition;
}

export function personAdditions(people: Person[], docs: AdditionDocument[]) {
  const ids = new Set(people.map(person => person.id));
  const additions: PersonAddition[] = [];
  for (const doc of docs) {
    if (ids.has(doc.id)) continue;
    const addition = parsePersonAddition(doc);
    if (!addition) continue;
    additions.push(addition);
    ids.add(doc.id);
  }
  return withProfileSlugs(additions, people);
}

export async function findPerson(key: string): Promise<Person | undefined> {
  const registry = await loadRegistry();
  const { people } = registry;
  const id = key.toUpperCase();
  const matches = (person: Person) => person.id === id || person.slug === key;
  const person = people.find(matches);
  if (person || /^\d+$/.test(key)) return person;
  // Give existing daily links priority over a newer namesake. As in search,
  // bound the wait when a complete local profile is already available.
  const local = personAdditions(people, peopleDocuments(registry)).find(matches);
  const live = additions('people');
  const daily = local ? await withTimeout(live, 4000).catch(() => undefined) : await live;
  if (!daily) return local;
  return personAdditions(people, peopleDocuments(registry, daily)).find(matches);
}
