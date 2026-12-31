import { CUSTOM_ELEMENTS_SCHEMA, NgZone } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, RouterModule } from '@angular/router';

import { AppComponent } from './app.component';
import { FooterComponent } from './shared/footer.component';

describe('AppComponent', () => {

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [AppComponent],
      imports: [RouterModule, FooterComponent],
      providers: [provideRouter([{ path: '**', children: [] }])],
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('retains a retry option until the first route succeeds', async () => {
    const loading = document.createElement('div');
    loading.id = 'app-loading';
    document.body.append(loading);
    try {
      const router = TestBed.inject(Router);
      router.resetConfig([
        { path: 'places', loadComponent: () => Promise.reject(new Error('Offline')) },
        { path: 'people', children: [] },
      ]);
      const fixture = TestBed.createComponent(AppComponent);
      fixture.detectChanges();
      expect(loading.isConnected).toBeTrue();
      await expectAsync(TestBed.inject(NgZone).run(() => router.navigateByUrl('/places'))).toBeRejected();
      expect(loading.classList.contains('failed')).toBeTrue();
      await TestBed.inject(NgZone).run(() => router.navigateByUrl('/people'));
      expect(loading.isConnected).toBeFalse();
    } finally {
      loading.remove();
    }
  });

  it('keeps the current archive highlighted on detail pages', async () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const links = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('nav a'));
    expect(links.map(link => link.textContent)).toEqual(['People', 'Places', 'Things']);
    for (const [url, label] of [
      ['/people/1', 'People'],
      ['/people/Q11571', 'People'],
      ['/places?search=Rome', 'Places'],
      ['/places/3169070?run=2#scores', 'Places'],
      ['/things/coffee', 'Things'],
    ]) {
      await TestBed.inject(NgZone).run(() => TestBed.inject(Router).navigateByUrl(url));
      await fixture.whenStable();
      fixture.detectChanges();
      const active = links.filter(link => link.classList.contains('active'));
      expect(active.map(link => link.textContent)).toEqual([label]);
      expect(active[0].getAttribute('aria-current')).toBe('location');
    }
  });

  it('centers the footer lettering while keeping the whole row tappable for each link', () => {
    const fixture = TestBed.createComponent(FooterComponent);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const row = element.querySelector<HTMLElement>('.fd-page')!;
    const labels = element.querySelectorAll('span');
    expect(labels.length).toBe(3);
    for (const height of [34, 48]) {
      row.style.minHeight = height + 'px';
      const bounds = row.getBoundingClientRect();
      labels.forEach(label => {
        const rect = label.getBoundingClientRect();
        expect(rect.top - bounds.top).toBeCloseTo(bounds.bottom - rect.bottom, 1);
      });
      element.querySelectorAll('a').forEach(link => {
        expect(link.getBoundingClientRect().height).toBe(bounds.height);
      });
    }
  });

  it('links to About and Download from the footer without highlighting an archive', async () => {
    const header = TestBed.createComponent(AppComponent);
    const footer = TestBed.createComponent(FooterComponent);
    header.detectChanges();
    footer.detectChanges();
    const element = footer.nativeElement as HTMLElement;
    expect(element.textContent?.replace(/\s+/g, '')).toBe('TheFakeDataProjectAboutDownload');
    const links = Array.from(element.querySelectorAll<HTMLAnchorElement>('a'));
    expect(links.map(link => link.textContent)).toEqual(['About', 'Download']);
    expect(links.map(link => link.pathname)).toEqual(['/about', '/download']);
    for (const link of links) {
      await TestBed.inject(NgZone).run(() => TestBed.inject(Router).navigateByUrl(link.pathname));
      await footer.whenStable();
      header.detectChanges();
      footer.detectChanges();
      expect(link.getAttribute('aria-current')).toBe('page');
      expect(header.nativeElement.querySelector('nav .active')).toBeNull();
    }
  });

});
