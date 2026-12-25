import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { IonicModule } from '@ionic/angular';

import { HomePageModule } from './home.module';
import { HomePage } from './home.page';
import { buildRotation } from './home-rotation';

describe('Homepage rotation', () => {
  const people = [{ id: '6', name: 'Marie Curie' }, { id: 'Q23', name: 'George Washington' }];
  const places = [{ id: '1857910', name: 'Kyoto' }, { id: '2988507', name: 'Paris' }];
  const things = [{ id: 'ai', title: 'AI' }, { id: 'super-bowl', title: 'Super Bowl' }];

  it('gives all three archives one turn per round and preserves the original feed order', () => {
    const entries = buildRotation(things, people, places, 12);
    expect(entries.length).toBe(6);
    for (let i = 0; i < entries.length; i += 3) {
      expect(entries.slice(i, i + 3).map(item => item.route).sort()).toEqual(['/on', '/people', '/places']);
    }
    expect(new Set(entries.map(item => item.route + '/' + item.id)).size).toBe(6);
    expect(things.map(item => item.id)).toEqual(['ai', 'super-bowl']);
    expect(people.map(item => item.name)).toEqual(['Marie Curie', 'George Washington']);
  });

  it('can rotate other sections when a source is empty', () => {
    expect(buildRotation([], people, places, 1).map(item => item.route).sort()).toEqual(['/people', '/places']);
    expect(buildRotation(things, [], [], 12).map(item => item.title).sort()).toEqual(['AI', 'Super Bowl']);
    expect(buildRotation([], [], [], 12)).toEqual([]);
  });
});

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

  it('links each label to its own section with the original ID', () => {
    component.rotation = buildRotation([{ id: 'ai', title: 'AI' }], [{ id: '6', name: 'Marie Curie' }],
      [{ id: '1857910', name: 'Kyoto' }], 12);
    const links: Record<string, string> = {};
    for (let i = 0; i < component.rotation.length; i++) {
      component.rotationIndex = i;
      fixture.detectChanges();
      const a = fixture.nativeElement.querySelector('a.topic') as HTMLAnchorElement;
      links[a.textContent!.trim()] = a.getAttribute('href')!;
    }
    expect(links).toEqual({ AI: '/on/ai', 'Marie Curie': '/people/6', Kyoto: '/places/1857910' });
  });

  it('uses the widest headline across all three sections at one size until resize', async () => {
    // Allow the browser to deliver layout and resize notifications.
    const render = () => new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
    );
    const longest = 'Princess Margaret, Countess of Snowdon';
    const icon = '<svg xmlns="http://www.w3.org/2000/svg"><circle r="1"/></svg>';
    component.cards = ['AI'].map(title => ({
      title, id: title, icon, color: '', meta: '', points: '', endX: 0, endY: 0, modifiedMs: 0,
    }));
    component.rotation = [
      { route: '/on', id: 'ai', title: 'AI', color: 'blue' },
      { route: '/people', id: 'Q153815', title: longest, color: 'red' },
      { route: '/places', id: '1857910', title: 'Kyoto', color: 'green' },
    ];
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

    component.rotationIndex = 1;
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
    component.rotationIndex = 2;
    fixture.detectChanges();
    await render();
    expect(getComputedStyle(line).fontSize).toBe('40px');
    expect(dek.getBoundingClientRect().top).toBe(wideTop);
  });
});
