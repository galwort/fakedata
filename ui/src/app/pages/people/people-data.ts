import { Addition, findAddition, parseAddition } from '../../shared/additions';

export interface Person {
  id: string;
  name: string;
  source: string;
  iconSvg?: string;
}

export interface Registry {
  source: string;
  retrieved: string;
  registryEntries: number;
  people: Person[];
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
  ["fine_motor", "Fine-motor control", "Performs precise small movements, such as instrument fingering or tool handling, in visible public work.", "Physical and performance"]
] as const;

export type RubricKey = typeof RUBRICS[number][0];
export const SCORE_MIN = 1;
export const SCORE_MAX = 100;

// Bump the release once for both files so cached rows and names stay in sync.
export function peopleAsset(name: 'registry' | 'scores'): string {
  return `assets/people/${name}.json?v=people-1981-1`;
}

let pendingRegistry: Promise<Registry> | undefined;

export function loadRegistry(): Promise<Registry> {
  if (!pendingRegistry) {
    pendingRegistry = fetch(peopleAsset('registry')).then(async (response) => {
      if (!response.ok) throw new Error('Registry fetch failed');
      return await response.json() as Registry;
    }).catch((error) => {
      pendingRegistry = undefined;
      throw error;
    });
  }
  return pendingRegistry;
}

export async function findPerson(id: string): Promise<Person | Addition | undefined> {
  const { people } = await loadRegistry();
  const person = people.find(candidate => candidate.id === id);
  if (person || !/^Q[1-9]\d*$/.test(id)) return person;
  const doc = await findAddition('people', id);
  return doc && parseAddition('people', doc, RUBRICS.length);
}
