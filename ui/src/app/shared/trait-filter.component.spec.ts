import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PEOPLE_DEFAULTS, PEOPLE_TRAITS } from '../pages/people/people-traits';
import { TraitFilterComponent } from './trait-filter.component';

describe('Characteristic filter', () => {
  let fixture: ComponentFixture<TraitFilterComponent>;
  let filter: TraitFilterComponent;
  let host: HTMLElement;

  beforeEach(() => {
    fixture = TestBed.createComponent(TraitFilterComponent);
    host = fixture.nativeElement;
    filter = fixture.componentInstance;
    filter.kind = 'people';
    filter.traits = PEOPLE_TRAITS;
    filter.defaults = PEOPLE_DEFAULTS;
    filter.selected = PEOPLE_DEFAULTS;
    filter.selectedChange.subscribe(keys => filter.selected = keys);
    fixture.detectChanges();
  });

  function click(selector: string) {
    host.querySelector<HTMLElement>(selector)!.click();
    fixture.detectChanges();
  }

  it('groups all skills, selects in archive order and resets to the six overview skills', () => {
    click('.trigger');
    expect(host.querySelectorAll('input[type=checkbox]').length).toBe(55);
    expect(host.querySelectorAll('input:checked').length).toBe(6);
    expect(host.querySelectorAll('h3').length).toBe(new Set(PEOPLE_TRAITS.map(t => t.group)).size);
    expect(host.querySelector('.overview')?.getAttribute('aria-pressed')).toBe('true');
    click('input[value=acting]');
    click('input[value=clarity]');
    expect(filter.selected).toEqual([...PEOPLE_DEFAULTS.filter(key => key !== 'clarity'), 'acting']);
    expect(host.querySelector('.overview')?.getAttribute('aria-pressed')).toBe('false');
    click('.all');
    expect(filter.selected).toEqual(PEOPLE_TRAITS.map(t => t.key));
    expect(host.querySelectorAll('input:checked').length).toBe(55);
    click('.overview');
    expect(filter.selected).toEqual(PEOPLE_DEFAULTS);
  });

  it('finds and isolates one skill, then allows a second while preventing an empty selection', () => {
    click('.trigger');
    const search = host.querySelector<HTMLInputElement>('input[type=search]')!;
    search.value = 'ACting';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(host.querySelectorAll('label').length).toBe(1);
    click('.only');
    expect(filter.selected).toEqual(['acting']);
    expect(host.querySelector<HTMLInputElement>('input[value=acting]')?.disabled).toBeTrue();
    click('input[value=acting]');
    expect(filter.selected).toEqual(['acting']);
    click('input[value=humor]');
    expect(filter.selected).toEqual(['humor', 'acting']);
    click('input[value=acting]');
    expect(filter.selected).toEqual(['humor']);
  });

  it('uses quality labels for places and preserves selection on Escape and outside press', () => {
    filter.kind = 'places';
    filter.traits = ['Romance', 'Ambition'].map(label => ({ label, key: label.toLowerCase(), group: 'Life' }));
    filter.defaults = filter.selected = ['romance'];
    click('.trigger');
    expect(host.querySelector('.label')?.textContent).toBe('Qualities');
    expect(host.querySelector('input[type=search]')).toBeNull();
    click('input[value=ambition]');
    host.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(filter.open).toBeFalse();
    expect(document.activeElement).toBe(host.querySelector('.trigger'));
    click('.trigger');
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(filter.open).toBeFalse();
    expect(filter.selected).toEqual(['romance', 'ambition']);
  });
});
