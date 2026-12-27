import { provideLocationMocks } from '@angular/common/testing';
import { NgZone } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { AppRoutingModule } from './app-routing.module';

describe('Browser tab titles', () => {
  it('uses the current page label and restores the lowercase title on return home', async () => {
    const title = jasmine.createSpyObj<Title>('Title', ['setTitle']);
    TestBed.configureTestingModule({
      imports: [AppRoutingModule],
      providers: [provideLocationMocks(), { provide: Title, useValue: title }],
    });
    const router = TestBed.inject(Router);
    const zone = TestBed.inject(NgZone);
    for (const [url, expected] of [
      ['/', 'data'],
      ['/people', 'data on people'],
      ['/places?run=2', 'data on places'],
      ['/topics', 'data on things'],
      ['/on/ai', 'data on AI'],
      ['/on/ai-in-news-media', 'data on things'],
      ['/on/us-politics', 'data on US politics'],
      ['/on/self-driving-cars', 'data on self-driving cars'],
      ['/about', 'data on about'],
      ['/download', 'data on download'],
      ['/home', 'data'],
    ]) {
      await zone.run(() => router.navigateByUrl(url));
      expect(title.setTitle.calls.mostRecent().args[0]).withContext(url).toBe(expected);
    }
  });
});
