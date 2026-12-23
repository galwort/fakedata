import { Component } from '@angular/core';
import { IonicModule } from '@ionic/angular';
import { FooterComponent } from '../../shared/footer.component';

@Component({
  selector: 'app-download',
  standalone: true,
  imports: [IonicModule, FooterComponent],
  template: `
    <ion-content>
      <div class="page">
        <main class="fd-page">
          <h1 class="fd-headline">Download</h1>
          <p class="fd-dek">
            Email <a href="mailto:tom@tomgorbett.com">tom&#64;tomgorbett.com</a> to request a download of the data.
          </p>
        </main>
        <fd-footer></fd-footer>
      </div>
    </ion-content>
  `,
  styles: [`
    .page { display: flex; flex-direction: column; min-height: 100%; }
    main { flex: 1; width: 100%; padding-top: 3.5rem; }
    h1 { font-size: clamp(2.25rem, 5vw, 3.5rem); }
    a { color: var(--fd-ink); text-underline-offset: 0.18em; overflow-wrap: anywhere; }
    a:hover, a:focus-visible { text-decoration-color: var(--fd-gold); }
  `],
})
export class DownloadPage {}
