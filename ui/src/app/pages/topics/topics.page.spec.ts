import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { topicHeading } from 'src/app/shared/palette';
import { TopicsPageModule } from './topics.module';
import { TopicsPage } from './topics.page';

describe('Things archive', () => {
  const topic = (id: string, records: Record<string, unknown>[] = []) => ({
    id, title: topicHeading(id), color: '', formattedInsertTime: '', formattedModifiedTime: '',
    insertMs: 0, modifiedMs: 0, records,
  });

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [IonicModule.forRoot(), TopicsPageModule],
      providers: [provideRouter([])],
    }).compileComponents();
  });

  it('keeps loading, failed and populated states distinct', async () => {
    const fixture = TestBed.createComponent(TopicsPage);
    const page = fixture.componentInstance;
    const host: HTMLElement = fixture.nativeElement;
    spyOn(page, 'fetchTopics').and.rejectWith(new Error('Offline'));
    fixture.detectChanges();
    expect(host.querySelector('table')).not.toBeNull();
    expect(host.querySelectorAll('thead th').length).toBe(7);
    expect(host.querySelector('tbody[fd-archive-rows] tr')?.children.length).toBe(7);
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
    expect(host.querySelector('td.num')?.textContent?.trim()).toBe('1');
    expect(host.querySelector('.pending-value,.pending-control,.pending-count')).toBeNull();
    expect(host.querySelector('.results')?.getAttribute('aria-busy')).toBe('false');
    expect(host.querySelectorAll('tbody tr').length).toBe(1);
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
    expect(page.view[0].runs).toBe(3);
    expect(page.view[0].avg).toBeCloseTo((0.9 + 0.1 + 0.4) / 41);
    page.selectModels(['b']);
    expect(page.view.map(row => row.id)).toEqual(['ocean-conservation']);
    expect(page.view[0].runs).toBe(2);
    expect(page.view[0].avg).toBeCloseTo((0.2 + 0.76 + 0.4) / 41);
    expect(page.view[0].peakDisplay).toBe('76%');
    expect(page.view[0].peakYear).toBe(2011);
    page.selectModels(['b', 'a']);
    expect(page.view.map(row => row.id)).toEqual(['ocean-conservation', 'architecture']);
    expect(page.view[0].peakDisplay).toBe('90%');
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
    expect(page.view[0].runs).toBe(10);
    expect(page.view[0].peakDisplay).toBe('60%');
    page.selectModels(['gpt-4o']);
    expect(page.view[0].runs).toBe(4);
    expect(page.view[0].peakDisplay).toBe('30%');
    page.selectModels(['gpt-6.2-astra', 'claude-fable-5-2']);
    expect(page.view[0].runs).toBe(6);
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
