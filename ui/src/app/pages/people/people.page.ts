import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { FooterComponent } from '../../shared/footer.component';
import { colorFor } from '../../shared/palette';
import { Person, RubricKey, loadRegistry, valueFor } from './people-data';

const COLUMNS: ReadonlyArray<readonly [RubricKey, string]> = [
  ['reasoning', 'Reasoning'],
  ['clarity', 'Clarity'],
  ['storytelling', 'Storytelling'],
  ['charisma', 'Charisma'],
  ['imagery', 'Imagery'],
  ['humor', 'Humor'],
];
type SortField = 'name' | RubricKey;
interface PersonRow { person: Person; searchName: string; color: string; }

function normalize(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

@Component({
  selector: 'app-people',
  standalone: true,
  imports: [CommonModule, FormsModule, IonicModule, RouterModule, FooterComponent],
  templateUrl: './people.page.html',
  styleUrls: ['./people.page.scss'],
})
export class PeoplePage implements OnInit {
  readonly columns = COLUMNS;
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
      const registry = await loadRegistry();
      this.people = registry.people.map(person => ({
        person, searchName: normalize(person.name), color: colorFor(person.id),
      }));
      this.applySort();
      this.loaded = true;
    } catch {
      this.failed = true;
    }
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

  private applySort() {
    const dir = this.sortAsc ? 1 : -1;
    const field = this.sortField;
    this.people = [...this.people].sort((a, b) => {
      const alpha = a.person.name.localeCompare(b.person.name);
      if (field === 'name') return alpha * dir;
      const av = valueFor(a.person, field);
      const bv = valueFor(b.person, field);
      if (av === null || bv === null) return av === bv ? alpha : av === null ? 1 : -1;
      return (av - bv) * dir || alpha;
    });
    this.updateView();
  }

  updateView() {
    const query = normalize(this.searchQuery.trim());
    this.view = query ? this.people.filter(p => p.searchName.includes(query)) : this.people;
  }

  arrowFor(field: SortField): string {
    return this.sortField === field ? this.sortAsc ? '▲' : '▼' : '';
  }

  score(row: PersonRow, key: RubricKey): string {
    const score = valueFor(row.person, key);
    return score === null ? '' : String(score);
  }

  open(id: string) { this.router.navigate(['/people', id]); }

  trackId(_: number, row: PersonRow): string { return row.person.id; }
}
