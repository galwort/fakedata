import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { SiteSearchComponent } from './site-search.component';

describe('Site search', () => {
  function render(compact: boolean) {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(SiteSearchComponent);
    const component = fixture.componentInstance;
    const host: HTMLElement = fixture.nativeElement;
    spyOnProperty(component.compact, 'matches').and.returnValue(compact);
    // The built-in page links exercise the controls without a network request.
    spyOn(component, 'load').and.resolveTo();
    fixture.detectChanges();
    const field = host.querySelector('input')!;
    const search = (value: string) => {
      field.value = value;
      field.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };
    const key = (value: string) => {
      field.dispatchEvent(new KeyboardEvent('keydown', { key: value, bubbles: true }));
      fixture.detectChanges();
    };
    return { fixture, host, field, search, key };
  }

  it('opens a desktop list, selects a result and dismisses on outside interaction', () => {
    const { fixture, host, field, search, key } = render(false);
    const navigate = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    expect(host.querySelector('dialog')).toBeNull();
    field.focus();
    search('p');
    key('ArrowDown');
    key('ArrowDown');
    expect(field.getAttribute('aria-activedescendant')).toBe('hit-1');
    expect(host.querySelector('[aria-selected=true]')?.getAttribute('href')).toBe('/places');
    key('Enter');
    expect(navigate).toHaveBeenCalledWith('/places');
    expect(field.value).toBe('');
    expect(host.querySelector('[role=listbox]')).toBeNull();
    field.focus();
    search('no such page');
    expect(host.querySelector('[role=status]')?.textContent).toContain('No results');
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    fixture.detectChanges();
    expect(host.querySelector('[role=listbox]')).toBeNull();
  });

  it('uses a modal on phones and keeps the search field focused after clearing', () => {
    const { fixture, host, field, search, key } = render(true);
    const modal = host.querySelector('dialog')!;
    const trigger = host.querySelector<HTMLButtonElement>('.opener')!;
    trigger.focus();
    trigger.click();
    fixture.detectChanges();
    expect(modal.open).toBeTrue();
    expect(document.activeElement).toBe(field);
    search('about');
    host.querySelector<HTMLButtonElement>('.clear')!.click();
    fixture.detectChanges();
    expect(field.value).toBe('');
    expect(document.activeElement).toBe(field);
    key('Escape');
    expect(modal.open).toBeFalse();
    expect(document.activeElement).toBe(trigger);
  });
});
