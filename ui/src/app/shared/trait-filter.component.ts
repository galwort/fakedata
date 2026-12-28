import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FilterMenu } from './model-filter.component';
import { Section, Trait } from './profile-filters';

export type TraitOption = Pick<Trait, 'key' | 'label' | 'group'>;

@Component({
  selector: 'app-trait-filter',
  standalone: true,
  imports: [CommonModule],
  template: `
    <button #trigger class="trigger" type="button" [attr.aria-expanded]="open"
            [attr.aria-label]="label + ', ' + selected.length + ' of ' + traits.length + ' selected'"
            (click)="toggleMenu()" (keydown.arrowdown)="focusOptions($event)">
      <span class="label">{{ label }}</span>
      <span class="value">{{ selected.length }} / {{ traits.length }}</span>
      <span class="chevron" aria-hidden="true"></span>
    </button>
    <div *ngIf="open" class="options" role="group" [attr.aria-label]="label">
      @if (filteredOptions; as options) {
        <div class="skill-controls">
          <input type="search" [attr.aria-label]="searchLabel" [placeholder]="searchLabel"
                 #search [value]="query" (input)="query = search.value" />
          @if (options.items.length) {
            <label class="select-all">
              <input type="checkbox" [checked]="options.checked" [indeterminate]="options.mixed"
                     (change)="setOptions(options.items, !options.checked)" />
              {{ query.trim() ? 'Select all matches' : 'Select all' }}
            </label>
          }
        </div>
        @for (item of options.items; track item.key) {
          <div class="option">
            <label>
              <input type="checkbox" [value]="item.key" [checked]="selected.includes(item.key)"
                     (change)="toggle(item.key)" />
              {{ item.label }}
            </label>
          </div>
        } @empty {
          <p role="status">No matching {{ label.toLowerCase() }}.</p>
        }
      }
    </div>
  `,
  styleUrls: ['./model-filter.component.scss', './trait-filter.component.scss'],
})
export class TraitFilterComponent extends FilterMenu {
  @Input({ required: true }) kind!: Section;
  @Input() traits: readonly TraitOption[] = [];
  @Input() selected: readonly string[] = [];
  @Output() selectedChange = new EventEmitter<string[]>();
  query = '';

  get label() { return this.kind === 'people' ? 'Skills' : 'Qualities'; }

  get searchLabel() { return this.kind === 'people' ? 'Find a skill' : 'Find a quality'; }

  get filteredOptions() {
    const query = this.query.trim().toLowerCase();
    const items = this.traits.filter(item => item.label.toLowerCase().includes(query))
      .sort((a, b) => a.label.localeCompare(b.label, 'en'));
    const count = items.filter(item => this.selected.includes(item.key)).length;
    return { items, checked: count > 0 && count === items.length, mixed: count > 0 && count < items.length };
  }

  // A search limits the bulk action to the matching rows. Keep all other picks.
  setOptions(items: TraitOption[], checked: boolean) {
    const selected = new Set(this.selected);
    for (const item of items) {
      if (checked) selected.add(item.key);
      else selected.delete(item.key);
    }
    this.emitSelection(selected);
  }

  override toggleMenu() {
    this.query = '';
    super.toggleMenu();
  }

  toggle(key: string) {
    const selected = new Set(this.selected);
    if (!selected.delete(key)) selected.add(key);
    this.emitSelection(selected);
  }

  private emitSelection(selected: Set<string>) {
    this.selectedChange.emit(this.traits.map(item => item.key).filter(id => selected.has(id)));
  }
}
