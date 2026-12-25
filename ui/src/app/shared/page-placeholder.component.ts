import { Component, Input, OnDestroy } from '@angular/core';

@Component({
  selector: 'fd-page-placeholder',
  standalone: true,
  templateUrl: './page-placeholder.component.html',
  styleUrls: ['./page-placeholder.component.scss'],
})
export class PagePlaceholderComponent implements OnDestroy {
  @Input() layout: 'archive' | 'profile' | 'home' = 'archive';
  @Input() label = 'Loading';

  // Announce loading immediately, but skip the visual placeholder on fast visits.
  visible = false;
  private readonly delay = setTimeout(() => this.visible = true, 160);

  ngOnDestroy() {
    clearTimeout(this.delay);
  }
}
