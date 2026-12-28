import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { IonicModule } from '@ionic/angular';

import { HomePageModule } from './home.module';
import { HomePage } from './home.page';
import { HomeArchive, mergeThings } from './home-data';
import { buildRotation, Headline } from './home-rotation';

describe('Homepage rotation', () => {
  const people = [{ id: '6', name: 'Marie Curie' }, { id: 'Q23', name: 'George Washington' }];
  const places = [{ id: '1857910', name: 'Kyoto' }, { id: '2988507', name: 'Paris' }];
  const things = [{ id: 'ai', title: 'AI' }, { id: 'super-bowl', title: 'Super Bowl' }];

  it('gives all three archives one turn per round and preserves the original feed order', () => {
    const entries = buildRotation(things, people, places, 12);
    expect(entries.length).toBe(6);
    for (let i = 0; i < entries.length; i += 3) {
      expect(entries.slice(i, i + 3).map(item => item.route).sort()).toEqual(['/people', '/places', '/things']);
    }
    expect(new Set(entries.map(item => item.route + '/' + item.slug)).size).toBe(6);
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
    { route: '/people', slug: 'george-washington', title: 'George Washington', color: 'red' },
    { route: '/places', slug: 'hamburg', title: 'Hamburg', color: 'green' },
    { route: '/things', slug: 'ai', title: 'AI', color: 'blue' },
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

  it('keeps the real hero and Latest filters, filling slots as independent requests settle', fakeAsync(() => {
    const host: HTMLElement = fixture.nativeElement;
    const hero = host.querySelector('.hero')!;
    const buttons = host.querySelectorAll<HTMLButtonElement>('fd-latest button');
    expect(hero.textContent).toContain('The Fake Data Project');
    expect(host.querySelector('fd-latest h2')!.textContent).toBe('The Latest');
    expect(host.querySelectorAll('fd-home-skeleton').length).toBe(8);
    expect(buttons[3].disabled).toBeTrue();
    expect(host.textContent).not.toContain('Couldn’t load');
    let resolvePeople!: (a: HomeArchive) => void;
    (component.fetchData as jasmine.Spy).and.callThrough();
    component.fetchData({
      things: Promise.resolve(mergeThings(['rap-music','rock-music'].map(id => ({
        id, values: Array(41).fill(.5), modifiedMs: 42,
      })), [])),
      people: new Promise(resolve => resolvePeople = resolve),
      places: Promise.reject(new Error('Offline')),
    });
    tick();
    fixture.detectChanges();
    expect(host.querySelectorAll('fd-latest a').length).toBe(2);
    expect(host.querySelectorAll('fd-latest fd-home-skeleton').length).toBe(2);
    expect(buttons[3].disabled).toBeFalse();
    buttons[3].click();
    fixture.detectChanges();
    expect(host.querySelector('fd-latest fd-home-skeleton')).toBeNull();
    resolvePeople({kind: 'people', measures: ['Creativity'], score: () => 44,
      cards: [{ id: '6', kind: 'people', title: 'Marie Curie', color: '', meta: '', modifiedMs: 44, values: [44] }]});
    tick();
    fixture.detectChanges();
    expect(host.querySelector('.hero')).toBe(hero);
    expect(host.querySelector('fd-home-skeleton')).toBeNull();
    expect(host.querySelector('fd-comparison a')).not.toBeNull();
    expect(host.querySelector('fd-ranking a')?.getAttribute('href')).toBe('/people/marie-curie');
    expect(buttons[3].getAttribute('aria-pressed')).toBe('true');
    expect(host.querySelector('fd-latest a[href="/people/marie-curie"]')).toBeNull();
  }));

  it('clears all placeholders and shows a single status if every archive fails', async () => {
    (component.fetchData as jasmine.Spy).and.callThrough();
    await component.fetchData({
      things: Promise.reject(new Error()), people: Promise.reject(new Error()), places: Promise.reject(new Error()),
    });
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('fd-home-skeleton, .line i, fd-latest')).toBeNull();
    expect(host.querySelector('[role=status]')?.textContent).toContain('Couldn’t load');
  });

  it('links each label to its own section using the public slug', () => {
    component.rotation = buildRotation([{ id: 'ai' }], [{ id: '6', name: 'Marie Curie' }],
      [{ id: '1857910', name: 'Kyoto' }], 12);
    const links: Record<string, string> = {};
    for (let i = 0; i < component.rotation.length; i++) {
      component.rotationIndex = i;
      fixture.detectChanges();
      const a = fixture.nativeElement.querySelector('a.topic') as HTMLAnchorElement;
      links[a.textContent!.trim()] = a.getAttribute('href')!;
    }
    expect(links).toEqual({ AI: '/things/ai', 'Marie Curie': '/people/marie-curie', Kyoto: '/places/kyoto' });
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
      expect(link.getAttribute('href')).toBe(entry.route + '/' + entry.slug);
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
      { route: '/things', slug: 'ai', title: 'AI', color: 'blue' },
      { route: '/people', slug: 'princess-margaret-countess-of-snowdon', title: longest, color: 'red' },
      { route: '/places', slug: 'kyoto', title: 'Kyoto', color: 'green' },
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
