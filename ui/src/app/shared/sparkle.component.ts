import { Component } from '@angular/core';

// The sparkle-as-asterisk: the AI sparkle emoji bent into the asterisk that
// marks everything on this site as fake. Inherits color from CSS currentColor.
@Component({
  selector: 'fd-sparkle',
  standalone: true,
  template: `
    <svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path
        fill="currentColor"
        d="M12.001 1.75c.496 0 .913.373.969.866.306 2.705 1.126 4.66 2.44 6 1.31 1.333 3.223 2.17 5.95 2.412a.976.976 0 0 1-.002 1.945c-2.682.232-4.637 1.067-5.977 2.408-1.34 1.34-2.176 3.295-2.408 5.977a.976.976 0 0 1-1.945.002c-.243-2.727-1.08-4.64-2.412-5.95-1.34-1.314-3.295-2.134-6-2.44a.976.976 0 0 1-.002-1.94c2.75-.317 4.665-1.137 5.972-2.444 1.307-1.307 2.127-3.221 2.444-5.972a.976.976 0 0 1 .971-.864Z"
      />
      <path
        fill="currentColor"
        d="m19.260825 4.817001c.35038.3510696.380943.9097143.07156 1.297612-1.698442 2.1274295-2.502937 4.08886-2.523167 5.965503-.01811 1.868867.740832 3.814158 2.495928 5.915284a.976.976 0 0 1-1.378087 1.372554c-2.058804-1.734436-4.030853-2.528335-5.926606-2.529492-1.895045-.0019-3.8693573.787448-5.9315691 2.517833A.976.976 0 0 1 4.6934947 17.981033C6.452012 15.882654 7.2147708 13.93886 7.2010515 12.070669 7.184512 10.19399 6.3838756 8.2309811 4.6896207 6.1002156A.976.976 0 0 1 6.0613432 4.7283624c2.1670038 1.7225224 4.1001788 2.4987055 5.9485548 2.5005224 1.848377.00182 3.782367-.7698561 5.953461-2.48882a.976.976 0 0 1 1.297466.076936z"
      />
    </svg>
  `,
  styles: [
    `
      :host {
        display: inline-flex;
        line-height: 0;
      }
      svg {
        width: 1em;
        height: 1em;
      }

      /* Rotate the artwork only. Its host may already be translated for alignment. */
      @media (prefers-reduced-motion: no-preference) {
        svg { transition: transform 0.35s ease; }

        :host(:hover) svg,
        :host-context(a:hover) svg,
        :host-context(a:focus-visible) svg,
        :host-context(.fd-headline:hover) svg,
        :host-context(.fd-headline:focus-within) svg,
        :host-context(fd-subject-icon:hover) svg {
          transform: rotate(90deg);
        }
      }
    `,
  ],
})
export class SparkleComponent {}
