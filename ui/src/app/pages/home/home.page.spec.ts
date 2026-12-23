import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { IonicModule } from '@ionic/angular';

import { HomePageModule } from './home.module';
import { HomePage } from './home.page';

describe('HomePage', () => {
  let component: HomePage;
  let fixture: ComponentFixture<HomePage>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [IonicModule.forRoot(), HomePageModule],
      providers: [provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(HomePage);
    component = fixture.componentInstance;
    spyOn(component, 'fetchData').and.resolveTo();
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('links to all three archives before the latest things load', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('a[href="/people"]')).toBeTruthy();
    expect(host.querySelector('a[href="/places"]')).toBeTruthy();
    expect(host.querySelector('a[href="/things"]')).toBeTruthy();
  });

  it('fits each full headline without moving the text below it', async () => {
    // Allow the browser to deliver layout and resize notifications.
    const render = () => new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
    );
    component.currentTopic = 'AI';
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    await customElements.whenDefined('ion-content');
    await host.querySelector('ion-content')!.componentOnReady();
    const heading = host.querySelector('h1')!;
    const line = heading.querySelector<HTMLElement>('.line')!;
    const dek = host.querySelector('.fd-dek')!;
    heading.style.width = '300px';
    heading.style.fontSize = '40px';
    await render();
    const top = dek.getBoundingClientRect().top;
    expect(getComputedStyle(line).fontSize).toBe('40px');

    component.currentTopic = 'international sports rivalries';
    fixture.detectChanges();
    await render();
    expect(parseFloat(getComputedStyle(line).fontSize)).toBeLessThan(40);
    expect(line.getBoundingClientRect().width).toBeLessThanOrEqual(300);
    expect(line.querySelector('.topic')!.getClientRects().length).toBe(1);
    expect(dek.getBoundingClientRect().top).toBe(top);

    heading.style.width = '1000px';
    await render();
    expect(getComputedStyle(line).fontSize).toBe('40px');
    expect(dek.getBoundingClientRect().top).toBe(top);
  });
});
