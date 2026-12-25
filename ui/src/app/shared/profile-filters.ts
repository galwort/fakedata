import { Injectable } from '@angular/core';

export type Section = 'people' | 'places';
export interface Trait {
  key: string;
  label: string;
  group: string;
  description: string;
}
interface Selection {
  models: string[];
  traits: string[];
}

// Keep choices within an archive while navigating, including Ionic's cached back stack.
// Fresh visits always start with the overview and all available models.
@Injectable({ providedIn: 'root' })
export class ProfileFilters {
  private readonly selections = new Map<Section, Selection>();

  get(kind: Section, defaults: readonly string[]): Selection {
    const saved = this.selections.get(kind);
    return { models: [...(saved?.models ?? [])], traits: [...(saved?.traits ?? defaults)] };
  }

  set(kind: Section, models: readonly string[], traits: readonly string[]) {
    this.selections.set(kind, { models: [...models], traits: [...traits] });
  }
}

// The same order on each page keeps the axes, columns and run breakdown aligned.
export function overviewFirst<T extends Trait>(traits: T[], defaults: readonly string[]): T[] {
  const rank = (key: string) => {
    const index = defaults.indexOf(key);
    return index < 0 ? defaults.length : index;
  };
  return traits.sort((a, b) => rank(a.key) - rank(b.key));
}
