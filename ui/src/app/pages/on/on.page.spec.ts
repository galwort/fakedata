import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { of } from 'rxjs';
import { ProfileFilters } from '../../shared/profile-filters';
import { OnPageModule } from './on.module';
import { OnPage } from './on.page';

describe('Thing detail', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [IonicModule.forRoot(), OnPageModule],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { paramMap: of(convertToParamMap({ topic: 'sportsrivalries' })) },
        },
      ],
    }).compileComponents();
  });

  it('waits for both reads, then draws the corrected name and chart even if similar trends fail', async () => {
    const fixture = TestBed.createComponent(OnPage);
    const page = fixture.componentInstance;
    const host: HTMLElement = fixture.nativeElement;
    let finish!: () => void;
    spyOn(page, 'fetchTopicMeta').and.returnValue(new Promise<void>(resolve => finish = resolve));
    spyOn(page, 'fetchRecords').and.callFake(async () => {
      page.records = [{ 1980: 0.8, 2020: 0.4 }];
    });
    spyOn(page, 'fetchSimilar').and.rejectWith(new Error('Optional query failed'));
    const draw = spyOn(page, 'initializeChart');
    fixture.detectChanges();
    expect(page.topic).toBe('sportsrivalries');
    expect(host.querySelector('fd-page-placeholder')).not.toBeNull();
    expect(host.querySelector('article')).toBeNull();
    expect(draw).not.toHaveBeenCalled();

    finish();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(host.querySelector('fd-page-placeholder')).toBeNull();
    expect(host.querySelector('h1')!.textContent).toBe('Sports rivalries');
    expect(host.querySelector('.fd-kicker')!.getAttribute('href')).toBe('/things');
    expect(host.querySelector('.fd-kicker')!.textContent).toBe('← All things');
    expect(host.querySelector('header p, .chart-title, .stats, .chart-sub, .method')).toBeNull();
    expect(host.querySelector('app-model-filter')).toBeNull(); // Legacy data with no model ID.
    expect(host.querySelector('.key')!.textContent).toContain('Relevance');
    expect(draw).toHaveBeenCalledOnceWith(host.querySelector('canvas')!);
  });

  it('links each similar thing and keeps its correlation when the trend graphic is hidden', async () => {
    const fixture = TestBed.createComponent(OnPage);
    const page = fixture.componentInstance;
    const host: HTMLElement = fixture.nativeElement;
    spyOn(page, 'fetchTopicMeta').and.resolveTo();
    spyOn(page, 'fetchRecords').and.callFake(async () => {
      page.records = [{ 1980: 0.8, 2020: 0.4 }];
    });
    spyOn(page, 'fetchSimilar').and.callFake(async () => {
      page.similar = [{
        id: 'sports', title: 'sports', color: '#810f7c', r: 0.935,
        points: '3,24 117,12', endX: 117, endY: 12,
      }];
    });
    spyOn(page, 'initializeChart');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(host.querySelector('.similar h2')!.textContent).toBe('Similar things');
    const link = host.querySelector('.similar a')!;
    expect(link.getAttribute('href')).toBe('/on/sports');
    expect(link.querySelector('fd-subject-icon')).not.toBeNull();
    expect(link.querySelector('.name')!.textContent).toBe('sports');
    expect(link.querySelector('.correlation')!.textContent).toBe('r = 0.935');
    expect(link.querySelector('polyline')!.getAttribute('points')).toBe('3,24 117,12');
    const sparkline = link.querySelector('.preview')!;
    expect(getComputedStyle(sparkline).display).toBe(matchMedia('(max-width: 820px)').matches ? 'none' : 'block');
  });

  it('applies the archive model to both the chart and matches, then restores All', async () => {
    const fixture = TestBed.createComponent(OnPage);
    const page = fixture.componentInstance;
    const filters = TestBed.inject(ProfileFilters);
    filters.set('things', ['b'], []);
    spyOn(page, 'fetchTopicMeta').and.resolveTo();
    spyOn(page, 'fetchRecords').and.callFake(async () => {
      page.records = [{ model: 'a', 1980: 0.8 }, { model: 'b', 2020: 0.4 }];
    });
    spyOn(page, 'fetchSimilar').and.callFake(async () => {
      page['sample'].set('rock-music', [{ model: 'a', 1980: 0.8 }]);
      page['sample'].set('rap-music', [{ model: 'b', 2020: 0.4 }]);
      await page['updateMatches']();
    });
    spyOn(page, 'initializeChart');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(page.models).toEqual(['a', 'b']);
    expect(page.selected).toEqual(['b']);
    expect(page['currentSeries'][0]).toBe(0);
    expect(page['currentSeries'][40]).toBe(0.4);
    expect(page.similar.map(m => m.id)).toEqual(['rap-music']);
    const host = fixture.nativeElement as HTMLElement;
    host.querySelector<HTMLButtonElement>('app-model-filter .trigger')!.click();
    fixture.detectChanges();
    host.querySelector<HTMLButtonElement>('app-model-filter .all')!.click();
    fixture.detectChanges();
    expect(filters.get('things', []).models).toEqual([]);
    expect(page['currentSeries'][0]).toBe(0.8);
    expect(page['currentSeries'][40]).toBe(0.4);
    expect(page.similar[0].id).toBe('rock-music');
    expect(page.fetchSimilar).toHaveBeenCalledTimes(1);

    filters.set('things', ['unavailable'], []);
    page.ionViewWillEnter();
    expect(page.selected).toEqual([]);
    expect(page['currentSeries'][0]).toBe(0.8);
  });

  it('replaces a failed read with an error, without displaying an empty chart', async () => {
    const fixture = TestBed.createComponent(OnPage);
    const page = fixture.componentInstance;
    spyOn(page, 'fetchTopicMeta').and.resolveTo();
    spyOn(page, 'fetchRecords').and.rejectWith(new Error('Offline'));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Could not load this thing.');
    expect(fixture.nativeElement.querySelector('fd-page-placeholder, canvas')).toBeNull();
  });
});
