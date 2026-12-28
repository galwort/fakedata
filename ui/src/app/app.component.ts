import { DOCUMENT } from '@angular/common';
import { Component, Inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, NavigationError, Router } from '@angular/router';
import { takeWhile } from 'rxjs';

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  styleUrls: ['app.component.scss'],
})
export class AppComponent {
  constructor(private router: Router, @Inject(DOCUMENT) doc: Document) {
    // Keep the static placeholder while the first route's code is in flight.
    const loading = doc.getElementById('app-loading');
    if (!loading) return;
    router.events.pipe(
      takeUntilDestroyed(),
      takeWhile(event => !(event instanceof NavigationEnd), true),
    ).subscribe(event => {
      if (event instanceof NavigationError) loading.classList.add('failed');
      if (event instanceof NavigationEnd) loading.remove();
    });
  }

  // Thing detail pages use /on/:topic, outside the /things archive.
  get inThings(): boolean {
    return this.router.isActive('/things', false) || this.router.isActive('/on', false);
  }
}
