import { Component, Input } from '@angular/core';
import { SubjectKind } from './icons';

// Keep the chart's footprint without suggesting a score while its data loads.
@Component({
  selector: 'fd-page-placeholder',
  standalone: true,
  templateUrl: './page-placeholder.component.html',
  styleUrls: ['./page-placeholder.component.scss'],
})
export class PagePlaceholderComponent {
  @Input({ required: true }) layout!: SubjectKind;
}
