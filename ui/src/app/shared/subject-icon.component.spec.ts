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
    expect(image.getAttribute('src')).toBe('assets/icons/things/A%26B%20%231%3F.svg?v=dusk1');
    expect(image.loading).toBe('lazy');
    expect(image.alt).toBe('');
    image.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(host.querySelector('img')).toBeNull();
    expect(host.querySelector('fd-sparkle')).toBeTruthy();
    fixture.componentRef.setInput('kind', 'people');
    fixture.componentRef.setInput('subjectId', 'Q11571');
    fixture.detectChanges();
    expect(host.querySelector('img')?.getAttribute('src')).toBe('assets/icons/people/Q11571.svg?v=dusk1');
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
    expect(host.querySelector('img')?.getAttribute('src')).toBe('assets/icons/places/3448439.svg?v=dusk1');
    fixture.componentRef.setInput('svg', 'https://example.org/icon.svg?v=dusk1');
    fixture.detectChanges();
    expect(host.querySelector('img')?.getAttribute('src')).toBe('assets/icons/places/3448439.svg?v=dusk1');
  });

  function render(priority = false) {
    const fixture = TestBed.createComponent(SubjectIconComponent);
    fixture.componentRef.setInput('kind', 'people');
    fixture.componentRef.setInput('subjectId', 'test-icon-pending');
    fixture.componentRef.setInput('priority', priority);
    fixture.detectChanges();
    return fixture;
  }

  it('reserves a placeholder until each new source has loaded', () => {
    const fixture = render();
    const root: HTMLElement = fixture.nativeElement;
    const image = root.querySelector('img')!;
    expect(image.loading).toBe('lazy');
    expect(root.querySelector('i')!.getAttribute('aria-hidden')).toBe('true');
    expect(getComputedStyle(image).opacity).toBe('0');
    image.dispatchEvent(new Event('load'));
    expect(getComputedStyle(image).opacity).toBe('1');
    expect(getComputedStyle(root.querySelector('i')!).display).toBe('none');
    fixture.componentRef.setInput('subjectId', 'test-icon-replaced');
    fixture.detectChanges();
    expect(getComputedStyle(image).opacity).toBe('0');
    expect(getComputedStyle(root.querySelector('i')!).display).not.toBe('none');
  });

  it('loads title images eagerly and replaces a failed image with a sparkle', () => {
    const fixture = render(true);
    const root: HTMLElement = fixture.nativeElement;
    const image = root.querySelector('img')!;
    expect(image.loading).toBe('eager');
    expect(image.getAttribute('fetchpriority')).toBe('high');
    image.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(root.querySelector('img, i')).toBeNull();
    expect(root.querySelector('fd-sparkle')).not.toBeNull();
  });
});

describe('Dusk for new daily icons', () => {
  it('includes both themes in one image and retains the original light shapes', () => {
    const wash = '<path fill="#d1ebf7" opacity=".74" filter="url(#wash)" d="M2 2h60v60z"/>';
    const figure = '<g transform="translate(2 2)"><path fill="#008fd5" d="M6 8H40V35Z"/>' +
      '<path fill="#ffffff" d="M11 10H18V15Z"/></g>';
    const svg = '<svg xmlns="http://www.w3.org/2000/svg">' + wash + figure + '</svg>';
    const fixture = TestBed.createComponent(SubjectIconComponent);
    fixture.componentRef.setInput('subjectId', 'new-place');
    fixture.componentRef.setInput('kind', 'places');
    fixture.componentRef.setInput('svg', svg);
    fixture.detectChanges();
    const image: HTMLImageElement = fixture.nativeElement.querySelector('img');
    const asset = decodeURIComponent(image.src.split(',')[1]);
    expect(asset).toContain('prefers-color-scheme:dark');
    expect(asset).toContain(wash + figure);
    expect(asset).toContain('fill="#183347"');
    expect(asset).toContain('fill="#6dc5ec"');
    expect(fixture.nativeElement.querySelector('svg')).toBeNull();
  });
});
