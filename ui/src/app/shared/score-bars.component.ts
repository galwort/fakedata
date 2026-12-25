import { Component, Input } from '@angular/core';
import { Axis } from './profile-scores';

@Component({
  standalone: true,
  selector: 'fd-score-bars',
  template: `
    <div class="ticks" aria-hidden="true">
      <span>Out of 100</span>
      <div class="scale">
        @for (tick of [0, 25, 50, 75, 100]; track tick) {
          <span [style.left.%]="tick">{{ tick }}</span>
        }
      </div>
      <div class="values"><strong>Average</strong><span>Median</span></div>
    </div>
    @for (axis of axes; track axis.key) {
      <div class="row" [attr.data-key]="axis.key">
        <span class="label">{{ axis.label }}</span>
        <div class="plot" aria-hidden="true">
          <div class="bar" [style.width.%]="axis.value" [style.background]="color"></div>
          <span class="marker" [style.left.%]="axis.median"></span>
        </div>
        <div class="values">
          <strong><span class="sr">Average score </span>{{ axis.value.toFixed(1) }}</strong>
          <span><span class="sr">Median </span>{{ axis.median.toFixed(1) }}</span>
        </div>
      </div>
    }
  `,
  styleUrls: ['./score-bars.component.scss'],
})
export class ScoreBarsComponent {
  @Input({ required: true }) axes!: Axis[];
  @Input({ required: true }) color!: string;
}
