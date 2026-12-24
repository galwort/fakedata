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

  it('uses the widest headline to fit every topic at one size until resize', async () => {
    // Allow the browser to deliver layout and resize notifications.
    const render = () => new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
    );
    const longest = 'international sports rivalries';
    const icon = '<svg xmlns="http://www.w3.org/2000/svg"><circle r="1"/></svg>';
    component.cards = ['AI', longest].map(title => ({
      title, id: title, icon, color: '', meta: '', points: '', endX: 0, endY: 0, modifiedMs: 0,
    }));
    component.currentTopic = 'AI';
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('fd-topic-card img')?.getAttribute('src')).toContain(encodeURIComponent(icon));
    await customElements.whenDefined('ion-content');
    await host.querySelector('ion-content')!.componentOnReady();
    const heading = host.querySelector('h1')!;
    const line = heading.querySelector<HTMLElement>('.line')!;
    const dek = host.querySelector('.fd-dek')!;
    heading.style.width = '300px';
    heading.style.fontSize = '40px';
    await render();
    const top = dek.getBoundingClientRect().top;
    const shortSize = getComputedStyle(line).fontSize;
    expect(parseFloat(shortSize)).toBeLessThan(40);

    component.currentTopic = longest;
    fixture.detectChanges();
    await render();
    expect(getComputedStyle(line).fontSize).toBe(shortSize);
    expect(line.getBoundingClientRect().width).toBeLessThanOrEqual(300);
    expect(line.querySelector('.topic')!.getClientRects().length).toBe(1);
    expect(dek.getBoundingClientRect().top).toBe(top);

    heading.style.width = '1000px';
    await render();
    expect(getComputedStyle(line).fontSize).toBe('40px');
    const wideTop = dek.getBoundingClientRect().top;
    component.currentTopic = 'AI';
    fixture.detectChanges();
    await render();
    expect(getComputedStyle(line).fontSize).toBe('40px');
    expect(dek.getBoundingClientRect().top).toBe(wideTop);
  });
});
