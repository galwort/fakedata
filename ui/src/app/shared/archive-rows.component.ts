import { Component, Input } from '@angular/core';

// Use the actual table layout so the sticky headings and horizontal scroll
// position survive the arrival of the data.
@Component({
  selector: 'tbody[fd-archive-rows]',
  standalone: true,
  host: { 'aria-hidden': 'true' },
  template: `
    @for (row of rows; track row) {
      <tr>
        <th class="name">
          <div class="pending-name">
            <span class="pending-icon"></span>
            <span class="pending-text" [class.place]="kind === 'places'"></span>
          </div>
        </th>
        @for (index of cells; track index) {
          <td [class.date]="kind === 'things' && index >= cells.length - 2" class="pending-value"></td>
        }
      </tr>
    }
  `,
})
export class ArchiveRowsComponent {
  @Input({ required: true }) kind!: 'people' | 'places' | 'things';
  @Input({ required: true }) set columns(count: number) {
    this.cells = Array.from({ length: count }, (_, i) => i);
  }
  readonly rows = Array.from({ length: 18 }, (_, i) => i);
  cells: number[] = [];
}
