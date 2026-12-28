import { TestBed } from '@angular/core/testing';
import { PagePlaceholderComponent } from './page-placeholder.component';

describe('Profile loading', () => {
  it('reserves space immediately for each chart without showing fake scores', () => {
    const fixture = TestBed.createComponent(PagePlaceholderComponent);
    const host: HTMLElement = fixture.nativeElement;
    for (const [layout, selector, count] of [
      ['people', 'svg polygon', 4], ['places', '.bars .track', 6], ['things', '.trend .years i', 5],
    ] as const) {
      fixture.componentRef.setInput('layout', layout);
      fixture.detectChanges();
      expect(host.querySelectorAll(selector).length).toBe(count);
      expect(host.querySelector('[role=status]')?.textContent).toContain('Loading');
      expect(host.querySelector('[aria-hidden=true]')?.textContent?.trim()).toBe('');
      expect(host.querySelector('.legend')).not.toBeNull();
      expect(host.querySelector('input, a, button')).toBeNull();
    }
  });
});
