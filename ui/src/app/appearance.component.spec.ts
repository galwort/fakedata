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

  it('follows system changes until overridden and clears the saved choice on reset', () => {
    const fixture = TestBed.createComponent(AppearanceComponent);
    fixture.detectChanges();
    const appearance = fixture.componentInstance;
    expect(appearance.mode).toBe('system');
    expect(root.dataset['theme']).toBe('dark');
    Object.assign(media, { matches: false });
    media.dispatchEvent(new Event('change'));
    expect(root.dataset['theme']).toBe('light');

    appearance.choose('dark');
    expect(localStorage.getItem(key)).toBe('dark');
    media.dispatchEvent(new Event('change'));
    expect(root.dataset['theme']).toBe('dark');
    appearance.choose('system');
    expect(localStorage.getItem(key)).toBeNull();
    expect(root.dataset['theme']).toBe('light');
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
