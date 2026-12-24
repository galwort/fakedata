import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { FooterComponent } from '../../shared/footer.component';
import { colorFor } from '../../shared/palette';
import { SubjectIconComponent } from '../../shared/subject-icon.component';
import { average, findPlace, Place, Question } from './places-data';

@Component({
  selector: 'app-place',
  standalone: true,
  imports: [CommonModule, IonicModule, RouterModule, FooterComponent, SubjectIconComponent],
  templateUrl: './place.page.html',
  styleUrls: ['./place.page.scss', '../../shared/subject-heading.scss'],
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
      const profile = id && await findPlace(id);
      if (!profile) {
        this.status = 'Place not found.';
        return;
      }
      const { place, models, questions } = profile;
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
