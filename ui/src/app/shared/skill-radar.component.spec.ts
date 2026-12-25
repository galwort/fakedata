import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RadarAxis, SkillRadarComponent } from './skill-radar.component';

describe('Skill radar', () => {
  let fixture: ComponentFixture<SkillRadarComponent>;
  let host: HTMLElement;

  beforeEach(() => {
    fixture = TestBed.createComponent(SkillRadarComponent);
    host = fixture.nativeElement;
  });

  function render(axes: RadarAxis[]) {
    fixture.componentInstance.axes = axes;
    fixture.componentInstance.color = '#810f7c';
    fixture.detectChanges();
  }

  function points(selector: string) {
    return host.querySelector(selector)!.getAttribute('points')!.split(' ').map(p => p.split(',').map(Number));
  }

  function sample(count: number) {
    return Array.from({ length: count }, (_, i) => ({ label: 'Axis ' + (i + 1), value: 75, median: 50 }));
  }

  it('aligns both series on the same clockwise scale and gives the grid a polygonal border', () => {
    render(sample(4));
    const grid = host.querySelectorAll('polygon.grid');
    expect(grid.length).toBe(4);
    expect(grid[3].getAttribute('points')!.split(' ').length).toBe(4);
    expect(host.querySelector('polygon.median')!.getAttribute('stroke-dasharray')).toBe('5 4');
    expect(host.querySelector('polygon.scores')!.getAttribute('stroke')).toBe('#810f7c');
    const radius = fixture.componentInstance.radius;
    const scores = points('.scores');
    const median = points('.median');
    expect(scores[0]).toEqual([0, -.75 * radius]);
    expect(scores[1][0]).toBeCloseTo(.75 * radius);
    expect(scores[2][1]).toBeCloseTo(.75 * radius);
    expect(scores[3][0]).toBeCloseTo(-.75 * radius);
    expect(median[0]).toEqual([0, -.5 * radius]);
    expect(median[1][0]).toBeCloseTo(.5 * radius);
    expect(median).toEqual(points('polygon.grid:nth-of-type(2)'));
  });

  it('shows the two scores to one decimal and updates them on new input', () => {
    const axes = sample(6);
    axes[0] = { label: 'Reasoning', value: 575 / 6, median: 79.5 };
    render(axes);
    expect(host.querySelector('.quality')!.textContent).toBe('Reasoning');
    expect(host.querySelector('.value')!.textContent).toBe('95.8');
    expect(host.querySelector('.guide')!.textContent).toBe('79.5');
    expect(host.querySelector('svg')!.getAttribute('aria-label')).toContain('Reasoning 95.8, median 79.5');
    render(sample(3));
    expect(host.querySelector('.value')!.textContent).toBe('75.0');
    expect(host.querySelectorAll('circle.dot').length).toBe(3);
    expect(host.querySelectorAll('.guide').length).toBe(3);
  });

  it('keeps ten direct labels and uses a numbered key for larger selections', () => {
    render(sample(10));
    expect(host.querySelectorAll('text.value').length).toBe(10);
    expect(host.querySelector('ol')).toBeNull();
    const axes = sample(55);
    axes[54] = { label: 'Perspective-taking', value: 100, median: 1 };
    render(axes);
    expect(host.querySelectorAll('line').length).toBe(55);
    expect(host.querySelectorAll('text.index').length).toBe(55);
    expect(host.querySelectorAll('li').length).toBe(55);
    expect(host.querySelector('li:last-child .name')!.textContent).toBe('Perspective-taking');
    expect(host.querySelector('li:last-child .value')!.textContent).toBe('100.0');
    expect(host.querySelector('li:last-child .guide')!.textContent).toBe('1.0');
    expect(points('.scores').length).toBe(55);
    fixture.componentInstance.compact = true;
    fixture.detectChanges();
    expect(host.querySelector('ol')).toBeNull();
    expect(points('.scores').length).toBe(55);
    render(sample(2));
    expect(host.querySelector('svg')).toBeNull();
    expect(host.querySelector('ol')).toBeNull();
  });
});
