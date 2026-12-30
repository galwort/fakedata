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
    expect(host.querySelectorAll('.option input[type=checkbox]').length).toBe(38);
    expect(host.querySelectorAll('input:checked').length).toBe(6);
    expect(host.querySelector('h3, .options [role=group]')).toBeNull();
    const labels = Array.from(host.querySelectorAll('.option label'), el => el.textContent!.trim());
    expect(labels).toEqual([
      'Adaptability', 'Ambition', 'Assertiveness', 'Candor', 'Charisma', 'Clarity', 'Communication',
      'Confidence', 'Cooking', 'Creativity', 'Curiosity', 'Delegation', 'Empathy', 'Experimentation',
      'Extroversion', 'Facilitation', 'Focus', 'Humility', 'Humor', 'Improvisation', 'Independence',
      'Inquiry', 'Intelligence', 'Memory', 'Musicianship', 'Negotiation', 'Optimism', 'Patience',
      'Persuasion', 'Planning', 'Reasoning', 'Resourcefulness', 'Self-discipline', 'Sensitivity',
      'Storytelling', 'Teaching', 'Team coordination', 'Warmth',
    ]);
    expect(PEOPLE_TRAITS.map(t => t.key)).toEqual(order);
    expect(host.querySelector('.presets, .overview, .all, .only')).toBeNull();
    expect(host.querySelector('.skill-controls')?.firstElementChild?.matches('input[type=search]')).toBeTrue();
    expect(Array.from(host.querySelectorAll<HTMLInputElement>('input:checked'), el => el.value).sort())
      .toEqual([...PEOPLE_DEFAULTS].sort());
    click('input[value=adaptability]');
    click('input[value=' + PEOPLE_DEFAULTS[0] + ']');
    expect(filter.selected).toEqual([...PEOPLE_DEFAULTS.slice(1), 'adaptability']);
    click('.trigger');
    click('.trigger');
    expect(host.querySelector<HTMLInputElement>('input[value=adaptability]')?.checked).toBeTrue();
  });

  it('distinguishes new skills from older skills with related internal keys', () => {
    filter.selected = [];
    click('.trigger');
    for (const [label, key] of [
      ['Empathy', 'empathy_response'], ['Teaching', 'explanation'], ['Team coordination', 'coordination'],
      ['Curiosity', 'curiosity_interest'], ['Inquiry', 'curiosity'], ['Intelligence', 'intelligence'],
    ]) {
      filter.query = label;
      fixture.detectChanges();
      const matches = host.querySelectorAll<HTMLInputElement>('.option input');
      expect(matches.length).toBe(1);
      expect(matches[0].value).toBe(key);
      click('.option input');
      expect(filter.selected).toContain(key);
    }
  });

  it('searches visible skill names only', () => {
    click('.trigger');
    for (const query of ['Physical and performance', 'Performance stamina', 'Perspective-taking', 'Reframing']) {
      filter.query = query;
      fixture.detectChanges();
      expect(host.querySelectorAll('.option label').length).toBe(0);
      expect(host.querySelector('[role=status]')?.textContent).toContain('No matching skills');
    }
    filter.query = '  PLANNING ';
    fixture.detectChanges();
    expect(host.querySelectorAll('.option label').length).toBe(1);
    expect(host.querySelector('.option label')?.textContent?.trim()).toBe('Planning');
  });

  it('toggles from mixed to all to none and allows one skill to be selected or cleared', () => {
    click('.trigger');
    const all = host.querySelector<HTMLInputElement>('.select-all input')!;
    expect(all.indeterminate).toBeTrue();
    click('.select-all input');
    expect(filter.selected).toEqual(PEOPLE_TRAITS.map(t => t.key));
    expect(all.checked).toBeTrue();
    expect(all.indeterminate).toBeFalse();
    click('.select-all input');
    expect(filter.selected).toEqual([]);
    expect(all.checked).toBeFalse();
    expect(all.indeterminate).toBeFalse();
    click('input[value=adaptability]');
    expect(filter.selected).toEqual(['adaptability']);
    expect(all.indeterminate).toBeTrue();
    click('input[value=adaptability]');
    expect(filter.selected).toEqual([]);
  });

  it('applies Select all to search matches without disturbing hidden selections', () => {
    click('.trigger');
    const search = host.querySelector<HTMLInputElement>('input[type=search]')!;
    search.value = 'NegoTIation';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(host.querySelector('.select-all')?.textContent?.trim()).toBe('Select all matches');
    click('.select-all input');
    expect(filter.selected).toEqual([...PEOPLE_DEFAULTS, 'negotiation']);
    expect(search.value).toBe('NegoTIation');
    click('.select-all input');
    expect(filter.selected).toEqual(PEOPLE_DEFAULTS);
  });

  it('lists qualities alphabetically for places and preserves selection on Escape and outside press', () => {
    filter.kind = 'places';
    filter.traits = ['Romance', 'Ambition'].map(label => ({ label, key: label.toLowerCase(), group: 'Life' }));
    filter.selected = ['romance'];
    click('.trigger');
    expect(host.querySelector('.label')?.textContent).toBe('Qualities');
    expect(host.querySelector('h3, .options [role=group], .presets, .overview, .all, .only')).toBeNull();
    const labels = Array.from(host.querySelectorAll('.option label'), el => el.textContent!.trim());
    expect(labels).toEqual(['Ambition', 'Romance']);
    expect(host.querySelector<HTMLInputElement>('input[type=search]')?.placeholder).toBe('Find a quality');
    expect(host.querySelector<HTMLInputElement>('.select-all input')?.indeterminate).toBeTrue();
    click('.select-all input');
    expect(filter.selected).toEqual(['romance', 'ambition']);
    click('.select-all input');
    expect(filter.selected).toEqual([]);
    click('input[value=romance]');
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
