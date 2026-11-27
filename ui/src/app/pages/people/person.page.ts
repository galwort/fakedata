import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { colorFor } from '../../shared/palette';
import { FooterComponent } from '../../shared/footer.component';
import { Person, Review, REVIEWS, RUBRICS, loadRegistry, valueFor } from './people-data';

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
  skills: { label: string; score: string }[] = [];
  color = '';
  loaded = false;
  failed = false;

  constructor(private current: ActivatedRoute) {}

  async ngOnInit() {
    try {
      const id = this.current.snapshot.paramMap.get('id');
      const registry = await loadRegistry();
      const person = registry.people.find((candidate) => candidate.id === id);
      if (person) {
        this.person = person;
        this.color = colorFor(person.id);
        this.review = REVIEWS[person.id];
        this.skills = RUBRICS.map(([key, label]) => {
          const score = valueFor(person, key);
          return { label, score: score === null ? '' : String(score) };
        });
      }
    } catch {
      this.failed = true;
    } finally {
      this.loaded = true;
    }
  }
}
