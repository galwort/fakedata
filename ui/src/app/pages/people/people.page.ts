import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { FooterComponent } from '../../shared/footer.component';
import { colorFor } from '../../shared/palette';
import { Person, loadRegistry, valueFor } from './people-data';

type SortField = 'name' | 'firstYear' | 'latestYear' | 'awardCount' | 'charisma' | 'fieldCount' | 'humor';

interface PersonRow {
  id: string;
  name: string;
  searchName: string;
  color: string;
  firstYear: number | null;
  latestYear: number | null;
  awardCount: number | null;
  charisma: number | null;
  fieldCount: number | null;
  humor: number | null;
}

function normalize(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function rowFor(person: Person): PersonRow {
  return {
    id: person.id,
    name: person.name,
    searchName: normalize(person.name),
    color: colorFor(person.id),
    firstYear: valueFor(person, 'firstYear'),
    latestYear: valueFor(person, 'latestYear'),
    awardCount: valueFor(person, 'awardCount'),
    charisma: valueFor(person, 'charisma'),
    fieldCount: valueFor(person, 'fieldCount'),
    humor: valueFor(person, 'humor'),
  };
}

@Component({
  selector: 'app-people',
  standalone: true,
  imports: [CommonModule, FormsModule, IonicModule, RouterModule, FooterComponent],
  templateUrl: './people.page.html',
  styleUrls: ['./people.page.scss'],
})
export class PeoplePage implements OnInit {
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
      this.people = registry.people.map(rowFor);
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
      const av = a[field];
      const bv = b[field];
      if (av === null || bv === null) return av === bv ? a.name.localeCompare(b.name) : av === null ? 1 : -1;
      if (typeof av === 'string' && typeof bv === 'string') return av.localeCompare(bv) * dir;
      return ((av as number) - (bv as number)) * dir || a.name.localeCompare(b.name);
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

  displayScore(value: number | null): string {
    return value === null ? '—' : value + '/5';
  }

  open(id: string) { this.router.navigate(['/people', id]); }

  trackId(_: number, person: PersonRow): string { return person.id; }
}
