import { Component } from '@angular/core';
import { Router } from '@angular/router';

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  styleUrls: ['app.component.scss'],
})
export class AppComponent {
  constructor(private router: Router) {}

  // Thing detail pages use /on/:topic, outside the /things archive.
  get inThings(): boolean {
    return this.router.isActive('/things', false) || this.router.isActive('/on', false);
  }
}
