import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { AboutPageModule } from './about.module';
import { AboutPage } from './about.page';

describe('AboutPage', () => {
  let component: AboutPage;
  let fixture: ComponentFixture<AboutPage>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [IonicModule.forRoot(), AboutPageModule],
      providers: [provideRouter([])],
    }).compileComponents();
    fixture = TestBed.createComponent(AboutPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('links to all three archives and separates licensing from the method', () => {
    const host = fixture.nativeElement as HTMLElement;
    const links = Array.from(host.querySelectorAll('h3 a'));
    expect(links.map(link => link.getAttribute('href'))).toEqual(['/people', '/places', '/things']);
    expect(host.querySelector('a[href="/assets/data-credits.html"]')).toBeTruthy();
  });

  it('keeps the overview short and documents the daily process and shared similarity method', () => {
    const article = fixture.nativeElement.querySelector('article') as HTMLElement;
    const intro = article.querySelector('.fd-dek')!.textContent!;
    expect(intro).not.toMatch(/runs|compare|wrong/i);
    const copy = Array.from(article.querySelectorAll('h2, h3, p'), el => el.textContent).join(' ');
    expect(copy).not.toMatch(/\b(we|our|us|I|my|Nobel|Pantheon)\b/i);
    expect(article.querySelector('strong')!.textContent).toBe('02:00 UTC');
    const excerpts = Array.from(article.querySelectorAll('pre code'), node => node.textContent);
    expect(excerpts).toContain('GET https://newsapi.org/v2/top-headlines?country=us');
    expect(Array.from(article.querySelectorAll('h2')).filter(h => h.textContent === 'Similarity').length).toBe(1);
  });
});
