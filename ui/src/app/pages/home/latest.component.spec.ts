import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { HomeCard } from './home-data';
import { LatestComponent } from './latest.component';

describe('Latest homepage cards', () => {
  let fixture: ComponentFixture<LatestComponent>;
  let host: HTMLElement;

  function card(kind: HomeCard['kind'], id: string): HomeCard {
    const values = kind === 'things' ? Array(41).fill(.45) : [82, 93, 55, 81, 70, 62];
    return { id, title: id, kind, color: '#008fd5', meta: kind, modifiedMs: 0, values, medians: values };
  }

  const things = Array.from({ length: 7 }, (_, i) => card('things', 'item-' + i));
  const people = [card('people', 'Q123'), card('people', '345')];
  const places = [card('places', '345'), card('places', '456')];

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    fixture = TestBed.createComponent(LatestComponent);
    host = fixture.nativeElement;
    fixture.componentRef.setInput('cards', [...things, ...people, ...places]);
    fixture.detectChanges();
  });

  function links() {
    return Array.from(host.querySelectorAll('a'), link => link.getAttribute('href'));
  }

  it('interleaves the two newest of each kind, preserving distinct IDs and previews', () => {
    expect(host.querySelector('[aria-pressed=true]')!.textContent).toBe('All');
    expect(links()).toEqual(['/on/item-0', '/people/Q123', '/places/345',
      '/on/item-1', '/people/345', '/places/456']);
    const line = host.querySelector('polyline')!.getAttribute('points')!;
    expect(line.split(' ').length).toBe(41);
    expect(line).not.toContain('NaN');
    expect(host.querySelectorAll('a[href="/people/345"] circle').length).toBe(6);
    expect(host.querySelectorAll('a[href="/places/345"] rect').length).toBe(18);
  });

  it('limits dedicated filters to six, fills mixed gaps and recovers when a source drops out', () => {
    const buttons = host.querySelectorAll('button');
    buttons[3].click();
    fixture.detectChanges();
    expect(links()).toEqual(things.slice(0, 6).map(t => '/on/' + t.id));
    buttons[1].click();
    fixture.detectChanges();
    expect(links()).toEqual(['/people/Q123', '/people/345']);
    buttons[2].click();
    fixture.detectChanges();
    expect(links()).toEqual(['/places/345', '/places/456']);
    fixture.componentRef.setInput('cards', [...things, people[0]]);
    fixture.detectChanges();
    expect(buttons[0].getAttribute('aria-pressed')).toBe('true');
    expect(buttons[2].disabled).toBeTrue();
    expect(links()).toEqual(['/on/item-0', '/people/Q123', '/on/item-1',
      '/on/item-2', '/on/item-3', '/on/item-4']);
  });
});
