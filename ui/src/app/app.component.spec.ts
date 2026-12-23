import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, RouterModule } from '@angular/router';

import { AppComponent } from './app.component';

describe('AppComponent', () => {

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [AppComponent],
      imports: [RouterModule],
      providers: [provideRouter([{ path: '**', children: [] }])],
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('keeps the current archive highlighted on detail pages', async () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const links = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('nav a'));
    expect(links.map(link => link.textContent)).toEqual(['People', 'Places', 'Things', 'About']);
    for (const [url, label] of [
      ['/people/1', 'People'],
      ['/places?search=Rome', 'Places'],
      ['/places/3169070?run=2#scores', 'Places'],
      ['/on/coffee', 'Things'],
      ['/about', 'About'],
    ]) {
      await TestBed.inject(Router).navigateByUrl(url);
      await fixture.whenStable();
      fixture.detectChanges();
      const active = links.filter(link => link.classList.contains('active'));
      expect(active.map(link => link.textContent)).toEqual([label]);
      expect(active[0].getAttribute('aria-current')).toBe('location');
    }
  });

});
