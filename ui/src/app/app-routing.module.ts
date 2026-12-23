import { NgModule } from '@angular/core';
import { PreloadAllModules, RouterModule, Routes } from '@angular/router';

const routes: Routes = [
  {
    path: '',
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
    loadChildren: () =>
      import('./pages/on/on.module').then((m) => m.OnPageModule),
  },
  {
    path: 'about',
    loadChildren: () => import('./pages/about/about.module').then( m => m.AboutPageModule)
  },
  {
    path: 'people/:id',
    loadComponent: () => import('./pages/people/person.page').then(m => m.PersonPage),
  },
  {
    path: 'people',
    loadComponent: () => import('./pages/people/people.page').then(m => m.PeoplePage),
  },
  {
    path: 'places/:id',
    loadComponent: () => import('./pages/places/place.page').then(m => m.PlacePage),
  },
  {
    path: 'places',
    loadComponent: () => import('./pages/places/places.page').then(m => m.PlacesPage),
  },
  {
    path: 'topics',
    redirectTo: 'things',
    pathMatch: 'full',
  },
  {
    path: 'things',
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
