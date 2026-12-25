import { overviewFirst } from '../../shared/profile-filters';
import { Question } from './places-data';

export const PLACE_DEFAULTS: readonly string[] = [
  'recognizability', 'sociability', 'counterculture', 'cultural_influence', 'visible_history', 'futurism',
];

export function placeTraits(questions: Question[]) {
  return overviewFirst(questions.map(({ key, name, question, group }, index) => ({
    key, label: name, description: question, group, index,
  })), PLACE_DEFAULTS);
}
