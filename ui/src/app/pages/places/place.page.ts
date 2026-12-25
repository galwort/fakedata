import { Component, OnInit, ViewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { loadAdditions } from '../../shared/additions';
import { FooterComponent } from '../../shared/footer.component';
import { ProfileComponent } from '../../shared/profile.component';
import { ProfileData } from '../../shared/profile-scores';
import { average, extendPlaces, findPlace, loadPlaces, Place, PlacesArchive } from './places-data';
import { PLACE_DEFAULTS, placeTraits } from './places-traits';

export function placeProfile(place: Place, archive: PlacesArchive): ProfileData {
  const region = [place.admin, place.country, place.continent];
  const models = archive.models.filter(model => model.scores[place.id]);
  const traits = placeTraits(archive.questions);
  const indices = new Map(traits.map(trait => [trait.key, trait.index]));
  return {
    kind: 'places', current: place, subjects: archive.places,
    region: [...new Set(region.filter(v => v && v !== place.name))].join(' · '),
    models: models.map(model => model.id),
    defaults: PLACE_DEFAULTS, traits,
    values: (id, keys, selected) => {
      const runs: number[][] = [];
      for (const model of archive.models) {
        if (!selected.length || selected.includes(model.id)) runs.push(...(model.scores[id] ?? []));
      }
      return runs.length ? keys.map(key => average(runs, indices.get(key)!)) : [];
    },
    runs: (key, id) => models.find(model => model.id === id)?.scores[place.id]
      .map(run => run[indices.get(key)!]) ?? [],
  };
}

@Component({
  selector: 'app-place',
  standalone: true,
  imports: [IonicModule, FooterComponent, ProfileComponent],
  templateUrl: './place.page.html',
})
export class PlacePage implements OnInit {
  @ViewChild(ProfileComponent) profile?: ProfileComponent;
  data?: ProfileData;
  status = 'Loading place…';

  constructor(private route: ActivatedRoute) {}

  ionViewWillEnter() {
    this.profile?.restore();
  }

  async ngOnInit() {
    const id = this.route.snapshot.paramMap.get('id');
    try {
      const profile = id && await findPlace(id);
      if (!profile) {
        this.status = 'Place not found.';
        return;
      }
      const { place } = profile;
      const base = await loadPlaces();
      if (base.models.some(model => model.scores[place.id])) this.data = placeProfile(place, base);
      const merged = extendPlaces(base, await loadAdditions('places'));
      if (merged !== base || !this.data) this.data = placeProfile(place, merged);
    } catch {
      this.status = 'Could not load this place.';
    }
  }
}
