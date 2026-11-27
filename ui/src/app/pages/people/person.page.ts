import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { colorFor } from '../../shared/palette';
import { FooterComponent } from '../../shared/footer.component';
import { Person, Rating, Review, REVIEWS, RUBRICS, loadRegistry } from './people-data';

@Component({
  selector: 'app-person',
  standalone: true,
  imports: [CommonModule, IonicModule, FooterComponent],
  styleUrls: ['./person.page.scss'],
  templateUrl: './person.page.html',
})
export class PersonPage implements OnInit {
  person?: Person;
  review?: Review;
  scores: { label: string; level: Rating['level'] }[] = [];
  color = '';
  loaded = false;
  failed = false;

  constructor(private current: ActivatedRoute) {}

  async ngOnInit() {
    try {
      const id = this.current.snapshot.paramMap.get('id');
      const registry = await loadRegistry();
      this.person = registry.people.find((candidate) => candidate.id === id);
      if (this.person) {
        this.color = colorFor(this.person.id);
        this.review = REVIEWS[this.person.id];
        for (const [key, label] of RUBRICS) {
          const rating = this.review?.ratings[key];
          if (rating) this.scores.push({ label, level: rating.level });
        }
      }
    } catch {
      this.failed = true;
    } finally {
      this.loaded = true;
    }
  }
}
