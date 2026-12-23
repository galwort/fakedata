import { CommonModule } from '@angular/common';
import { Component, ElementRef, OnInit, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { FooterComponent } from '../../shared/footer.component';
import { colorFor } from '../../shared/palette';
import { average, loadPlaces, Place, PlacesArchive } from './places-data';

interface Row {
  place: Place;
  color: string;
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
  imports: [CommonModule, FormsModule, IonicModule, RouterModule, FooterComponent],
  templateUrl: './places.page.html',
  styleUrls: ['./places.page.scss', './places-table.scss'],
})
export class PlacesPage implements OnInit {
  @ViewChild('results') results?: ElementRef<HTMLElement>;
  archive?: PlacesArchive;
  failed = false;
  query = '';
  // -1 selects the model gap, the three-run average, or name sorting respectively.
  model = 0;
  run = -1;
  field = -1;
  ascending = true;
  view: Row[] = [];
  private rows: Row[] = [];
  private readonly collator = new Intl.Collator('en', { sensitivity: 'base' });

  constructor(private router: Router) {}

  async ngOnInit() {
    try {
      const archive = await loadPlaces();
      this.rows = archive.places.map(place => ({
        place,
        color: colorFor(place.id),
        search: [place.name, place.admin, place.country, place.continent].map(normalize).join('|'),
        values: [],
      }));
      this.archive = archive;
      this.updateScores();
    } catch {
      this.failed = true;
    }
  }

  updateScores() {
    if (!this.archive) return;
    const { models, questions } = this.archive;
    for (const row of this.rows) {
      const scores = models.map(m => m.scores[row.place.id]);
      const value = (m: number, i: number) =>
        this.run < 0 ? average(scores[m], i) : scores[m][this.run][i];
      // Three integer runs can only differ in multiples of a third. Keep ties
      // together when subtracting fractional means with floating point.
      row.values = questions.map((_, i) => this.model < 0
        ? Math.round(Math.abs(value(0, i) - value(1, i)) * 3) / 3
        : value(this.model, i));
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
    this.view = this.rows.filter(row => row.search.includes(search)).sort((a, b) => {
      const diff = this.field < 0 ? 0 : a.values[this.field] - b.values[this.field];
      if (diff) return diff * direction;
      const alpha = this.collator.compare(a.place.name, b.place.name)
        || this.collator.compare(a.place.country, b.place.country);
      return this.field < 0 ? alpha * direction : alpha;
    });
    if (this.results) this.results.nativeElement.scrollTop = 0;
  }

  open(id: string) { this.router.navigate(['/places', id]); }
}
