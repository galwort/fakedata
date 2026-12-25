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
      <div class="presets">
        <button class="overview" type="button" [attr.aria-pressed]="isOverview"
                (click)="choose(defaults)">Overview ({{ defaults.length }})</button>
        <button class="all" type="button" [attr.aria-pressed]="selected.length === traits.length"
                (click)="chooseAll()">All ({{ traits.length }})</button>
        <input *ngIf="kind === 'people'" type="search" aria-label="Find a skill" placeholder="Find a skill"
               #search [value]="query" (input)="query = search.value" />
      </div>
      @for (group of groups; track group.name) {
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
      } @empty {
        <p role="status">No matching skills.</p>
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

  get groups() {
    const query = this.query.trim().toLowerCase();
    const grouped = new Map<string, TraitOption[]>();
    for (const item of this.traits) {
      if (query && !item.label.toLowerCase().includes(query) && !item.group.toLowerCase().includes(query)) continue;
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
    if (selected.size) this.selectedChange.emit(this.traits.map(item => item.key).filter(id => selected.has(id)));
  }
}
