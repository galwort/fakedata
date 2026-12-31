import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { Router, RouterModule } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { ArchiveComponent } from '../../shared/archive.component';
import { ArchiveRowsComponent } from '../../shared/archive-rows.component';
import { FooterComponent } from '../../shared/footer.component';
import { loadAdditions } from '../../shared/additions';
import { profileSlug } from '../../shared/profile-slugs';
import { ProfileFilters } from '../../shared/profile-filters';
import { SubjectIconComponent } from '../../shared/subject-icon.component';
import { Person, RubricKey, loadRegistry, peopleDocuments, personAdditions } from './people-data';
import { ScoreArchive, extendPeople, loadScores, skillMean } from './people-scores';
import { PEOPLE_DEFAULTS, PEOPLE_TRAITS } from './people-traits';

type SortField = 'name' | RubricKey;
interface PersonRow {
  person: Person;
  slug: string;
  searchName: string;
  values: Partial<Record<RubricKey, number>>;
}

function normalize(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

@Component({
  selector: 'app-people',
  standalone: true,
  imports: [ArchiveRowsComponent, CommonModule, IonicModule, RouterModule, ArchiveComponent, FooterComponent, SubjectIconComponent],
  templateUrl: './people.page.html',
})
export class PeoplePage implements OnInit {
  readonly defaults = PEOPLE_DEFAULTS;
  traits = PEOPLE_TRAITS;
  columns: typeof PEOPLE_TRAITS = [];
  selectedTraits: string[] = [];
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

  scoresPending = false;
  private checkingAdditions = false;

  get loading() {
    return !this.failed && (!this.loaded || this.scoresPending || (this.checkingAdditions && !this.view.length));
  }

  constructor(private router: Router, private filters: ProfileFilters = new ProfileFilters()) {
    this.selectedTraits = this.filters.get('people', this.defaults).traits;
    this.columns = this.traits.filter(({ key }) => this.selectedTraits.includes(key));
  }

  async ngOnInit() {
    try {
      const additions = loadAdditions('people');
      const reviews = loadScores().catch(() => undefined);
      const registry = await loadRegistry();
      const { people } = registry;
      const bundled = peopleDocuments(registry);
      const roster = [...people, ...personAdditions(people, bundled)];
      // Names and links are useful as soon as the registry arrives.
      this.setPeople(roster, undefined, true);
      const scores = await reviews;
      if (!scores) {
        this.setPeople(roster);
        return;
      }
      const local = extendPeople(people, scores, bundled);
      this.setPeople(local.people, local.scores);
      this.checkingAdditions = true;
      const daily = await additions;
      if (daily.length) {
        const merged = extendPeople(people, scores, peopleDocuments(registry, daily));
        this.setPeople(merged.people, merged.scores);
      }
    } catch {
      this.failed = !this.loaded;
    } finally {
      this.checkingAdditions = false;
    }
  }

  setPeople(people: Person[], scores?: ScoreArchive, scoresPending = false) {
    this.scoresPending = scoresPending;
    this.scores = scores;
    this.traits = scores || scoresPending ? PEOPLE_TRAITS : [];
    this.models = scores ? scores.providers.map(({ id }) => scores.models[id])
      .filter((model): model is string => !!model) : [];
    this.people = people.map(person => ({ person, slug: profileSlug(person), searchName: normalize(person.name), values: {} }));
    const { models, traits } = this.filters.get('people', this.defaults);
    this.applyFilters(models, traits);
    this.loaded = true;
  }

  ionViewWillEnter() {
    if (!this.loaded) return;
    const { models, traits } = this.filters.get('people', this.defaults);
    if (models.join() !== this.selected.join() || traits.join() !== this.selectedTraits.join()) {
      this.applyFilters(models, traits);
    }
  }

  selectModels(selected: string[]) {
    if (!this.scores) return;
    this.applyFilters(selected, this.selectedTraits);
    this.filters.set('people', this.selected, this.selectedTraits);
  }

  selectTraits(selected: string[]) {
    if (!this.traits.length) return;
    // The skill list is bundled. A user can pick columns before model IDs
    // arrive, without clearing a model chosen on a previous profile.
    const models = this.scores ? this.selected : this.filters.get('people', this.defaults).models;
    this.applyFilters(models, selected);
    this.filters.set('people', models, this.selectedTraits);
  }

  private applyFilters(models: string[], traits: string[]) {
    this.selected = models.filter(id => this.models.includes(id));
    this.selectedTraits = traits;
    this.columns = this.traits.filter(({ key }) => traits.includes(key));
    if (this.sortField !== 'name' && !traits.includes(this.sortField)) {
      this.sortField = 'name';
      this.sortAsc = true;
    }
    if (this.scores) {
      for (const row of this.people) {
        for (const { key } of this.columns) {
          row.values[key] = skillMean(this.scores, row.person.id, key, this.selected);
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
    this.view = this.people.filter(row => {
      if (!row.searchName.includes(query)) return false;
      if (!this.selected.length) return true;
      if (this.columns.length) return this.columns.some(({ key }) => row.values[key] !== undefined);
      // With no skills selected the archive still lists names for the chosen models.
      return Object.values(this.scores?.people[row.person.id] ?? {})
        .some(review => this.selected.includes(review.model));
    });
  }

  open(slug: string) { this.router.navigate(['/people', slug]); }
}
