import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { comparisons, randomRanking, ranking, trendStory } from './home-charts';
import { HomeCard, mergeThings, RankedArchive } from './home-data';
import catalogue from './comparisons.json';
import things from '../../../assets/home-things.json';
import { RankingComponent } from './ranking.component';
import { ComparisonComponent } from './comparison.component';

function archive(kind: RankedArchive['kind']): RankedArchive {
  const cards: HomeCard[] = [75, 91, 20, 81, 75, 30].map((score, i) => ({
    id: String(i), kind, title: 'Subject ' + i, meta: '', color: '', modifiedMs: i,
    values: [score, 100 - score],
  }));
  return { cards, kind, measures: ['One', 'Two'], score: (c, index) => c.values[index] };
}

describe('Homepage charts', () => {
  it('renders curated and daily comparisons from complete published series', () => {
    const pairs = comparisons([mergeThings(things, [])]);
    // Refreshing the snapshot can bring in daily pairs alongside curated ones.
    const pairKey = (a: string, b: string) => [a, b].sort().join('/');
    const expected = new Set(catalogue.things.map(([a, b]) => pairKey(String(a), String(b))));
    for (const thing of things) {
      if (thing.comparisonId) expected.add(pairKey(thing.id, thing.comparisonId));
    }
    expect(pairs.map(p => pairKey(p.first.id, p.second.id)).sort()).toEqual([...expected].sort());
    for (const pair of pairs) {
      const story = trendStory(pair);
      expect(story.a.length).toBe(41);
      expect(story.b.length).toBe(41);
      expect(story.index).toBeGreaterThanOrEqual(0);
      expect(story.index).toBeLessThan(41);
    }
    // Exercise tie copy independently of model updates to the live scores.
    const music = pairs.find(p => p.first.id === 'rap-music' && p.second.id === 'rock-music')!;
    const tie = trendStory({
      ...music, first: { ...music.first, values: Array(41).fill(.88) },
      second: { ...music.second, values: Array(41).fill(.88) },
    });
    expect(tie.caption).toBe('Both scored 88% for relevance in 1999.');
  });

  it('merges new scores and featured partners without stale, duplicate, broken or withdrawn links', () => {
    const row = { id: 'new-thing', modifiedMs: 456, values: Array(41).fill(.4) };
    const fresh = { ...row, comparisonId: 'books', displayName: 'New Thing', inlineName: 'new thing' };
    const merged = mergeThings([row], [fresh, { ...row, id: 'books', comparisonId: fresh.id },
      { ...row, id: 'ai-in-news-media' }, { ...row, id: 'bangladeshi-politics' },
      { ...row, id: 'invalid', values: [.9] }, { ...row, id: 'orphan', comparisonId: 'bangladeshi-politics' },
      { ...row, id: 'same', comparisonId: 'same' }]);
    expect(merged.cards.map(c => c.id)).toEqual(['new-thing', 'books', 'orphan', 'same']);
    expect(merged.cards[0].title).toBe('New Thing');
    expect(merged.cards[0].inlineName).toBe('new thing');
    const people = archive('people');
    const places = archive('places');
    people.cards[0].comparisonId = '3';
    places.cards[0].comparisonId = '3';
    expect(comparisons([merged, people, places]).map(p => p.second.kind)).toEqual(['things', 'people', 'places']);
  });

  it('ranks by the chosen measure and direction, sharing equal ranks without rearranging the feed', () => {
    const data = archive('places');
    const best = ranking(data, true, 0);
    expect(best.rows.map(r => r.score)).toEqual([91, 81, 75, 75, 30]);
    expect(best.rows.map(r => r.rank)).toEqual([1, 2, 3, 3, 5]);
    expect(ranking(data, false, 0).rows.map(r => r.score)).toEqual([20, 30, 75, 75, 81]);
    expect(ranking(data, false, 1).rows[0].score).toBe(9);
    expect(data.cards[0].id).toBe('0');
  });

  it('draws archive, direction and measure independently and only ranks profiles', () => {
    const archives = [archive('people'), archive('places')];
    spyOn(Math, 'random').and.returnValues(.1, .7, .2, .9, .4, .8);
    const a = randomRanking(archives);
    const b = randomRanking(archives);
    expect([a.archive.kind, a.best, a.index]).toEqual(['people', false, 0]);
    expect([b.archive.kind, b.best, b.index]).toEqual(['places', true, 1]);
  });

  it('changes measures within a ranking and lets the next shuffle change the archive', () => {
    TestBed.configureTestingModule({providers: [provideRouter([])]});
    const fixture = TestBed.createComponent(RankingComponent);
    fixture.componentRef.setInput('archives', [archive('people')]);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    const select = host.querySelector('select')!;
    const title = host.querySelector('h2')!.textContent;
    const before = host.querySelector('a')!.getAttribute('href');
    select.selectedIndex = 1 - select.selectedIndex;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(host.querySelector('h2')!.textContent).toBe(title);
    expect(host.querySelector('a')!.getAttribute('href')).not.toBe(before);
    fixture.componentRef.setInput('archives', [archive('places')]);
    fixture.detectChanges();
    expect(host.querySelector('a')!.getAttribute('href')).toMatch(/^\/places\/subject-\d$/);
  });

  it('shows a different chart on demand and makes every year keyboard accessible', () => {
    TestBed.configureTestingModule({providers: [provideRouter([])]});
    const fixture = TestBed.createComponent(ComparisonComponent);
    fixture.componentRef.setInput('pairs', comparisons([mergeThings(things, [])]).slice(0, 2));
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    const before = host.querySelector('h3')!.textContent;
    const range = host.querySelector('input')!;
    range.value = '2';
    range.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(host.querySelector('p')!.textContent).toContain('1982');
    host.querySelector('button')!.click();
    fixture.detectChanges();
    expect(host.querySelector('h3')!.textContent).not.toBe(before);
    expect(host.querySelectorAll('polyline').length).toBe(2);
  });
});
