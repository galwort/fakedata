import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DownloadPage } from './download.page';

describe('DownloadPage', () => {
  it('displays the email address used for data requests', () => {
    TestBed.configureTestingModule({
      imports: [DownloadPage],
      providers: [provideRouter([])],
    });
    const page = TestBed.createComponent(DownloadPage);
    page.detectChanges();
    const email = (page.nativeElement as HTMLElement).querySelector('main a');
    expect(email?.textContent).toBe('tom@tomgorbett.com');
    expect(email?.getAttribute('href')).toBe('mailto:tom@tomgorbett.com');
  });
});
