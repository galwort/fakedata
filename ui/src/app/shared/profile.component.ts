import { Component, Input, OnChanges } from '@angular/core';
import { RouterModule } from '@angular/router';
import { ModelFilterComponent } from './model-filter.component';
import { TraitFilterComponent } from './trait-filter.component';
import { SubjectIconComponent } from './subject-icon.component';
import { SkillRadarComponent } from './skill-radar.component';
import { ScoreBarsComponent } from './score-bars.component';
import { colorFor } from './palette';
import { ProfileFilters } from './profile-filters';
import { compareProfile, Comparison, ProfileData, visibleComparison } from './profile-scores';

@Component({
  selector: 'fd-profile',
  standalone: true,
  imports: [RouterModule, ModelFilterComponent, TraitFilterComponent,
    SubjectIconComponent, SkillRadarComponent, ScoreBarsComponent],
  templateUrl: './profile.component.html',
  styleUrls: ['./profile-layout.scss', './profile.component.scss', './subject-heading.scss', './similar.scss'],
})
export class ProfileComponent implements OnChanges {
  @Input({ required: true }) data!: ProfileData;
  selected: string[] = [];
  selectedTraits: string[] = [];
  result!: Comparison;
  private comparison?: Comparison;
  readonly colorFor = colorFor;
  color = '';
  radar = false;

  constructor(private filters: ProfileFilters) {}

  ngOnChanges() {
    this.comparison = undefined;
    this.color = colorFor(this.data.current.id);
    this.restore();
  }

  restore() {
    const saved = this.filters.get(this.data.kind, this.data.defaults);
    // Keep an explicit selection of both providers equivalent to All on a
    // single-provider addition, including for the archive median and matches.
    const available = saved.models.filter(model => this.data.models.includes(model));
    const models = available.length < saved.models.length && available.length === this.data.models.length
      ? [] : available;
    if (!this.comparison || this.selected.join() !== models.join() || this.selectedTraits.join() !== saved.traits.join()) {
      this.update(models, saved.traits);
    }
  }

  select(models: string[], traits: string[]) {
    this.filters.set(this.data.kind, models, traits);
    this.update(models, traits);
  }

  private update(models: string[], traits: string[]) {
    if (!this.comparison || this.selected.join() !== models.join()) {
      this.comparison = compareProfile(this.data, models);
    }
    this.selected = models;
    this.selectedTraits = traits;
    this.result = visibleComparison(this.comparison, traits);
    this.radar = this.data.kind === 'people' && this.result.axes.length >= 3;
  }
}
