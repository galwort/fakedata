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
import { average, extendPlaces, loadPlaces, Place, PlacesArchive } from './places-data';
import { PLACE_DEFAULTS, placeTraits } from './places-traits';

interface Row {
  place: Place;
  slug: string;
  search: string;
  values: number[];
}

function normalize(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/[\p{M}\p{P}\s]/gu, '')
    .replace(/ł/g, 'l').replace(/ø/g, 'o').replace(/đ/g, 'd');
}

@Component({
  selector: 'app-places',
  standalone: true,
  imports: [ArchiveRowsComponent, CommonModule, ArchiveComponent, IonicModule, RouterModule, FooterComponent, SubjectIconComponent],
  templateUrl: './places.page.html',
  styleUrls: ['./places.page.scss'],
})
export class PlacesPage implements OnInit {
  archive?: PlacesArchive;
  failed = false;
  query = '';
  models: string[] = [];
  selected: string[] = [];
  readonly defaults = PLACE_DEFAULTS;
  traits: ReturnType<typeof placeTraits> = [];
  columns: ReturnType<typeof placeTraits> = [];
  selectedTraits: string[] = [];
  field = -1;
  ascending = true;
  view: Row[] = [];
  private rows: Row[] = [];
  private readonly collator = new Intl.Collator('en', { sensitivity: 'base' });

  private checkingAdditions = false;

  get loading() {
    return !this.failed && (!this.archive || (this.checkingAdditions && !this.view.length));
  }

  constructor(private router: Router, private filters: ProfileFilters = new ProfileFilters()) {
    // Published keys are the corresponding headings with spaces replaced by
    // underscores. The archive supplies the descriptions and score indexes.
    this.selectedTraits = this.filters.get('places', this.defaults).traits;
    this.columns = this.selectedTraits.map(key => ({
      key, label: key.replace(/_/g, ' '), description: '', group: '', index: -2,
    }));
  }

  async ngOnInit() {
    try {
      const additions = loadAdditions('places');
      const archive = await loadPlaces();
      this.setPlaces(archive);
      this.checkingAdditions = true;
      const merged = extendPlaces(archive, await additions);
      if (merged !== archive) this.setPlaces(merged);
    } catch {
      this.failed = !this.archive;
    } finally {
      this.checkingAdditions = false;
    }
  }

  setPlaces(archive: PlacesArchive) {
    this.rows = archive.places.map(place => ({
      place, slug: profileSlug(place),
      search: [place.name, place.admin, place.country, place.continent].map(normalize).join('|'),
      values: [],
    }));
    this.archive = archive;
    this.traits = placeTraits(archive.questions);
    this.models = archive.models.map(model => model.id);
    const { models, traits } = this.filters.get('places', this.defaults);
    this.applyFilters(models, traits);
  }

  ionViewWillEnter() {
    if (!this.archive) return;
    const { models, traits } = this.filters.get('places', this.defaults);
    if (models.join() !== this.selected.join() || traits.join() !== this.selectedTraits.join()) {
      this.applyFilters(models, traits);
    }
  }

  selectModels(selected: string[]) {
    if (!this.archive) return;
    this.applyFilters(selected, this.selectedTraits);
    this.filters.set('places', this.selected, this.selectedTraits);
  }

  selectTraits(selected: string[]) {
    if (!this.archive) return;
    this.applyFilters(this.selected, selected);
    this.filters.set('places', this.selected, this.selectedTraits);
  }

  private applyFilters(selected: string[], traits: string[]) {
    if (!this.archive) return;
    this.selected = selected.filter(id => this.models.includes(id));
    this.selectedTraits = traits;
    this.columns = this.traits.filter(({ key }) => traits.includes(key));
    if (this.field !== -1 && !this.columns.some(column => column.index === this.field)) {
      this.field = -1;
      this.ascending = true;
    }
    const { models, questions } = this.archive;
    const included = models.filter(model => !this.selected.length || this.selected.includes(model.id));
    for (const row of this.rows) {
      // The archive validates exactly three runs per model. Sum before dividing to keep ties exact.
      const runs: number[][] = [];
      for (const model of included) runs.push(...(model.scores[row.place.id] ?? []));
      row.values = runs.length ? questions.map((_, i) => average(runs, i)) : [];
    }
    this.updateView();
  }

  sortBy(index: number) {
    this.ascending = this.field === index ? !this.ascending : index === -1;
    this.field = index;
    this.updateView();
  }

  updateView() {
    const search = normalize(this.query);
    const direction = this.ascending ? 1 : -1;
    this.view = this.rows.filter(row => row.values.length && row.search.includes(search)).sort((a, b) => {
      const diff = this.field < 0 ? 0 : a.values[this.field] - b.values[this.field];
      if (diff) return diff * direction;
      const alpha = this.collator.compare(a.place.name, b.place.name)
        || this.collator.compare(a.place.country, b.place.country);
      return this.field < 0 ? alpha * direction : alpha;
    });
  }

  open(slug: string) { this.router.navigate(['/places', slug]); }
}
