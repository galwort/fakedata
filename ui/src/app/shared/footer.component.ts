import { Component } from '@angular/core';
import { RouterModule } from '@angular/router';

@Component({
  selector: 'fd-footer',
  standalone: true,
  imports: [RouterModule],
  template: `
    <footer class="site-footer">
      <div class="fd-strip"></div>
      <div class="fd-page">
        <span>The Fake Data Project</span>
        <nav aria-label="Footer">
          <a routerLink="/about" routerLinkActive="active" ariaCurrentWhenActive="page"><span>About</span></a>
          <a routerLink="/download" routerLinkActive="active" ariaCurrentWhenActive="page"><span>Download</span></a>
        </nav>
      </div>
    </footer>
  `,
  styles: [`
    :host { display: block; margin-top: 2rem; }
    .site-footer {
      background: var(--fd-masthead);
      color: #b5b5b5;
      font: .6875rem/1.3 var(--fd-mono);
      text-transform: uppercase;
      letter-spacing: .12em;
    }
    .fd-strip { height: 2px; }
    .fd-page, nav { display: flex; gap: 1.5rem; }
    .fd-page {
      justify-content: space-between;
      /* Account for the home indicator in the row height without shifting the text up. */
      min-height: max(34px, calc(env(safe-area-inset-bottom, 0px) + 14px));
    }
    span { align-self: center; text-box: trim-both cap alphabetic; }
    a {
      display: inline-flex;
      color: #e0e0e0;
      font-weight: 700;
      text-decoration: none;
      text-underline-offset: .2em;
    }
    a:hover, a:focus-visible, a.active { color: var(--fd-gold); }
    a:hover, a:focus-visible { text-decoration: underline; }
    @media (max-width: 600px) {
      .fd-page { padding-inline: 1rem; }
      .fd-page, nav { gap: 1rem; }
      .site-footer { letter-spacing: .07em; }
    }
    @media (max-width: 370px) {
      .site-footer { font-size: .625rem; letter-spacing: .04em; }
      .fd-page, nav { gap: .75rem; }
    }
  `],
})
export class FooterComponent {}
