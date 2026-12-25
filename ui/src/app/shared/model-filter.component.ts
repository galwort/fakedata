import { CommonModule } from '@angular/common';
import { Component, Directive, ElementRef, EventEmitter, HostBinding, HostListener, Input, Output, ViewChild } from '@angular/core';
import { modelLabel } from './models';

// Both menus keep native checkbox navigation and close on focus moving to the other control.
@Directive()
export abstract class FilterMenu {
  @ViewChild('trigger') trigger!: ElementRef<HTMLButtonElement>;
  @HostBinding('class.above') above = false;
  @HostBinding('style.--menu-space') space = '';
  open = false;

  constructor(private host: ElementRef<HTMLElement>) {}

  toggleMenu() {
    this.open = !this.open;
    if (!this.open) return;
    const { top, bottom } = this.trigger.nativeElement.getBoundingClientRect();
    const below = window.innerHeight - bottom;
    const above = top - 64; // fixed masthead
    this.above = below < 300 && above > below;
    this.space = Math.max(170, (this.above ? above : below) - 16) + 'px';
  }

  focusOptions(event: Event) {
    event.preventDefault();
    if (!this.open) this.toggleMenu();
    setTimeout(() => this.host.nativeElement.querySelector<HTMLElement>('.options input[type=search], .options button')?.focus());
  }

  @HostListener('keydown.escape')
  close() {
    this.open = false;
    this.trigger.nativeElement.focus();
  }

  @HostListener('document:pointerdown', ['$event.target'])
  @HostListener('document:focusin', ['$event.target'])
  dismiss(target: EventTarget | null) {
    if (this.open && target instanceof Node && !this.host.nativeElement.contains(target)) this.open = false;
  }
}

@Component({
  selector: 'app-model-filter',
  standalone: true,
  imports: [CommonModule],
  template: `
    <button #trigger class="trigger" type="button" [attr.aria-expanded]="open" [attr.aria-label]="'Model ' + summary"
            (click)="toggleMenu()" (keydown.arrowdown)="focusOptions($event)">
      <span class="label" [class.compact]="summary !== 'ALL'">Model</span>
      <span class="value">{{ summary }}</span>
      <span class="chevron" aria-hidden="true"></span>
    </button>
    <div *ngIf="open" class="options" role="group" aria-label="Models">
      <button class="all" type="button" [attr.aria-pressed]="!selected.length"
              (click)="selectedChange.emit([])">All</button>
      <label *ngFor="let id of models">
        <input type="checkbox" [checked]="selected.includes(id)" (change)="toggle(id)" />
        {{ label(id) }}
      </label>
    </div>
  `,
  styleUrls: ['./model-filter.component.scss'],
})
export class ModelFilterComponent extends FilterMenu {
  @Input() models: string[] = [];
  // No explicit model filter means all published models. Choosing a name includes it.
  @Input() selected: string[] = [];
  @Output() selectedChange = new EventEmitter<string[]>();
  readonly label = modelLabel;

  get summary(): string {
    if (this.selected.length === 1) return modelLabel(this.selected[0]);
    if (!this.selected.length || this.selected.length === this.models.length) return 'ALL';
    return this.selected.length + ' selected';
  }

  toggle(id: string) {
    const next = this.selected.includes(id)
      ? this.selected.filter(value => value !== id)
      : [...this.selected, id];
    this.selectedChange.emit(next);
  }
}
