import { Component, EventEmitter, Input, Output } from '@angular/core';

@Component({
  standalone: true,
  selector: 'fd-section-header',
  template: `
    <header>
      <h2>{{ heading }}</h2>
      <ng-content />
      @if (shuffleLabel) {
        <button type="button" [attr.aria-label]="shuffleLabel" [title]="shuffleLabel" (click)="shuffle.emit()">
          <svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor"
            stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M2 5h2c4.8 0 6.5 10 11 10h3m-3-3 3 3-3 3M2 15h2c1.6 0 2.9-1.2 4-2.8M12 7.8C13.1 6.2 14.4 5 16 5h2m-3-3 3 3-3 3"/>
          </svg>
          {{ buttonText }}
        </button>
      }
    </header>
  `,
  styleUrls: ['./section-header.component.scss'],
})
export class SectionHeaderComponent {
  @Input({ required: true }) heading = '';
  @Input() shuffleLabel = '';
  @Input() buttonText = '';
  @Output() shuffle = new EventEmitter<void>();
}
