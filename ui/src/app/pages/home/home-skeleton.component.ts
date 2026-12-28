import { Component, Input } from '@angular/core';

@Component({
  selector: 'fd-home-skeleton',
  standalone: true,
  template: `
    @if (layout === 'card') {
      <div class="card">
        <i class="icon"></i>
        <div><i></i><i class="meta"></i></div>
        <i class="preview"></i>
      </div>
    } @else {
      <div class="heading"><i></i><i></i></div>
      @if (layout === 'ranking') {
        @for (row of [1,2,3,4,5]; track row) {
          <div class="row"><i class="icon"></i><i></i><i></i></div>
        }
      } @else {
        <i class="title"></i>
        <div class="plot"></div>
        <i class="caption"></i>
      }
    }
  `,
  styleUrls: ['./home-skeleton.component.scss'],
})
export class HomeSkeletonComponent {
  @Input({required: true}) layout!: 'comparison' | 'ranking' | 'card';
}
