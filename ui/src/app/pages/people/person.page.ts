import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { colorFor } from '../../shared/palette';
import { FooterComponent } from '../../shared/footer.component';
import { modelLabel } from '../../shared/models';
import { SubjectIconComponent } from '../../shared/subject-icon.component';
import { Person, RUBRICS, findPerson } from './people-data';
import { RUNS, Score, ScoreArchive, additionalScores, loadScores, valueFor } from './people-scores';

@Component({
  selector: 'app-person',
  standalone: true,
  imports: [CommonModule, IonicModule, FooterComponent, SubjectIconComponent],
  styleUrls: ['./person.page.scss', '../../shared/subject-heading.scss'],
  templateUrl: './person.page.html',
})
export class PersonPage implements OnInit {
  readonly runs = RUNS;
  readonly modelLabel = modelLabel;
  person?: Person;
  scores?: ScoreArchive;
  skills: { label: string; values: Score[][] }[] = [];
  color = '';
  loaded = false;
  failed = false;

  constructor(private current: ActivatedRoute) {}

  async ngOnInit() {
    try {
      const id = this.current.snapshot.paramMap.get('id');
      const person = id && await findPerson(id);
      if (person) {
        const scores = 'scores' in person ? additionalScores([person]) : await loadScores().catch(() => undefined);
        this.person = person;
        this.color = colorFor(person.id);
        this.scores = scores;
        this.skills = RUBRICS.map(([key, label]) => ({
          label,
          values: scores?.providers.map(provider => RUNS.map(run => valueFor(scores, person.id, provider.id, run, key))) ?? [],
        }));
      }
    } catch {
      this.failed = true;
    } finally {
      this.loaded = true;
    }
  }
}
