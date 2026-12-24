import { ChangeDetectionStrategy, Component, Input, OnChanges } from '@angular/core';
import { iconSvg, SubjectKind } from './icons';
import { SparkleComponent } from './sparkle.component';

@Component({
  selector: 'fd-subject-icon',
  standalone: true,
  imports: [SparkleComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (src) {
      <img loading="lazy" decoding="async" alt="" [src]="src" (error)="src = ''" />
    } @else {
      <fd-sparkle aria-hidden="true"></fd-sparkle>
    }
  `,
  styles: [`
    :host {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex: none;
      width: var(--icon-size, 2.5rem);
      height: var(--icon-size, 2.5rem);
    }
    img { display: block; width: 100%; height: 100%; object-fit: contain; }
    fd-sparkle { color: var(--fd-gray-light); font-size: calc(var(--icon-size, 2.5rem) * .5); }
  `],
})
export class SubjectIconComponent implements OnChanges {
  @Input({ required: true }) kind!: SubjectKind;
  @Input({ required: true }) subjectId!: string;
  @Input() svg?: string;
  src = '';

  ngOnChanges() {
    const svg = iconSvg(this.svg);
    // Only use SVGs in an image context. Never bind markup to the document.
    this.src = svg ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
      : this.subjectId ? `assets/icons/${this.kind}/${encodeURIComponent(this.subjectId)}.svg` : '';
  }
}
