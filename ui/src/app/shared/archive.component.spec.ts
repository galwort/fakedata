import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ArchiveComponent } from './archive.component';

@Component({
  standalone: true,
  imports: [ArchiveComponent],
  template: `
    <app-archive kind="things" [count]="1" [matches]="1">
      <table>
        <thead #archiveHeader><tr><th><button>Thing</button></th></tr></thead>
        <tbody><tr><td>Example</td></tr></tbody>
      </table>
    </app-archive>
  `,
})
class TestArchive {}

describe('Archive scrollbar', () => {
  it('keeps the start of the scroll track aligned with the measured header as it changes size', async () => {
    const fixture = TestBed.createComponent(TestArchive);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    const header = host.querySelector('thead')!;
    const results = host.querySelector('.results')!;
    for (const height of [72, 48]) {
      header.querySelector('button')!.style.height = height + 'px';
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      const reserved = parseFloat(getComputedStyle(results).getPropertyValue('--header-height'));
      expect(reserved).toBeGreaterThanOrEqual(height);
      expect(reserved).toBeCloseTo(header.getBoundingClientRect().height, 1);
    }
  });
});
