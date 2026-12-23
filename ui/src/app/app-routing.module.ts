import { NgModule } from '@angular/core';
import { PreloadAllModules, RouterModule, Routes } from '@angular/router';
import { topicTitle } from './shared/palette';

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
    path: 'on/:topic',
    title: route => `data on ${topicTitle(route.params['topic'])}`,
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
    path: 'people/:id',
    title: async route => {
      const { loadRegistry } = await import('./pages/people/people-data');
      const registry = await loadRegistry().catch(() => undefined);
      const person = registry?.people.find(p => p.id === route.params['id']);
      return `data on ${person?.name ?? 'people'}`;
    },
    loadComponent: () => import('./pages/people/person.page').then(m => m.PersonPage),
  },
  {
    path: 'people',
    title: 'data on people',
    loadComponent: () => import('./pages/people/people.page').then(m => m.PeoplePage),
  },
  {
    path: 'places/:id',
    title: async route => {
      const { loadPlaces } = await import('./pages/places/places-data');
      const archive = await loadPlaces().catch(() => undefined);
      const place = archive?.places.find(p => p.id === route.params['id']);
      return `data on ${place?.name ?? 'places'}`;
    },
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
})
export class AppRoutingModule {}
