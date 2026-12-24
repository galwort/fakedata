import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { Router, RouterModule } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { ArchiveComponent } from '../../shared/archive.component';
import { FooterComponent } from '../../shared/footer.component';
import { loadAdditions } from '../../shared/additions';
import { SubjectIconComponent } from '../../shared/subject-icon.component';
import { average, extendPlaces, loadPlaces, Place, PlacesArchive } from './places-data';

interface Row {
  place: Place;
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
  imports: [CommonModule, ArchiveComponent, IonicModule, RouterModule, FooterComponent, SubjectIconComponent],
  templateUrl: './places.page.html',
  styleUrls: ['./places.page.scss'],
})
export class PlacesPage implements OnInit {
  archive?: PlacesArchive;
  failed = false;
  query = '';
  models: string[] = [];
  selected: string[] = [];
  field = -1;
  ascending = true;
  view: Row[] = [];
  private rows: Row[] = [];
  private readonly collator = new Intl.Collator('en', { sensitivity: 'base' });

  constructor(private router: Router) {}

  async ngOnInit() {
    try {
      const archive = await loadPlaces();
      this.setPlaces(archive);
      const merged = extendPlaces(archive, await loadAdditions('places'));
      if (merged !== archive) this.setPlaces(merged);
    } catch {
      this.failed = true;
    }
  }

  setPlaces(archive: PlacesArchive) {
    this.rows = archive.places.map(place => ({
      place,
      search: [place.name, place.admin, place.country, place.continent].map(normalize).join('|'),
      values: [],
    }));
    this.archive = archive;
    this.models = archive.models.map(model => model.id);
    this.selectModels(this.selected);
  }

  selectModels(selected: string[]) {
    this.selected = selected;
    if (!this.archive) return;
    const { models, questions } = this.archive;
    const included = models.filter(model => !selected.length || selected.includes(model.id));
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

  open(id: string) { this.router.navigate(['/places', id]); }
}
