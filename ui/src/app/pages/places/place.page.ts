import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { FooterComponent } from '../../shared/footer.component';
import { colorFor } from '../../shared/palette';
import { average, loadPlaces, Place, Question } from './places-data';

@Component({
  selector: 'app-place',
  standalone: true,
  imports: [CommonModule, IonicModule, RouterModule, FooterComponent],
  templateUrl: './place.page.html',
  styleUrls: ['./place.page.scss'],
})
export class PlacePage implements OnInit {
  place?: Place;
  region = '';
  color = '';
  models: string[] = [];
  rows: { quality: Question; values: { scores: number[]; mean: number }[] }[] = [];
  status = 'Loading place…';

  constructor(private route: ActivatedRoute) {}

  async ngOnInit() {
    const id = this.route.snapshot.paramMap.get('id');
    try {
      const { places, questions, models } = await loadPlaces();
      const place = places.find(p => p.id === id);
      if (!place) {
        this.status = 'Place not found.';
        return;
      }
      const region = [place.admin, place.country, place.continent];
      this.region = [...new Set(region.filter(v => v && v !== place.name))].join(' · ');
      this.color = colorFor(place.id);
      this.models = models.map(model => model.name);
      this.rows = questions.map((quality, i) => ({
        quality,
        values: models.map(model => {
          const runs = model.scores[place.id];
          return { scores: runs.map(run => run[i]), mean: average(runs, i) };
        }),
      }));
      this.place = place;
    } catch {
      this.status = 'Could not load this place.';
    }
  }
}
