import { CommonModule } from '@angular/common';
import { Component, ElementRef, EventEmitter, Input, Output, ViewChild } from '@angular/core';
import { ModelFilterComponent } from './model-filter.component';

@Component({
  selector: 'app-archive',
  standalone: true,
  imports: [CommonModule, ModelFilterComponent],
  template: `
    <main class="fd-page archive">
      <header>
        <p class="fd-kicker">The Archive</p>
        <h1 class="fd-headline">{{ count | number }} {{ kind }} scored by AI</h1>
      </header>
      <div class="controls">
        <input #search type="search" [placeholder]="'Search ' + kind" [attr.aria-label]="'Search ' + kind"
               [value]="query" (input)="reset(); queryChange.emit(search.value)" />
        <app-model-filter *ngIf="models.length" [models]="models" [selected]="selected"
                         (selectedChange)="reset(); selectedChange.emit($event)"></app-model-filter>
      </div>
      <div class="results" #results role="region" [attr.aria-label]="kind + ' scores'" tabindex="0"
           (click)="onTableClick($event)">
        <ng-content></ng-content>
        <p class="empty" *ngIf="!matches">No {{ kind }} match your search.</p>
      </div>
      <span class="sr-only" role="status">{{ matches | number }} results</span>
    </main>
  `,
  styleUrls: ['./archive.component.scss'],
})
export class ArchiveComponent {
  @Input({ required: true }) kind!: 'people' | 'places' | 'things';
  @Input() count = 0;
  @Input() matches = 0;
  @Input() models: string[] = [];
  @Input() selected: string[] = [];
  @Input() query = '';
  @Output() queryChange = new EventEmitter<string>();
  @Output() selectedChange = new EventEmitter<string[]>();
  @ViewChild('results', { static: true }) results!: ElementRef<HTMLElement>;

  reset() {
    this.results.nativeElement.scrollTop = 0;
  }

  onTableClick(event: MouseEvent) {
    if (event.target instanceof Element && event.target.closest('thead')) this.reset();
  }
}
