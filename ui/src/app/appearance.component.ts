import { Component, HostListener, OnDestroy } from '@angular/core';

type Mode = 'system' | 'dark' | 'light';

@Component({
  standalone: true,
  selector: 'fd-appearance',
  templateUrl: './appearance.component.html',
  styleUrls: ['./appearance.component.scss'],
})
export class AppearanceComponent implements OnDestroy {
  readonly system = window.matchMedia('(prefers-color-scheme: dark)');
  mode: Mode = document.documentElement.dataset['appearance'] as Mode || 'system';
  dark = false;

  constructor() {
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

  get actionLabel() {
    return this.dark ? 'Switch to light mode' : 'Switch to dark mode';
  }

  toggle() {
    const next = this.dark ? 'light' : 'dark';
    const device = this.system.matches ? 'dark' : 'light';
    // Switching back to the device theme also restores automatic changes.
    this.mode = next === device ? 'system' : next;
    this.update();
    try {
      if (this.mode === 'system') localStorage.removeItem('fd.appearance');
      else localStorage.setItem('fd.appearance', this.mode);
    } catch { /* Private windows may deny storage. Keep the in-memory setting. */ }
  }

  @HostListener('window:storage', ['$event'])
  sync(event: StorageEvent) {
    if (event.key !== 'fd.appearance' && event.key !== null) return;
    this.mode = event.newValue === 'dark' || event.newValue === 'light' ? event.newValue : 'system';
    this.update();
  }

  ngOnDestroy() { this.system.removeEventListener('change', this.update); }
}
