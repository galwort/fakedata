import { NgTemplateOutlet } from '@angular/common';
import { Component, ElementRef, HostListener, OnDestroy, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationStart, Router, RouterLink } from '@angular/router';
import { SearchHit, searchIndex, searchMatches } from './search-index';
import { SparkleComponent } from './sparkle.component';
import { SubjectIconComponent } from './subject-icon.component';

@Component({
  standalone: true,
  selector: 'app-site-search',
  imports: [NgTemplateOutlet, RouterLink, SparkleComponent, SubjectIconComponent],
  templateUrl: './site-search.component.html',
  styleUrls: ['./site-search.component.scss', './search-results.scss'],
})
export class SiteSearchComponent implements OnDestroy {
  @ViewChild('modal') modal?: ElementRef<HTMLDialogElement>;
  @ViewChild('field') field?: ElementRef<HTMLInputElement>;
  @ViewChild('panel') panel?: ElementRef<HTMLElement>;
  readonly compact = window.matchMedia('(max-width: 720px)');
  readonly labels = { people: 'Person', places: 'Place', things: 'Thing', page: 'Page' };
  open = false;
  query = '';
  loading = false;
  failed = false;
  hits: SearchHit[] = [];
  active = -1;
  limit = 20;
  private index = searchIndex([]);
  private loaded = false;
  private suggestions: SearchHit[] = [];

  constructor(private host: ElementRef<HTMLElement>, private router: Router) {
    router.events.pipe(takeUntilDestroyed()).subscribe(event => {
      if (event instanceof NavigationStart && this.open) this.close();
    });
    this.compact.addEventListener('change', this.close);
  }

  ngOnDestroy() {
    this.compact.removeEventListener('change', this.close);
    window.visualViewport?.removeEventListener('resize', this.fitKeyboard);
  }

  // A phone's software keyboard can leave the layout viewport at full height.
  private readonly fitKeyboard = () => {
    if (this.modal && window.visualViewport) {
      this.modal.nativeElement.style.height = window.visualViewport.height + 'px';
    }
  };

  show() {
    if (this.open) return;
    this.open = true;
    this.suggestions = [];
    this.filter('');
    if (this.modal) {
      this.fitKeyboard();
      window.visualViewport?.addEventListener('resize', this.fitKeyboard);
      this.modal.nativeElement.showModal();
    }
    if (!this.loaded && !this.loading) this.load();
  }

  readonly close = () => {
    this.open = false;
    this.query = '';
    this.active = -1;
    this.hits = [];
    window.visualViewport?.removeEventListener('resize', this.fitKeyboard);
    this.modal?.nativeElement.close();
    this.field?.nativeElement.blur();
  };

  @HostListener('document:pointerdown', ['$event.target'])
  @HostListener('document:focusin', ['$event.target'])
  dismiss(target: EventTarget | null) {
    if (this.open && !this.modal && target instanceof Node && !this.host.nativeElement.contains(target)) this.close();
  }

  @HostListener('keydown.escape', ['$event'])
  escape(event: Event) {
    if (!this.open) return;
    event.preventDefault();
    this.close();
  }

  async load() {
    this.loading = true;
    this.failed = false;
    try {
      const { loadSearchEntries } = await import('./search-data');
      await loadSearchEntries(entries => {
        this.index = searchIndex(entries);
        if (this.open) this.refresh();
      });
      this.loaded = true;
    } catch {
      this.failed = true;
    } finally {
      this.loading = false;
    }
  }

  filter(value: string) {
    this.query = value;
    this.limit = 20;
    this.active = -1;
    this.refresh();
    this.panel?.nativeElement.scrollTo(0, 0);
  }

  private refresh() {
    const selected = this.hits[this.active];
    if (this.query.trim()) {
      this.hits = searchMatches(this.index, this.query);
    } else {
      // Append suggestions as archives arrive. Never swap a link under a pointer.
      for (const kind of ['people', 'places', 'things']) {
        if (this.suggestions.some(hit => hit.entry.kind === kind)) continue;
        const choices = this.index.filter(hit => hit.entry.kind === kind);
        if (choices.length) this.suggestions.push(choices[Math.floor(Math.random() * choices.length)]);
      }
      this.hits = this.suggestions;
    }
    if (selected) this.active = this.hits.slice(0, this.limit).findIndex(hit => hit.path === selected.path);
  }

  move(event: Event, delta: number) {
    event.preventDefault();
    const count = Math.min(this.hits.length, this.limit);
    if (!count) return;
    this.active = this.active < 0 && delta < 0 ? count - 1 : (this.active + delta + count) % count;
    this.panel?.nativeElement.querySelector('#hit-' + this.active)?.scrollIntoView({ block: 'nearest' });
  }

  choose(event: Event) {
    if ((event instanceof KeyboardEvent && event.isComposing) || (this.active < 0 && !this.query.trim())) return;
    const hit = this.hits[Math.max(this.active, 0)];
    if (!hit) return;
    event.preventDefault();
    this.close();
    this.router.navigateByUrl(hit.path);
  }
}
