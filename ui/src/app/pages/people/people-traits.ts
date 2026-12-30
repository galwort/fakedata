import { overviewFirst } from '../../shared/profile-filters';
import { RUBRICS, RubricKey } from './people-data';

export const PEOPLE_DEFAULTS: readonly RubricKey[] = [
  'creativity', 'intelligence', 'extroversion', 'sensitivity', 'charisma', 'empathy_response',
];

// Visibility is independent of the 72-key scoring and storage format.
// Keys follow display names here, including Curiosity (curiosity_interest) and Inquiry (curiosity).
const published: ReadonlySet<RubricKey> = new Set<RubricKey>([
  'adaptability', 'ambition', 'assertiveness', 'candor', 'charisma', 'clarity',
  'communication', 'confidence', 'cooking', 'creativity', 'curiosity_interest', 'delegation',
  'empathy_response', 'experimentation', 'extroversion', 'facilitation', 'focus', 'humility',
  'humor', 'improvisation', 'independence', 'curiosity', 'intelligence', 'memory',
  'musicianship', 'negotiation', 'optimism', 'patience', 'persuasion', 'planning',
  'reasoning', 'resourcefulness', 'self_discipline', 'sensitivity', 'storytelling',
  'explanation', 'coordination', 'warmth',
]);

export const PEOPLE_TRAITS = overviewFirst(
  RUBRICS.filter(([key]) => published.has(key))
    .map(([key, label, description, group]) => ({ key, label, description, group })),
  PEOPLE_DEFAULTS,
);
