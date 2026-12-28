import { TestBed } from '@angular/core/testing';
import { AppearanceComponent } from './appearance.component';

describe('AppearanceComponent', () => {
  const root = document.documentElement;
  const key = 'fd.appearance';
  let media: MediaQueryList;

  beforeEach(() => {
    media = Object.assign(new EventTarget(), { matches: true }) as MediaQueryList;
    spyOn(window, 'matchMedia').and.returnValue(media);
    TestBed.configureTestingModule({ imports: [AppearanceComponent] });
  });

  afterEach(() => {
    delete root.dataset['theme'];
    delete root.dataset['appearance'];
    root.style.removeProperty('color-scheme');
    localStorage.removeItem(key);
  });

  it('toggles immediately with one button and resumes system changes when switched back', () => {
    const fixture = TestBed.createComponent(AppearanceComponent);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    const button = host.querySelector('button')!;
    expect(host.querySelectorAll('button').length).toBe(1);
    expect(button.hasAttribute('aria-expanded')).toBeFalse();
    expect(button.getAttribute('aria-label')).toBe('Switch to light mode');
    expect(root.dataset['theme']).toBe('dark');

    button.click();
    fixture.detectChanges();
    expect(root.dataset['theme']).toBe('light');
    expect(root.style.colorScheme).toBe('light');
    expect(localStorage.getItem(key)).toBe('light');
    expect(button.getAttribute('aria-label')).toBe('Switch to dark mode');
    expect(host.querySelectorAll('button').length).toBe(1);

    button.click();
    expect(root.dataset['theme']).toBe('dark');
    expect(root.dataset['appearance']).toBe('system');
    expect(localStorage.getItem(key)).toBeNull();
    Object.assign(media, { matches: false });
    media.dispatchEvent(new Event('change'));
    expect(root.dataset['theme']).toBe('light');

    button.click();
    expect(localStorage.getItem(key)).toBe('dark');
    media.dispatchEvent(new Event('change'));
    expect(root.dataset['theme']).toBe('dark');
  });

  it('still switches themes when storage is unavailable', () => {
    spyOn(Storage.prototype, 'setItem').and.throwError('Storage disabled');
    const fixture = TestBed.createComponent(AppearanceComponent);
    fixture.detectChanges();
    fixture.nativeElement.querySelector('button').click();
    expect(root.dataset['theme']).toBe('light');
    expect(localStorage.getItem(key)).toBeNull();
  });

  it('respects the initial page theme and synchronizes a change from another tab', () => {
    root.dataset['appearance'] = 'light';
    const fixture = TestBed.createComponent(AppearanceComponent);
    fixture.detectChanges();
    expect(root.dataset['theme']).toBe('light');
    window.dispatchEvent(new StorageEvent('storage', { key, newValue: 'dark' }));
    expect(fixture.componentInstance.mode).toBe('dark');
    expect(root.dataset['theme']).toBe('dark');
    window.dispatchEvent(new StorageEvent('storage', { key, newValue: null }));
    expect(fixture.componentInstance.mode).toBe('system');
  });
});
