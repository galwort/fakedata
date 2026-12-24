import { TestBed } from '@angular/core/testing';
import { SubjectIconComponent } from './subject-icon.component';

describe('Subject icons', () => {
  it('escapes the original ID, defers image loading and recovers from a missing file', () => {
    const fixture = TestBed.createComponent(SubjectIconComponent);
    fixture.componentRef.setInput('kind', 'things');
    fixture.componentRef.setInput('subjectId', 'A&B #1?');
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    const image = host.querySelector('img')!;
    expect(image.getAttribute('src')).toBe('assets/icons/things/A%26B%20%231%3F.svg');
    expect(image.loading).toBe('lazy');
    expect(image.alt).toBe('');
    image.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(host.querySelector('img')).toBeNull();
    expect(host.querySelector('fd-sparkle')).toBeTruthy();
    fixture.componentRef.setInput('kind', 'people');
    fixture.componentRef.setInput('subjectId', 'Q11571');
    fixture.detectChanges();
    expect(host.querySelector('img')?.getAttribute('src')).toBe('assets/icons/people/Q11571.svg');
  });

  it('keeps Firestore SVG in an image URL without adding its elements to the document', () => {
    const fixture = TestBed.createComponent(SubjectIconComponent);
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"><text>São Paulo #1</text></svg>';
    fixture.componentRef.setInput('kind', 'places');
    fixture.componentRef.setInput('subjectId', '3448439');
    fixture.componentRef.setInput('svg', '<?xml version="1.0"?>\n' + svg);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('svg')).toBeNull();
    expect(host.querySelector('img')?.getAttribute('src')).toBe('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg));
    fixture.componentRef.setInput('svg', '<svg>\ud800</svg>');
    fixture.detectChanges();
    expect(host.querySelector('img')?.getAttribute('src')).toBe('assets/icons/places/3448439.svg');
    fixture.componentRef.setInput('svg', 'https://example.org/icon.svg');
    fixture.detectChanges();
    expect(host.querySelector('img')?.getAttribute('src')).toBe('assets/icons/places/3448439.svg');
  });
});
