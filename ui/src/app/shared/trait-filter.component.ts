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
      @if (kind === 'people') {
        @if (skillOptions; as options) {
          <div class="skill-controls">
            <input type="search" aria-label="Find a skill" placeholder="Find a skill"
                   #search [value]="query" (input)="query = search.value" />
            @if (options.items.length) {
              <label class="select-all">
                <input type="checkbox" [checked]="options.checked" [indeterminate]="options.mixed"
                       (change)="setSkills(options.items, !options.checked)" />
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
            <p role="status">No matching skills.</p>
          }
        }
      } @else {
        <div class="presets">
          <button class="overview" type="button" [attr.aria-pressed]="isOverview"
                  (click)="choose(defaults)">Overview ({{ defaults.length }})</button>
          <button class="all" type="button" [attr.aria-pressed]="selected.length === traits.length"
                  (click)="chooseAll()">All ({{ traits.length }})</button>
        </div>
        @for (group of placeGroups; track group.name) {
          <div role="group" [attr.aria-label]="group.name">
            <h3>{{ group.name }}</h3>
            @for (item of group.items; track item.key) {
              <div class="option">
                <label>
                  <input type="checkbox" [value]="item.key" [checked]="selected.includes(item.key)"
                         [disabled]="selected.length === 1 && selected[0] === item.key" (change)="toggle(item.key)" />
                  {{ item.label }}
                </label>
                <button type="button" class="only" [attr.aria-label]="'Only ' + item.label"
                        (click)="choose([item.key])">Only</button>
              </div>
            }
          </div>
        }
      }
    </div>
  `,
  styleUrls: ['./model-filter.component.scss', './trait-filter.component.scss'],
})
export class TraitFilterComponent extends FilterMenu {
  @Input({ required: true }) kind!: Section;
  @Input() traits: readonly TraitOption[] = [];
  @Input() defaults: readonly string[] = [];
  @Input() selected: readonly string[] = [];
  @Output() selectedChange = new EventEmitter<string[]>();
  query = '';

  get label() { return this.kind === 'people' ? 'Skills' : 'Qualities'; }

  get isOverview() {
    return this.defaults.length === this.selected.length && this.defaults.every(key => this.selected.includes(key));
  }

  get skillOptions() {
    const query = this.query.trim().toLowerCase();
    const items = this.traits.filter(item => item.label.toLowerCase().includes(query))
      .sort((a, b) => a.label.localeCompare(b.label, 'en'));
    const count = items.filter(item => this.selected.includes(item.key)).length;
    return { items, checked: count > 0 && count === items.length, mixed: count > 0 && count < items.length };
  }

  // A search limits the bulk action to the matching rows. Keep all other picks.
  setSkills(items: TraitOption[], checked: boolean) {
    const selected = new Set(this.selected);
    for (const item of items) {
      if (checked) selected.add(item.key);
      else selected.delete(item.key);
    }
    this.emitSelection(selected);
  }

  get placeGroups() {
    const grouped = new Map<string, TraitOption[]>();
    for (const item of this.traits) {
      if (!grouped.has(item.group)) grouped.set(item.group, []);
      grouped.get(item.group)!.push(item);
    }
    return Array.from(grouped, ([name, items]) => ({ name, items }));
  }

  override toggleMenu() {
    this.query = '';
    super.toggleMenu();
  }

  choose(keys: readonly string[]) {
    this.query = '';
    if (keys.length) this.selectedChange.emit([...keys]);
  }

  chooseAll() {
    this.choose(this.traits.map(item => item.key));
  }

  toggle(key: string) {
    const selected = new Set(this.selected);
    if (!selected.delete(key)) selected.add(key);
    this.emitSelection(selected);
  }

  private emitSelection(selected: Set<string>) {
    if (!selected.size && this.kind === 'places') return;
    this.selectedChange.emit(this.traits.map(item => item.key).filter(id => selected.has(id)));
  }
}
