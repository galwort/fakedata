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

  it('lists skills alphabetically with six defaults and no headings or presets', () => {
    const order = PEOPLE_TRAITS.map(t => t.key);
    click('.trigger');
    expect(host.querySelectorAll('input[type=checkbox]').length).toBe(55);
    expect(host.querySelectorAll('input:checked').length).toBe(6);
    expect(host.querySelector('h3, .options [role=group]')).toBeNull();
    const labels = Array.from(host.querySelectorAll('label'), el => el.textContent!.trim());
    expect(labels).toEqual(PEOPLE_TRAITS.map(t => t.label).sort((a, b) => a.localeCompare(b, 'en')));
    expect(PEOPLE_TRAITS.map(t => t.key)).toEqual(order);
    expect(host.querySelector('.presets, .overview, .all')).toBeNull();
    expect(host.querySelector('.options')?.firstElementChild?.matches('input[type=search]')).toBeTrue();
    expect(Array.from(host.querySelectorAll<HTMLInputElement>('input:checked'), el => el.value).sort())
      .toEqual([...PEOPLE_DEFAULTS].sort());
    click('input[value=acting]');
    click('input[value=' + PEOPLE_DEFAULTS[0] + ']');
    expect(filter.selected).toEqual([...PEOPLE_DEFAULTS.slice(1), 'acting']);
    click('.trigger');
    click('.trigger');
    expect(host.querySelector<HTMLInputElement>('input[value=acting]')?.checked).toBeTrue();
  });

  it('searches visible skill names only', () => {
    click('.trigger');
    filter.query = 'Physical and performance';
    fixture.detectChanges();
    expect(host.querySelectorAll('label').length).toBe(0);
    expect(host.querySelector('[role=status]')?.textContent).toContain('No matching skills');
    filter.query = '  PERFORMANCE ';
    fixture.detectChanges();
    expect(host.querySelectorAll('label').length).toBe(1);
    expect(host.querySelector('label')?.textContent?.trim()).toBe('Performance stamina');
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
    expect(host.querySelector('h3')?.textContent).toBe('Life');
    expect(host.querySelector('label')?.textContent?.trim()).toBe('Romance');
    expect(host.querySelector('input[type=search]')).toBeNull();
    click('.all');
    expect(filter.selected).toEqual(['romance', 'ambition']);
    click('.overview');
    expect(filter.selected).toEqual(['romance']);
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
