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

  it('links to the archives and credits the place data', () => {
    const host = fixture.nativeElement as HTMLElement;
    const links = Array.from(host.querySelectorAll('h2 a'));
    expect(links.map(link => link.getAttribute('href'))).toEqual(['/people', '/places', '/things']);
    expect(host.querySelector('a[href="https://www.geonames.org/"]')).toBeTruthy();
    expect(host.querySelector('a[href="https://creativecommons.org/licenses/by/4.0/"]')).toBeTruthy();
  });
});
