import { CommonModule } from '@angular/common';
import { AfterViewInit, Component, ContentChild, ElementRef, EventEmitter, Input, NgZone, OnDestroy, Output, ViewChild } from '@angular/core';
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
      <div class="table-frame">
        <div class="results" [attr.aria-busy]="loading" #results role="region" [attr.aria-label]="kind + ' scores'" tabindex="0"
             (click)="onTableClick($event)">
          <ng-content></ng-content>
          <p class="empty" *ngIf="!loading && !error && !matches">No {{ kind }} match your search.</p>
        </div>
        @if (separateTrack) {
          <div class="track" #track aria-hidden="true" tabindex="-1"><div></div></div>
        }
      </div>
      <span class="sr-only" role="status">
        @if (loading) { Loading {{ kind }} } @else if (!error) { {{ matches | number }} results }
      </span>
    </main>
  `,
  styleUrls: ['./archive.component.scss'],
})
export class ArchiveComponent implements AfterViewInit, OnDestroy {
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
  @ViewChild('track') track?: ElementRef<HTMLElement>;
  readonly separateTrack = !CSS.supports('selector(::-webkit-scrollbar-track:vertical)');

  constructor(private zone: NgZone) {}

  // The same scroll container keeps column widths and horizontal scrolling in
  // sync. Reserve only the actual height of the sticky row, even when it wraps.
  private header?: HTMLElement;
  private readonly sizes = new ResizeObserver(() => {
    const results = this.results.nativeElement;
    const frame = results.parentElement!;
    const height = this.header?.getBoundingClientRect().height ?? 0;
    frame.style.setProperty('--header-height', height + 'px');
    frame.style.setProperty('--gutter-width', (results.offsetWidth - results.clientWidth) + 'px');
    const track = this.track?.nativeElement;
    if (track) {
      track.style.bottom = (results.offsetHeight - results.clientHeight) + 'px';
      track.style.setProperty('--scroll-range', (results.scrollHeight - results.clientHeight) + 'px');
      track.scrollTop = results.scrollTop;
    }
  });

  @ContentChild('archiveHeader')
  set archiveHeader(header: ElementRef<HTMLTableSectionElement> | undefined) {
    this.sizes.disconnect();
    this.header = header?.nativeElement;
    if (!this.header) return;
    this.sizes.observe(this.header);
    this.sizes.observe(this.results.nativeElement);
    if (this.separateTrack) {
      this.sizes.observe(this.header.closest('table')!);
    }
  }

  ngAfterViewInit() {
    // Firefox has no track margins. Put a native scroller in its reserved
    // gutter, leaving keyboard, touch and horizontal scrolling on the table.
    const track = this.track?.nativeElement;
    if (!track) return;
    const results = this.results.nativeElement;
    this.zone.runOutsideAngular(() => {
      // Don't echo a programmatic update back to its source. Doing so would
      // interrupt native momentum scrolling and animated Home/End key jumps.
      let position = results.scrollTop;
      const sync = (from: HTMLElement, to: HTMLElement) => {
        if (from.scrollTop === position) return;
        position = from.scrollTop;
        to.scrollTop = position;
      };
      results.onscroll = () => sync(results, track);
      track.onscroll = () => sync(track, results);
    });
  }

  ngOnDestroy() {
    this.sizes.disconnect();
    if (this.track) {
      this.track.nativeElement.onscroll = null;
      this.results.nativeElement.onscroll = null;
    }
  }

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
