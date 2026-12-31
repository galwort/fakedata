import { overviewFirst } from '../../shared/profile-filters';
import { PUBLISHED_RUBRICS, RubricKey } from './people-data';

export const PEOPLE_DEFAULTS: readonly RubricKey[] = [
  'creativity', 'intelligence', 'extroversion', 'sensitivity', 'charisma', 'empathy_response',
];

export const PEOPLE_TRAITS = overviewFirst(
  PUBLISHED_RUBRICS.map(([key, label, description, group]) => ({ key, label, description, group })),
  PEOPLE_DEFAULTS,
);
