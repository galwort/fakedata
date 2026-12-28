import { CommonModule } from '@angular/common';
import { Component, ElementRef, EventEmitter, Input, Output, ViewChild } from '@angular/core';
import { ModelFilterComponent } from './model-filter.component';
import { TraitFilterComponent, TraitOption } from './trait-filter.component';

@Component({
  selector: 'app-archive',
  standalone: true,
  imports: [CommonModule, ModelFilterComponent, TraitFilterComponent],
  template: `
    <main class="fd-page archive">
      <header>
        <p class="fd-kicker">The Archive</p>
        <h1 class="fd-headline">
          @if (count != null) {
            {{ count | number }} {{ kind }} scored by AI
          } @else if (loading) {
            <span class="pending-count" aria-hidden="true"></span>{{ kind }} scored by AI
          } @else {
            {{ kind | titlecase }}
          }
        </h1>
      </header>
      <div class="controls" *ngIf="loading || count != null"
           [class.paired]="traits.length || (loading && kind !== 'things')">
        <input #search type="search" [placeholder]="'Search ' + kind" [attr.aria-label]="'Search ' + kind"
               [value]="query" (input)="reset(); queryChange.emit(search.value)" />
        <app-model-filter *ngIf="models.length" [class.paired]="traits.length" [models]="models" [selected]="selected"
                         (selectedChange)="reset(); selectedChange.emit($event)"></app-model-filter>
        @if (!models.length && loading) {
          <span class="pending-control" aria-hidden="true">Model</span>
        }
        @if (kind !== 'things' && traits.length) {
          <app-trait-filter [kind]="kind" [traits]="traits" [selected]="selectedTraits"
                            (selectedChange)="resetColumns(); traitsChange.emit($event)"></app-trait-filter>
        } @else if (loading && kind === 'places') {
          <span class="pending-control" aria-hidden="true">Qualities</span>
        }
      </div>
      <p class="empty" *ngIf="error" role="status">{{ error }}</p>
      <div class="results" [attr.aria-busy]="loading" #results role="region" [attr.aria-label]="kind + ' scores'" tabindex="0"
           (click)="onTableClick($event)">
        <ng-content></ng-content>
        <p class="empty" *ngIf="!loading && !error && !matches">No {{ kind }} match your search.</p>
      </div>
      <span class="sr-only" role="status">
        @if (loading) { Loading {{ kind }} } @else if (!error) { {{ matches | number }} results }
      </span>
    </main>
  `,
  styleUrls: ['./archive.component.scss'],
})
export class ArchiveComponent {
  @Input({ required: true }) kind!: 'people' | 'places' | 'things';
  @Input() count?: number;
  @Input() loading = false;
  @Input() error = '';
  @Input() matches = 0;
  @Input() models: string[] = [];
  @Input() selected: string[] = [];
  @Input() traits: readonly TraitOption[] = [];
  @Input() selectedTraits: readonly string[] = [];
  @Input() query = '';
  @Output() queryChange = new EventEmitter<string>();
  @Output() selectedChange = new EventEmitter<string[]>();
  @Output() traitsChange = new EventEmitter<string[]>();
  @ViewChild('results', { static: true }) results!: ElementRef<HTMLElement>;

  reset() {
    this.results.nativeElement.scrollTop = 0;
  }

  resetColumns() {
    this.reset();
    this.results.nativeElement.scrollLeft = 0;
  }

  onTableClick(event: MouseEvent) {
    if (event.target instanceof Element && event.target.closest('thead')) this.reset();
  }
}
