import { overviewFirst } from '../../shared/profile-filters';
import { RUBRICS, RubricKey } from './people-data';

export const PEOPLE_DEFAULTS: readonly RubricKey[] = [
  'reasoning', 'clarity', 'storytelling', 'charisma', 'imagery', 'humor',
];

export const PEOPLE_TRAITS = overviewFirst(
  RUBRICS.map(([key, label, description, group]) => ({ key, label, description, group })),
  PEOPLE_DEFAULTS,
);
