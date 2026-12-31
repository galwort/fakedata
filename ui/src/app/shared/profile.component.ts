import { Component, Input, OnChanges } from '@angular/core';
import { RouterModule } from '@angular/router';
import { ModelFilterComponent } from './model-filter.component';
import { TraitFilterComponent } from './trait-filter.component';
import { SubjectIconComponent } from './subject-icon.component';
import { SkillRadarComponent } from './skill-radar.component';
import { ScoreBarsComponent } from './score-bars.component';
import { profileSlug } from './profile-slugs';
import { colorFor } from './palette';
import { ProfileFilters, Section } from './profile-filters';
import { PagePlaceholderComponent } from './page-placeholder.component';
import { compareProfile, Comparison, MIN_MATCH_TRAITS, ProfileData } from './profile-scores';

@Component({
  selector: 'fd-profile',
  standalone: true,
  imports: [RouterModule, ModelFilterComponent, TraitFilterComponent,
    SubjectIconComponent, SkillRadarComponent, ScoreBarsComponent, PagePlaceholderComponent],
  templateUrl: './profile.component.html',
  styleUrls: ['./profile-layout.scss', './profile.component.scss', './subject-heading.scss', './similar.scss'],
})
export class ProfileComponent implements OnChanges {
  @Input({ required: true }) data?: ProfileData;
  @Input({ required: true }) kind!: Section;
  @Input() preview?: Pick<ProfileData, 'current' | 'region'>;
  identity?: Pick<ProfileData, 'current' | 'region'>;
  selected: string[] = [];
  selectedTraits: string[] = [];
  result!: Comparison;
  readonly minMatchTraits = MIN_MATCH_TRAITS;
  readonly colorFor = colorFor;
  readonly profileSlug = profileSlug;
  color = '';
  radar = false;

  constructor(private filters: ProfileFilters) {}

  ngOnChanges() {
    this.identity = this.data ?? this.preview;
    this.color = this.identity ? colorFor(this.identity.current.id) : 'var(--fd-gray)';
    this.restore();
  }

  restore() {
    const data = this.data;
    if (!data) return;
    const saved = this.filters.get(data.kind, data.defaults);
    // Keep an explicit selection of both providers equivalent to All on a
    // single-provider addition, including for the archive median and matches.
    const available = saved.models.filter(model => data.models.includes(model));
    const models = available.length < saved.models.length && available.length === data.models.length
      ? [] : available;
    this.update(models, saved.traits);
  }

  select(models: string[], traits: string[]) {
    if (!this.data) return;
    this.filters.set(this.data.kind, models, traits);
    this.update(models, traits);
  }

  private update(models: string[], traits: string[]) {
    if (!this.data) return;
    this.selected = models;
    this.selectedTraits = traits;
    this.result = compareProfile(this.data, models, traits);
    this.radar = this.data.kind === 'people' && this.result.axes.length >= 3;
  }
}
