import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { PagePlaceholderComponent } from './page-placeholder.component';

describe('Page placeholder', () => {
  it('immediately announces loading and delays the decorative archive rows', fakeAsync(() => {
    const fixture = TestBed.createComponent(PagePlaceholderComponent);
    const host: HTMLElement = fixture.nativeElement;
    fixture.componentInstance.label = 'Loading people';
    fixture.detectChanges();
    expect(host.querySelector('[role=status]')?.textContent).toBe('Loading people');
    tick(159);
    fixture.detectChanges();
    expect(host.querySelector('.fd-page')).toBeNull();
    tick(1);
    fixture.detectChanges();
    expect(host.querySelector('.archive[aria-hidden=true] .row')).not.toBeNull();
    expect(host.querySelector('.fd-page')?.textContent?.trim()).toBe('');
  }));

  it('uses distinct profile and home placeholders without interactive controls', fakeAsync(() => {
    const fixture = TestBed.createComponent(PagePlaceholderComponent);
    const host: HTMLElement = fixture.nativeElement;
    tick(160);
    fixture.componentInstance.layout = 'profile';
    fixture.detectChanges();
    expect(host.querySelector('.profile .legend')).not.toBeNull();
    fixture.componentInstance.layout = 'home';
    fixture.detectChanges();
    expect(host.querySelector('.home .cards')).not.toBeNull();
    expect(host.querySelector('input, a, button')).toBeNull();
  }));

  it('cancels the delay if the page is ready immediately', fakeAsync(() => {
    const fixture = TestBed.createComponent(PagePlaceholderComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    fixture.destroy();
    tick(160);
    expect(component.visible).toBeFalse();
  }));
});
