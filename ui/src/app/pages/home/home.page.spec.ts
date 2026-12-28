import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { IonicModule } from '@ionic/angular';

import { HomePageModule } from './home.module';
import { HomePage } from './home.page';
import { buildRotation, Headline } from './home-rotation';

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

  it('uses mid-sentence labels without changing card titles, names or acronyms', () => {
    const cards = [
      { id: 'opera', title: 'Opera' },
      { id: 'children-s-welfare', title: 'Children’s welfare' },
      { id: 'us-politics', title: 'US politics' },
      { id: 'british-monarchy', title: 'British monarchy' },
      { id: 'history-of-rome', title: 'History of Rome', inlineName: 'history of Rome' },
      { id: 'cannes-film-festival', title: 'Cannes Film Festival', inlineName: 'Cannes Film Festival' },
      { id: 'iphone-sales', title: 'iPhone sales', inlineName: 'iPhone sales' },
    ];
    const rotation = buildRotation(cards, people, places, 12);
    expect(rotation.map(item => item.title).sort()).toEqual([
      'opera', 'children’s welfare', 'US politics', 'British monarchy', 'history of Rome',
      'Cannes Film Festival', 'iPhone sales', 'Marie Curie', 'George Washington', 'Kyoto', 'Paris',
    ].sort());
    expect(cards[0].title).toBe('Opera');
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
  const entries: Headline[] = [
    { route: '/people', id: 'Q23', title: 'George Washington', color: 'red' },
    { route: '/places', id: '2911298', title: 'Hamburg', color: 'green' },
    { route: '/on', id: 'ai', title: 'AI', color: 'blue' },
  ];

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
    component.rotation = buildRotation([{ id: 'ai' }], [{ id: '6', name: 'Marie Curie' }],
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

  it('reuses one opaque headline, link and sparkle through long-to-short changes without a blank frame', fakeAsync(() => {
    spyOnProperty(document, 'hidden', 'get').and.returnValue(false);
    component.rotation = entries;
    component.ionViewDidEnter();
    fixture.detectChanges();
    const heading = fixture.nativeElement.querySelector('.headline') as HTMLElement;
    const line = heading.querySelector<HTMLElement>('.line')!;
    const link = line.querySelector<HTMLAnchorElement>('a')!;
    const sparkle = line.querySelector<HTMLElement>('fd-sparkle')!;
    const check = (entry: Headline) => {
      fixture.detectChanges();
      expect(heading.textContent!.trim()).toBe('Data on ' + entry.title);
      expect(heading.querySelectorAll('a').length).toBe(1);
      expect(heading.querySelectorAll('fd-sparkle').length).toBe(1);
      expect(heading.querySelector('a')).toBe(link);
      expect(heading.querySelector('fd-sparkle')).toBe(sparkle);
      expect(link.getAttribute('href')).toBe(entry.route + '/' + entry.id);
      expect(sparkle.style.color).toBe(entry.color);
    };
    check(entries[0]);
    for (const entry of [entries[1], entries[2], entries[0]]) {
      tick(5000);
      check(entry);
    }
    component.ionViewWillLeave();
  }));

  it('pauses cached and background views and resumes with a single timer', fakeAsync(() => {
    const hidden = spyOnProperty(document, 'hidden', 'get').and.returnValue(false);
    component.ionViewDidEnter();
    component.ionViewWillLeave();
    component.rotation = entries; // Data arrived after leaving.
    tick(5000);
    expect(component.rotationIndex).toBe(0);
    component.ionViewDidEnter();
    component.ionViewDidEnter();
    tick(5000);
    expect(component.rotationIndex).toBe(1);
    hidden.and.returnValue(true);
    component.syncRotation();
    tick(10000);
    expect(component.rotationIndex).toBe(1);
    hidden.and.returnValue(false);
    component.syncRotation();
    tick(4999);
    expect(component.rotationIndex).toBe(1);
    tick(1);
    expect(component.rotationIndex).toBe(2);
    component.ionViewWillLeave();
    tick(5000);
    expect(component.rotationIndex).toBe(2);
  }));

  it('uses the widest headline across all three sections at one size until resize', async () => {
    // Allow the browser to deliver layout and resize notifications.
    const render = () => new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
    );
    const longest = 'Princess Margaret, Countess of Snowdon';
    const icon = '<svg xmlns="http://www.w3.org/2000/svg"><circle r="1"/></svg>';
    component.cards = ['AI'].map(title => ({
      title, id: title, icon, color: '', meta: '', kind: 'things', values: Array(41).fill(.5), modifiedMs: 0,
    }));
    component.rotation = [
      { route: '/on', id: 'ai', title: 'AI', color: 'blue' },
      { route: '/people', id: 'Q153815', title: longest, color: 'red' },
      { route: '/places', id: '1857910', title: 'Kyoto', color: 'green' },
    ];
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('fd-latest img')?.getAttribute('src')).toContain(encodeURIComponent(icon));
    await customElements.whenDefined('ion-content');
    await host.querySelector('ion-content')!.componentOnReady();
    const heading = host.querySelector('h1')!;
    const line = heading.querySelector<HTMLElement>('.line')!;
    const dek = host.querySelector('.fd-dek')!;
    heading.style.width = '300px';
    heading.style.fontSize = '40px';
    await render();
    const top = dek.getBoundingClientRect().top;
    expect(getComputedStyle(line.querySelector('fd-sparkle')!).transform).toBe('none');
    expect(getComputedStyle(line).opacity).toBe('1');
    expect(getComputedStyle(line).transitionDuration).toBe('0s');
    const shortSize = getComputedStyle(line).fontSize;
    expect(parseFloat(shortSize)).toBeLessThan(40);

    component.rotationIndex = 1;
    fixture.detectChanges();
    await render();
    expect(getComputedStyle(line).fontSize).toBe(shortSize);
    expect(line.getBoundingClientRect().width).toBeLessThanOrEqual(300);
    expect(line.querySelector('fd-sparkle')!.getBoundingClientRect().right)
      .toBeLessThanOrEqual(heading.getBoundingClientRect().right);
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
