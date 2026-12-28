import { inject, Injectable, NgModule } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { ActivatedRouteSnapshot, Router, PreloadAllModules, RouterModule, RouterStateSnapshot, Routes, TitleStrategy } from '@angular/router';
import { legacyProfileId } from './shared/profile-slugs';
import { thingTabTitle, withdrawnTopics } from './shared/palette';

// Route resolvers block the page, including its loading placeholder. Set the
// section title immediately and let the profile name arrive with the data.
@Injectable()
class PageTitleStrategy extends TitleStrategy {
  private navigation = 0;

  constructor(private title: Title) { super(); }

  override updateTitle(state: RouterStateSnapshot) {
    const navigation = ++this.navigation;
    this.title.setTitle(this.buildTitle(state) ?? 'data');
    const route = state.root.firstChild;
    const lookup: ((id: string) => Promise<string | undefined>) | undefined = route?.data['profileName'];
    if (!route || !lookup) return;
    lookup(route.params['id']).then(name => {
      if (name && navigation === this.navigation) this.title.setTitle(`data on ${name}`);
    }).catch(() => {
      // The section title remains valid while the page reports a load error.
    });
  }
}

// Only old bookmarks need a lookup before navigation. Name-based routes still
// paint their loading state immediately, even when the daily read is slow.
function profileRoute(
  kind: 'people' | 'places',
  lookup: (key: string) => Promise<{ name: string; slug?: string } | undefined>,
) {
  return {
    path: kind + '/:id',
    title: 'data on ' + kind,
    data: { profileName: async (key: string) => (await lookup(key))?.name },
    canActivate: [async (route: ActivatedRouteSnapshot) => {
      const key = route.params['id'];
      if (!legacyProfileId.test(key)) return true;
      const router = inject(Router);
      const profile = await lookup(key).catch(() => undefined);
      if (!profile?.slug) return true;
      return router.createUrlTree(['/', kind, profile.slug], {
        queryParams: route.queryParams, fragment: route.fragment ?? undefined,
      });
    }],
  };
}

const routes: Routes = [
  {
    path: '',
    title: 'data',
    loadChildren: () =>
      import('./pages/home/home.module').then((m) => m.HomePageModule),
  },
  {
    path: 'home',
    redirectTo: '',
    pathMatch: 'full',
  },
  {
    // Keep query parameters and fragments when opening an old bookmark.
    path: 'on/:topic',
    pathMatch: 'full',
    children: [],
    canActivate: [(route: ActivatedRouteSnapshot) => inject(Router).createUrlTree(['/things', route.params['topic']], {
      queryParams: route.queryParams, fragment: route.fragment ?? undefined,
    })],
  },
  {
    path: 'things/:topic',
    canActivate: [(route: ActivatedRouteSnapshot) => withdrawnTopics.has(route.params['topic'])
      ? inject(Router).parseUrl('/things') : true],
    title: route => thingTabTitle(route.params['topic']),
    loadChildren: () =>
      import('./pages/on/on.module').then((m) => m.OnPageModule),
  },
  {
    path: 'about',
    title: 'data on about',
    loadChildren: () => import('./pages/about/about.module').then( m => m.AboutPageModule)
  },
  {
    path: 'download',
    title: 'data on download',
    loadComponent: () => import('./pages/download/download.page').then(m => m.DownloadPage),
  },
  {
    ...profileRoute('people', async key =>
      (await import('./pages/people/people-data')).findPerson(key)),
    loadComponent: () => import('./pages/people/person.page').then(m => m.PersonPage),
  },
  {
    path: 'people',
    title: 'data on people',
    loadComponent: () => import('./pages/people/people.page').then(m => m.PeoplePage),
  },
  {
    ...profileRoute('places', async key =>
      (await import('./pages/places/places-data')).findPlace(key)),
    loadComponent: () => import('./pages/places/place.page').then(m => m.PlacePage),
  },
  {
    path: 'places',
    title: 'data on places',
    loadComponent: () => import('./pages/places/places.page').then(m => m.PlacesPage),
  },
  {
    path: 'topics',
    redirectTo: 'things',
    pathMatch: 'full',
  },
  {
    path: 'things',
    title: 'data on things',
    loadChildren: () => import('./pages/topics/topics.module').then( m => m.TopicsPageModule)
  },
];

@NgModule({
  imports: [
    RouterModule.forRoot(routes, { preloadingStrategy: PreloadAllModules }),
  ],
  exports: [RouterModule],
  providers: [{ provide: TitleStrategy, useClass: PageTitleStrategy }],
})
export class AppRoutingModule {}
