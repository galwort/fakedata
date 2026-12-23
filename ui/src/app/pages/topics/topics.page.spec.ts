import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { topicTitle } from 'src/app/shared/palette';
import { TopicsPageModule } from './topics.module';
import { TopicsPage } from './topics.page';

describe('Things archive', () => {
  it('finds both corrected names and old IDs without changing links', async () => {
    await TestBed.configureTestingModule({
      imports: [IonicModule.forRoot(), TopicsPageModule],
      providers: [provideRouter([])],
    }).compileComponents();
    const fixture = TestBed.createComponent(TopicsPage);
    const page = fixture.componentInstance;
    spyOn(page, 'fetchTopics').and.resolveTo();
    fixture.detectChanges();
    page.topics = ['sportsrivalries', 'sportsmanship', 'self-driving-cars'].map(id => ({
      id, title: topicTitle(id), color: '', formattedInsertTime: '', formattedModifiedTime: '',
      insertMs: 0, modifiedMs: 0, runs: 3, hasData: true, avg: 0, peak: 0, peakYear: 0,
      avgDisplay: '', peakDisplay: '', peakYearDisplay: '',
    }));
    page.loaded = true;
    for (const query of ['Sports Rivalries', 'sportsrivalries', 'sports-rivalries']) {
      page.searchQuery = query;
      page.updateView();
      fixture.detectChanges();
      expect(page.view.map(row => row.id)).toEqual(['sportsrivalries']);
      expect(fixture.nativeElement.querySelector('.name').textContent.trim()).toBe('sports rivalries');
    }
    page.searchQuery = 'self driving';
    page.updateView();
    expect(page.view.map(row => row.id)).toEqual(['self-driving-cars']);
  });
});
