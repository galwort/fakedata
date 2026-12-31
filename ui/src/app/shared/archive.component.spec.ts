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
  it('does not feed a delayed scrollbar event back into a keyboard or wheel scroll', () => {
    const supports = CSS.supports.bind(CSS);
    spyOn(CSS, 'supports').and.callFake((...args: string[]) =>
      args[0] === 'selector(::-webkit-scrollbar-track:vertical)' ? false :
        args.length === 1 ? supports(args[0]) : supports(args[0], args[1]));
    const fixture = TestBed.createComponent(TestArchive);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    const results = host.querySelector<HTMLElement>('.results')!;
    const track = host.querySelector<HTMLElement>('.track')!;
    for (const element of [results, track]) {
      Object.defineProperty(element, 'scrollTop', { value: 0, writable: true });
    }
    results.scrollTop = 40;
    results.dispatchEvent(new Event('scroll'));
    expect(track.scrollTop).toBe(40);
    results.scrollTop = 65;
    track.dispatchEvent(new Event('scroll'));
    expect(results.scrollTop).toBe(65);
    track.scrollTop = 120;
    track.dispatchEvent(new Event('scroll'));
    expect(results.scrollTop).toBe(120);
  });

  it('extends the header rule only over the scrollbar gutter as the header changes size', async () => {
    const fixture = TestBed.createComponent(TestArchive);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    const header = host.querySelector('thead')!;
    const results = host.querySelector<HTMLElement>('.results')!;
    const frame = host.querySelector('.table-frame')!;
    expect(getComputedStyle(results).overscrollBehaviorX).toBe('none');
    expect(getComputedStyle(results).overscrollBehaviorY).toBe('none');
    const nextLayout = () => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    for (const height of [72, 48]) {
      header.querySelector('button')!.style.height = height + 'px';
      await nextLayout();
      const reserved = parseFloat(getComputedStyle(results).getPropertyValue('--header-height'));
      expect(reserved).toBeGreaterThanOrEqual(height);
      expect(reserved).toBeCloseTo(header.getBoundingClientRect().height, 1);
      const rule = getComputedStyle(frame, '::after');
      expect(rule.right).toBe('0px');
      expect(parseFloat(rule.width)).toBe(results.offsetWidth - results.clientWidth);
      expect(parseFloat(rule.top) + parseFloat(rule.borderBottomWidth)).toBeCloseTo(reserved, 1);
    }
    // An overlay scrollbar reserves no space. During an edge pull the table
    // must be the only element drawing the rule.
    results.style.scrollbarGutter = 'auto';
    results.style.overflow = 'hidden';
    await nextLayout();
    expect(getComputedStyle(frame, '::after').width).toBe('0px');
    expect(getComputedStyle(header.querySelector('th')!).borderBottomWidth).toBe('2px');
  });
});
