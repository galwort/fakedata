import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { topicHeading } from 'src/app/shared/palette';
import { TopicsPageModule } from './topics.module';
import { TopicsPage } from './topics.page';

describe('Things archive', () => {
  const topic = (id: string, records: Record<string, unknown>[] = []) => ({
    id, title: topicHeading(id), records,
  });

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [IonicModule.forRoot(), TopicsPageModule],
      providers: [provideRouter([])],
    }).compileComponents();
  });

  it('keeps the footer in view and scrolls only the table while loading and after filtering', async () => {
    const fixture = TestBed.createComponent(TopicsPage);
    const page = fixture.componentInstance;
    const host: HTMLElement = fixture.nativeElement;
    host.style.cssText = 'display: block; width: 390px; height: 600px';
    spyOn(page, 'fetchTopics').and.resolveTo();
    fixture.detectChanges();
    const content = host.querySelector('ion-content')!;
    await content.componentOnReady();
    const outer = await content.getScrollElement();
    const results = host.querySelector<HTMLElement>('.results')!;
    const footer = host.querySelector('footer')!;
    expect(content.scrollY).toBeFalse();
    expect(outer.scrollHeight).toBe(outer.clientHeight);
    expect(results.scrollHeight).toBeGreaterThan(results.clientHeight);
    const top = footer.getBoundingClientRect().top;
    page.setTopics(Array.from({ length: 30 }, (_, i) => topic('thing-' + i)));
    fixture.detectChanges();
    results.scrollTop = 200;
    expect(results.scrollTop).toBe(200);
    expect(footer.getBoundingClientRect().top).toBe(top);
    page.searchQuery = 'no results';
    page.updateView();
    fixture.detectChanges();
    expect(footer.getBoundingClientRect().top).toBe(top);
    expect(outer.scrollHeight).toBe(outer.clientHeight);
  });

  it('keeps loading, failed and populated states distinct', async () => {
    const fixture = TestBed.createComponent(TopicsPage);
    const page = fixture.componentInstance;
    const host: HTMLElement = fixture.nativeElement;
    spyOn(page, 'fetchTopics').and.rejectWith(new Error('Offline'));
    fixture.detectChanges();
    expect(host.querySelector('table')).not.toBeNull();
    expect(host.querySelectorAll('thead th').length).toBe(5);
    expect(host.querySelector('tbody[fd-archive-rows] tr')?.children.length).toBe(5);
    expect(host.querySelector('tbody[fd-archive-rows]')?.getAttribute('aria-hidden')).toBe('true');
    expect(host.querySelector('.results')?.getAttribute('aria-busy')).toBe('true');
    expect(host.querySelector('h1')?.textContent).not.toContain('0 things');
    expect(host.textContent).not.toContain('No things match');
    expect(host.querySelector('[role=status]')?.textContent).toContain('Loading things');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(host.querySelector('tbody[fd-archive-rows],.pending-count,.pending-control')).toBeNull();
    expect(host.querySelector('.results')?.getAttribute('aria-busy')).toBe('false');
    expect(host.textContent).toContain('Could not load things.');
    page.setTopics([topic('sports')]);
    fixture.detectChanges();
    expect(host.textContent).not.toContain('Could not load things.');
    expect(host.querySelector('table')).not.toBeNull();
  });

  it('keeps the live table and search through partial and complete data', () => {
    const fixture = TestBed.createComponent(TopicsPage);
    const page = fixture.componentInstance;
    const host: HTMLElement = fixture.nativeElement;
    spyOn(page, 'fetchTopics').and.resolveTo();
    fixture.detectChanges();
    const search = host.querySelector('input')!;
    const table = host.querySelector('table');
    search.value = 'sports';
    search.dispatchEvent(new Event('input'));
    page.setTopics([topic('sports'), topic('food')], true);
    fixture.detectChanges();
    const link = host.querySelector('.name a');
    expect(link?.getAttribute('href')).toBe('/things/sports');
    expect(host.querySelectorAll('.pending-value').length).toBe(4);
    expect(host.querySelector('tbody[fd-archive-rows]')).toBeNull();
    expect(host.querySelector('td.num')?.textContent?.trim()).toBe('');

    page.setTopics([topic('sports', [{ model: 'a', 2020: 1 }]), topic('food')]);
    fixture.detectChanges();
    expect(host.querySelector('table')).toBe(table);
    expect(host.querySelector('.name a')).toBe(link);
    expect(host.querySelector('input')).toBe(search);
    expect(host.querySelector('input')?.value).toBe('sports');
    expect(host.querySelector('td.num')?.textContent?.trim()).toBe('15.6 pp');
    expect(host.querySelector('.pending-value,.pending-control,.pending-count')).toBeNull();
    expect(host.querySelector('.results')?.getAttribute('aria-busy')).toBe('false');
    expect(host.querySelectorAll('tbody tr').length).toBe(1);
  });

  it('sorts A–Z by displayed name while loading scores and allows reversing the order', () => {
    const fixture = TestBed.createComponent(TopicsPage);
    const page = fixture.componentInstance;
    const host: HTMLElement = fixture.nativeElement;
    spyOn(page, 'fetchTopics').and.resolveTo();
    fixture.detectChanges();
    const names = () => Array.from(host.querySelectorAll('.name a'), link => link.textContent?.trim());
    const rows = [topic('sports'), { ...topic('z-series'), title: 'Art' }, topic('food')];
    page.setTopics(rows, true);
    fixture.detectChanges();
    const header = host.querySelector('thead th')!;
    expect(header.getAttribute('aria-sort')).toBe('ascending');
    expect(names()).toEqual(['Art', 'Food', 'Sports']);
    page.setTopics(rows);
    fixture.detectChanges();
    expect(names()).toEqual(['Art', 'Food', 'Sports']);
    header.querySelector('button')!.click();
    fixture.detectChanges();
    expect(header.getAttribute('aria-sort')).toBe('descending');
    expect(names()).toEqual(['Sports', 'Food', 'Art']);
  });

  it('sorts by the volatility of the selected trend and keeps unscored rows last', () => {
    const fixture = TestBed.createComponent(TopicsPage);
    const page = fixture.componentInstance;
    const host: HTMLElement = fixture.nativeElement;
    spyOn(page, 'fetchTopics').and.resolveTo();
    fixture.detectChanges();
    const run = (model: string, even: number, odd: number) => {
      const values: Record<string, unknown> = { model };
      for (let year = 1980; year <= 2020; year++) values[year] = year % 2 ? odd : even;
      return values;
    };
    const astra = 'gpt-6.2-astra';
    const fable = 'claude-fable-5-2';
    page.setTopics([
      topic('pending'),
      topic('opposites', [run(astra, .2, .8), run(fable, .8, .2)]),
      topic('uneven', [run(astra, .4, .6), run(fable, .4, .6)]),
      topic('flat', [run(astra, 0, 0)]),
    ]);
    fixture.detectChanges();
    const headers = Array.from(host.querySelectorAll<HTMLButtonElement>('thead button'));
    expect(headers.map(b => b.textContent)).toEqual(['Thing', 'Volatility', 'Avg', 'Peak', 'Peak year']);
    const sort = headers[1];
    expect(sort.title).toContain('percentage points');
    sort.click();
    fixture.detectChanges();
    expect(sort.parentElement?.getAttribute('aria-sort')).toBe('descending');
    expect(page.view.map(row => row.id)).toEqual(['uneven', 'flat', 'opposites', 'pending']);
    expect(Array.from(host.querySelectorAll('td.sorted'), td => td.textContent?.trim()))
      .toEqual(['20.0 pp', '0.0 pp', '0.0 pp', '—']);
    sort.click();
    expect(page.view.map(row => row.id)).toEqual(['flat', 'opposites', 'uneven', 'pending']);
    page.selectModels([astra]);
    expect(page.view.map(row => row.id)).toEqual(['flat', 'uneven', 'opposites']);
    expect(page.view[2].volatilityDisplay).toBe('60.0 pp');
  });

  it('keeps withdrawn Things out of counts and accepts both apostrophes and plain search', () => {
    const page = TestBed.createComponent(TopicsPage).componentInstance;
    const published = ['children-s-welfare', 'bangladesh', 'politics', 'us-politics'];
    page.setTopics([...published, 'ai-in-news-media', 'bangladeshi-politics'].map(id => topic(id)));
    expect(page.topics.map(row => row.id)).toEqual(published);
    for (const query of ["Children's", 'Children’s', 'childrens', 'children-s-welfare']) {
      page.searchQuery = query;
      page.updateView();
      expect(page.view.map(row => row.id)).toEqual(['children-s-welfare']);
    }
  });

  it('finds both corrected names and old IDs without changing links', () => {
    const fixture = TestBed.createComponent(TopicsPage);
    const page = fixture.componentInstance;
    spyOn(page, 'fetchTopics').and.resolveTo();
    fixture.detectChanges();
    page.setTopics(['sportsrivalries', 'sportsmanship', 'self-driving-cars'].map(id => topic(id)));
    for (const query of ['Sports Rivalries', 'sportsrivalries', 'sports-rivalries']) {
      page.searchQuery = query;
      page.updateView();
      fixture.detectChanges();
      expect(page.view.map(row => row.id)).toEqual(['sportsrivalries']);
      expect(fixture.nativeElement.querySelector('.name').textContent.trim()).toBe('Sports rivalries');
      expect(fixture.nativeElement.querySelector('.name a').getAttribute('href')).toBe('/things/sportsrivalries');
    }
    page.searchQuery = 'self driving';
    page.updateView();
    expect(page.view.map(row => row.id)).toEqual(['self-driving-cars']);
  });

  it('filters runs by model before taking the first available score for each year', () => {
    const page = TestBed.createComponent(TopicsPage).componentInstance;
    page.setTopics([
      topic('ocean-conservation', [
        { model: 'a', 1980: 0.9, 2011: 0.1 },
        { model: 'b', 1980: 0.2, 20111: 0.76 },
        { model: 'b', 1980: 0.99, 2020: 0.4 },
      ]),
      topic('architecture', [{ model: 'a', 1980: 0.8 }]),
      topic('legacy', [{ 1980: 0.6 }]),
      topic('pending'),
    ]);
    expect(page.models).toEqual(['a', 'b']);
    expect(page.selected).toEqual([]);
    expect(page.view.length).toBe(4);
    const ocean = page.view.find(row => row.id === 'ocean-conservation')!;
    expect(ocean.records.length).toBe(3);
    expect(ocean.avg).toBeCloseTo((0.9 + 0.1 + 0.4) / 41);
    page.selectModels(['b']);
    expect(page.view.map(row => row.id)).toEqual(['ocean-conservation']);
    expect(page.view[0].records.length).toBe(2);
    expect(page.view[0].avg).toBeCloseTo((0.2 + 0.76 + 0.4) / 41);
    expect(page.view[0].peakDisplay).toBe('76%');
    expect(page.view[0].peakYear).toBe(2011);
    page.selectModels(['b', 'a']);
    expect(page.view.map(row => row.id)).toEqual(['architecture', 'ocean-conservation']);
    expect(page.view[1].peakDisplay).toBe('90%');
    page.selectModels([]);
    expect(page.view.length).toBe(4);
    expect(page.view[3].peakDisplay).toBe('—');
  });

  it('counts all runs and weights models equally in the archive and its dropdown', () => {
    const page = TestBed.createComponent(TopicsPage).componentInstance;
    const runs = (model: string, values: number[]) => values.map(value => ({ model, 1980: value }));
    page.setTopics([topic('example', [
      ...runs('gpt-4o', [0, .3, .6, .3]),
      ...runs('gpt-6.2-astra', [.9, .9, .9]),
      ...runs('claude-fable-5-2', [.6, .6, .6]),
    ])]);
    expect(page.models).toEqual(['claude-fable-5-2', 'gpt-4o', 'gpt-6.2-astra']);
    expect(page.selected).toEqual([]);
    expect(page.view[0].records.length).toBe(10);
    expect(page.view[0].peakDisplay).toBe('60%');
    page.selectModels(['gpt-4o']);
    expect(page.view[0].records.length).toBe(4);
    expect(page.view[0].peakDisplay).toBe('30%');
    page.selectModels(['gpt-6.2-astra', 'claude-fable-5-2']);
    expect(page.view[0].records.length).toBe(6);
    expect(page.view[0].peakDisplay).toBe('75%');
  });

  it('keeps search, sort and available model selections when refreshing cached topics', () => {
    const page = TestBed.createComponent(TopicsPage).componentInstance;
    const sports = topic('sports', [{ model: 'a', 1980: 0.3 }, { model: 'b', 1980: 1 }]);
    const winter = topic('winter-sports', [{ model: 'a', 1980: 0.5 }]);
    page.setTopics([sports, winter]);
    page.sortBy('peak');
    page.searchQuery = 'sports';
    page.selectModels(['a']);
    expect(page.view.map(row => row.id)).toEqual(['winter-sports', 'sports']);
    page.setTopics([sports, winter, topic('politics', [{ model: 'a', 1980: 0.8 }])]);
    expect(page.selected).toEqual(['a']);
    expect(page.view.map(row => row.id)).toEqual(['winter-sports', 'sports']);
    page.setTopics([topic('sports', [{ model: 'b', 1980: 1 }])]);
    expect(page.models).toEqual(['b']);
    expect(page.selected).toEqual([]);
    expect(page.view[0].peakDisplay).toBe('100%');
  });
});
