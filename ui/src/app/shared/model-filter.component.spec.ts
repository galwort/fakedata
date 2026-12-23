import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ModelFilterComponent } from './model-filter.component';

describe('Archive model filter', () => {
  let fixture: ComponentFixture<ModelFilterComponent>;
  let filter: ModelFilterComponent;
  let host: HTMLElement;

  beforeEach(() => {
    fixture = TestBed.createComponent(ModelFilterComponent);
    filter = fixture.componentInstance;
    host = fixture.nativeElement;
    filter.models = ['gpt-6.2-astra', 'claude-fable-5-2'];
    filter.selectedChange.subscribe(ids => filter.selected = ids);
    fixture.detectChanges();
  });

  function click(selector: string) {
    host.querySelector<HTMLElement>(selector)!.click();
    fixture.detectChanges();
  }

  it('defaults to All and allows individual, combined and reset selections', () => {
    const summary = () => host.querySelector('.value')?.textContent;
    expect(summary()).toBe('ALL');
    click('.trigger');
    expect(host.querySelector('.all')?.getAttribute('aria-pressed')).toBe('true');
    click('input');
    expect(filter.selected).toEqual(['gpt-6.2-astra']);
    expect(summary()).toBe('GPT-6.2 Astra');
    click('label:last-child input');
    expect(host.querySelectorAll('input:checked').length).toBe(2);
    expect(summary()).toBe('ALL');
    click('input');
    expect(summary()).toBe('Claude Fable 5.2');
    click('.all');
    expect(filter.selected).toEqual([]);
    expect(summary()).toBe('ALL');
  });

  it('shows the model name even when only one model has published data', () => {
    filter.models = ['gpt-4o'];
    click('.trigger');
    click('input');
    expect(host.querySelector('.value')?.textContent).toBe('GPT-4o');
    click('input');
    expect(filter.selected).toEqual([]);
  });

  it('closes on Escape or an outside press without losing a selection', () => {
    click('.trigger');
    click('input');
    host.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}));
    fixture.detectChanges();
    expect(filter.open).toBeFalse();
    expect(document.activeElement).toBe(host.querySelector('.trigger'));
    click('.trigger');
    document.body.dispatchEvent(new Event('pointerdown', {bubbles: true}));
    expect(filter.open).toBeFalse();
    expect(filter.selected).toEqual(['gpt-6.2-astra']);
  });
});
