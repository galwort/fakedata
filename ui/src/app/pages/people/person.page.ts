import { Component, OnInit, ViewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import wikidata from '../../../assets/people/descriptions.json';
import { loadAdditions } from '../../shared/additions';
import { PagePlaceholderComponent } from '../../shared/page-placeholder.component';
import { FooterComponent } from '../../shared/footer.component';
import { ProfileComponent } from '../../shared/profile.component';
import { ProfileData } from '../../shared/profile-scores';
import { findPerson, loadRegistry, Person, RubricKey } from './people-data';
import { extendPeople, loadScores, ScoreArchive, skillMean } from './people-scores';
import { PEOPLE_DEFAULTS, PEOPLE_TRAITS } from './people-traits';

// Keep this snapshot in the lazy detail page. Keys are profile IDs, including
// the original numeric Nobel IDs as well as Wikidata IDs.
const descriptions: Readonly<Record<string, string>> = wikidata;

export function personProfile(person: Person, people: Person[], scores: ScoreArchive): ProfileData {
  const reviews = Object.values(scores.people[person.id] ?? {});
  return {
    kind: 'people', current: person, subjects: people,
    region: person.description ?? descriptions[person.id],
    models: reviews.map(review => review.model),
    defaults: PEOPLE_DEFAULTS, traits: PEOPLE_TRAITS,
    values: (id, keys, selected) => keys.map(key => skillMean(scores, id, key as RubricKey, selected)),
  };
}

@Component({
  selector: 'app-person',
  standalone: true,
  imports: [PagePlaceholderComponent, IonicModule, FooterComponent, ProfileComponent],
  templateUrl: './person.page.html',
})
export class PersonPage implements OnInit {
  @ViewChild(ProfileComponent) profile?: ProfileComponent;
  data?: ProfileData;
  error = '';

  constructor(private current: ActivatedRoute) {}

  ionViewWillEnter() {
    this.profile?.restore();
  }

  async ngOnInit() {
    const id = this.current.snapshot.paramMap.get('id');
    try {
      const person = id && await findPerson(id);
      if (!person) {
        this.error = 'Person not found.';
        return;
      }
      const [registry, scores] = await Promise.all([loadRegistry(), loadScores()]);
      // Render the bundled archive immediately, including when Firestore is offline.
      if (scores.people[person.id]) this.data = personProfile(person, registry.people, scores);
      const merged = extendPeople(registry.people, scores, await loadAdditions('people'));
      if (merged.scores !== scores || !this.data) {
        this.data = personProfile(person, merged.people, merged.scores);
      }
    } catch {
      this.error = 'Could not load this person.';
    }
  }
}
