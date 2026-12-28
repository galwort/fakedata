import { ChangeDetectionStrategy, Component, ElementRef, Input, NgZone, OnChanges, ViewChild } from '@angular/core';
import { themedIcon } from './dusk.mjs';
import { iconSvg, SubjectKind } from './icons';
import { SparkleComponent } from './sparkle.component';

@Component({
  selector: 'fd-subject-icon',
  standalone: true,
  imports: [SparkleComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (src) {
      <img #image [attr.loading]="priority ? 'eager' : 'lazy'" [attr.fetchpriority]="priority ? 'high' : 'auto'"
           decoding="async" alt="" [src]="src" (error)="src = ''" />
      <i aria-hidden="true"></i>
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
      position: relative;
      width: var(--icon-size, 2.5rem);
      height: var(--icon-size, 2.5rem);
    }
    img { display: block; width: 100%; height: 100%; object-fit: contain; }
    img:not(.ready) { opacity: 0; }
    img.ready + i { display: none; }
    i {
      position: absolute;
      inset: 12%;
      background: var(--fd-skeleton);
      border-radius: 50%;
      pointer-events: none;
    }
    fd-sparkle { color: var(--fd-gray-light); font-size: calc(var(--icon-size, 2.5rem) * .5); }
  `],
})
export class SubjectIconComponent implements OnChanges {
  @Input({ required: true }) kind!: SubjectKind;
  @Input({ required: true }) subjectId!: string;
  @Input() svg?: string;
  @Input() priority = false;
  src = '';
  private current?: HTMLImageElement;

  constructor(private zone: NgZone) {}

  @ViewChild('image')
  set image(ref: ElementRef<HTMLImageElement> | undefined) {
    const img = this.current = ref?.nativeElement;
    if (!img) return;
    // Scrolling through thousands of rows shouldn't run change detection on
    // the entire table for each decoded icon. Only its own decoration changes.
    this.zone.runOutsideAngular(() => {
      img.onload = () => img.classList.add('ready');
      if (img.complete && img.naturalWidth) img.classList.add('ready');
    });
  }

  ngOnChanges() {
    const svg = iconSvg(this.svg);
    // Only use SVGs in an image context. Never bind markup to the document.
    const next = svg ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(themedIcon(svg, this.kind))
      : this.subjectId ? `assets/icons/${this.kind}/${encodeURIComponent(this.subjectId)}.svg?v=dusk2` : '';
    if (next !== this.src) this.current?.classList.remove('ready');
    this.src = next;
  }
}
