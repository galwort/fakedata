import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';

export interface RadarAxis {
  label: string;
  value: number;
  median: number;
}

type Point = [number, number];

interface Vertex {
  end: Point;
  dot: Point;
  label: Point;
  name: string;
  lines: string[];
  value: string;
  median: string;
  gap: number;
}

// Label centers on the right half, starting just clockwise of twelve o'clock.
// Reflecting these positions leaves space for two lines of text and both scores
// even at the left and right edges. Odd-sided plots have no bottom spoke.
const rightLabels: Record<number, Point[]> = {
  3: [[145, 106]],
  4: [[151, 0]],
  5: [[151, -58], [102, 125]],
  6: [[145, -107], [145, 106]],
  7: [[131, -110], [151, 37], [72, 147]],
  8: [[125, -116], [151, 0], [125, 116]],
  9: [[117, -125], [151, -36], [141, 62], [65, 134]],
  10: [[113, -125], [151, -44], [151, 44], [113, 125]],
};

function labelLines(label: string): string[] {
  if (label.length <= 12) return [label];
  const split = label.includes(' ') ? label.indexOf(' ') : label.indexOf('-') + 1;
  return split ? [label.slice(0, split), label.slice(split).trim()] : [label];
}

let nextId = 0;

@Component({
  selector: 'fd-skill-radar',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './skill-radar.component.html',
  styleUrls: ['./skill-radar.component.scss'],
})
export class SkillRadarComponent {
  @Input() color = 'var(--fd-purple)';
  @Input() compact = false;
  readonly gradientId = 'skill-radar-' + nextId++;
  vertices: Vertex[] = [];
  grid: string[] = [];
  scores = '';
  medians = '';
  description = '';
  viewBox = '';
  radius = 0;
  numbered = false;
  dotSize = 5;

  @Input()
  set axes(axes: readonly RadarAxis[]) {
    const count = axes.length;
    this.vertices = [];
    if (count < 3) return;
    this.numbered = count > 10;
    this.dotSize = count > 24 ? 2.6 : this.numbered ? 3.7 : 5;
    this.radius = this.numbered ? 164 : count === 6 || count === 3 ? 136 : 96;
    const top = this.numbered ? 200 : this.radius + 69;
    const bottom = this.numbered ? 200 : count % 2 ? rightLabels[count].slice(-1)[0][1] + 37 : top + 1;
    this.viewBox = '-200 ' + -top + ' 400 ' + (top + bottom);

    // Every grid vertex, endpoint and score uses the same clockwise unit vector.
    const at = (i: number, distance: number): Point => {
      const angle = 2 * Math.PI * i / count;
      return [distance * Math.sin(angle), -distance * Math.cos(angle)];
    };
    const point = (i: number, score: number) => at(i, this.radius * score / 100);
    const labelAt = (i: number): Point => {
      // Stagger dense selections so consecutive two-digit labels stay apart.
      if (this.numbered) return at(i, count > 55 ? (i % 2 ? 190 : 177) : 185);
      if (!i) return [0, -this.radius - 37];
      if (i * 2 === count) return [0, this.radius + 38];
      const [x, y] = rightLabels[count][Math.min(i, count - i) - 1];
      return [i * 2 < count ? x : -x, y];
    };

    this.vertices = axes.map(({label, value, median}, i) => ({
      end: at(i, this.radius + 6),
      dot: point(i, value),
      label: labelAt(i),
      name: label,
      lines: labelLines(label),
      value: value.toFixed(1),
      median: median.toFixed(1),
      gap: Math.max(value, median) >= 99.95 ? 25 : 23.5,
    }));
    this.grid = [25, 50, 75, 100].map(level => axes.map((_, i) => point(i, level)).join(' '));
    this.scores = this.vertices.map(vertex => vertex.dot).join(' ');
    this.medians = axes.map((axis, i) => point(i, axis.median)).join(' ');
    this.description = axes.map((axis, i) =>
      axis.label + ' ' + this.vertices[i].value + ', median ' + this.vertices[i].median
    ).join('. ');
  }
}
