import { Component, ElementRef, HostListener, OnDestroy, ViewChild } from '@angular/core';

type Mode = 'system' | 'dark' | 'light';

@Component({
  standalone: true,
  selector: 'fd-appearance',
  templateUrl: './appearance.component.html',
  styleUrls: ['./appearance.component.scss'],
})
export class AppearanceComponent implements OnDestroy {
  @ViewChild('trigger') trigger!: ElementRef<HTMLButtonElement>;
  readonly system = window.matchMedia('(prefers-color-scheme: dark)');
  readonly modes: { id: Mode; name: string }[] = [
    { id: 'system', name: 'System' },
    { id: 'light', name: 'Light' },
    { id: 'dark', name: 'Dark' },
  ];
  mode: Mode = document.documentElement.dataset['appearance'] as Mode || 'system';
  dark = false;
  open = false;

  constructor(private host: ElementRef<HTMLElement>) {
    this.update();
    this.system.addEventListener('change', this.update);
  }

  readonly update = () => {
    this.dark = this.mode === 'dark' || (this.mode === 'system' && this.system.matches);
    const root = document.documentElement;
    root.dataset['theme'] = this.dark ? 'dark' : 'light';
    root.dataset['appearance'] = this.mode;
    root.style.colorScheme = root.dataset['theme'];
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', this.dark ? '#0e0f11' : '#1a1a1a');
  };

  choose(mode: Mode) {
    this.mode = mode;
    this.update();
    try {
      if (mode === 'system') localStorage.removeItem('fd.appearance');
      else localStorage.setItem('fd.appearance', mode);
    } catch { /* Private windows may deny storage. Keep the in-memory setting. */ }
    this.dismiss();
  }

  @HostListener('window:storage', ['$event'])
  sync(event: StorageEvent) {
    if (event.key !== 'fd.appearance' && event.key !== null) return;
    this.mode = event.newValue === 'dark' || event.newValue === 'light' ? event.newValue : 'system';
    this.update();
  }

  @HostListener('document:pointerdown', ['$event'])
  @HostListener('document:focusin', ['$event'])
  outside(event: Event) {
    if (!event.composedPath().includes(this.host.nativeElement)) this.open = false;
  }

  @HostListener('document:keydown.escape')
  dismiss() {
    if (this.open) {
      this.open = false;
      this.trigger.nativeElement.focus({ preventScroll: true });
    }
  }

  ngOnDestroy() { this.system.removeEventListener('change', this.update); }
}
