import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { of } from 'rxjs';
import { OnPageModule } from './on.module';
import { OnPage } from './on.page';

describe('Thing detail', () => {
  it('reads the original ID and displays the corrected name in the heading and chart', async () => {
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
    const fixture = TestBed.createComponent(OnPage);
    const page = fixture.componentInstance;
    spyOn(page, 'fetchTopicMeta').and.resolveTo();
    spyOn(page, 'fetchRecords').and.resolveTo();
    spyOn(page, 'initializeChart');
    fixture.detectChanges();
    expect(page.topic).toBe('sportsrivalries');
    expect(fixture.nativeElement.querySelector('h1').textContent).toBe('sports rivalries');
    expect(fixture.nativeElement.querySelector('.chart-title').textContent).toContain('sports rivalries');
  });
});
