import { CommonModule } from '@angular/common';
import { Component, ElementRef, EventEmitter, HostListener, Input, Output, ViewChild } from '@angular/core';
import { modelLabel } from './models';

@Component({
  selector: 'app-model-filter',
  standalone: true,
  imports: [CommonModule],
  template: `
    <button #trigger class="trigger" type="button" [attr.aria-expanded]="open" [attr.aria-label]="'Model ' + summary"
            (click)="open = !open" (keydown.arrowdown)="focusOptions($event)">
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
export class ModelFilterComponent {
  @Input() models: string[] = [];
  // No explicit model filter means all published models. Choosing a name includes it.
  @Input() selected: string[] = [];
  @Output() selectedChange = new EventEmitter<string[]>();
  @ViewChild('trigger') trigger!: ElementRef<HTMLButtonElement>;
  readonly label = modelLabel;
  open = false;

  constructor(private host: ElementRef<HTMLElement>) {}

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

  focusOptions(event: Event) {
    event.preventDefault();
    this.open = true;
    setTimeout(() => this.host.nativeElement.querySelector<HTMLButtonElement>('.all')?.focus());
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
