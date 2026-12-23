import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { Router, RouterModule } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { ArchiveComponent } from '../../shared/archive.component';
import { FooterComponent } from '../../shared/footer.component';
import { colorFor } from '../../shared/palette';
import { Person, RubricKey, loadRegistry } from './people-data';
import { ScoreArchive, loadScores, skillMean } from './people-scores';

const COLUMNS: ReadonlyArray<readonly [RubricKey, string]> = [
  ['reasoning', 'Reasoning'],
  ['clarity', 'Clarity'],
  ['storytelling', 'Storytelling'],
  ['charisma', 'Charisma'],
  ['imagery', 'Imagery'],
  ['humor', 'Humor'],
];
type SortField = 'name' | RubricKey;
interface PersonRow {
  person: Person;
  searchName: string;
  color: string;
  values: Partial<Record<RubricKey, number>>;
}

function normalize(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

@Component({
  selector: 'app-people',
  standalone: true,
  imports: [CommonModule, IonicModule, RouterModule, ArchiveComponent, FooterComponent],
  templateUrl: './people.page.html',
})
export class PeoplePage implements OnInit {
  columns: typeof COLUMNS = [];
  scores?: ScoreArchive;
  models: string[] = [];
  selected: string[] = [];
  people: PersonRow[] = [];
  view: PersonRow[] = [];
  searchQuery = '';
  sortField: SortField = 'name';
  sortAsc = true;
  loaded = false;
  failed = false;

  constructor(private router: Router) {}

  async ngOnInit() {
    try {
      const [registry, scores] = await Promise.all([loadRegistry(), loadScores().catch(() => undefined)]);
      this.scores = scores;
      if (scores) {
        this.columns = COLUMNS;
        this.models = scores.providers.map(({ id }) => scores.models[id])
          .filter((model): model is string => !!model);
      }
      this.people = registry.people.map(person => ({
        person, searchName: normalize(person.name), color: colorFor(person.id), values: {},
      }));
      this.selectModels(this.selected);
      this.loaded = true;
    } catch {
      this.failed = true;
    }
  }

  selectModels(selected: string[]) {
    this.selected = selected;
    if (this.scores) {
      for (const row of this.people) {
        for (const [key] of this.columns) {
          row.values[key] = skillMean(this.scores, row.person.id, key, selected);
        }
      }
    }
    this.applySort();
  }

  sortBy(field: SortField) {
    if (this.sortField === field) {
      this.sortAsc = !this.sortAsc;
    } else {
      this.sortField = field;
      this.sortAsc = field === 'name';
    }
    this.applySort();
  }

  applySort() {
    const dir = this.sortAsc ? 1 : -1;
    const field = this.sortField;
    this.people = [...this.people].sort((a, b) => {
      const alpha = a.person.name.localeCompare(b.person.name);
      if (field === 'name') return alpha * dir;
      const av = a.values[field];
      const bv = b.values[field];
      if (typeof av !== 'number') return typeof bv !== 'number' ? alpha : 1;
      if (typeof bv !== 'number') return -1;
      return (av - bv) * dir || alpha;
    });
    this.updateView();
  }

  updateView() {
    const query = normalize(this.searchQuery.trim());
    this.view = query ? this.people.filter(p => p.searchName.includes(query)) : this.people;
  }

  open(id: string) { this.router.navigate(['/people', id]); }
}
