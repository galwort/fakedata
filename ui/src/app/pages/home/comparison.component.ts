import { Component, Input, OnChanges } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { FIRST_YEAR, LAST_YEAR } from '../../shared/trends';
import { routeFor } from './home-data';
import { Pair, sample, trendStory } from './home-charts';
import { SectionHeaderComponent } from './section-header.component';

const step = 300 / (LAST_YEAR - FIRST_YEAR);
const line = (values: number[]) => values.map((v, i) => [32 + step * i, 125 - v * 1.2].join(',')).join(' ');

@Component({
  standalone: true,
  selector: 'fd-comparison',
  imports: [RouterLink, DecimalPipe, SectionHeaderComponent],
  templateUrl: './comparison.component.html',
  styleUrls: ['./comparison.component.scss'],
})
export class ComparisonComponent implements OnChanges {
  @Input({ required: true }) pairs: Pair[] = [];
  @Input() initialKind?: Pair['first']['kind'];
  readonly start = FIRST_YEAR;
  readonly end = LAST_YEAR;
  readonly step = step;
  readonly ticks = [0, 25, 50, 75, 100];
  readonly years = [1980, 1990, 2000, 2010, 2020];
  readonly route = routeFor;
  current?: Pair;
  trend?: ReturnType<typeof trendStory> & { lineA: string; lineB: string };
  index = 0;
  gap = 0;
  widest = '';

  ngOnChanges() {
    if (this.current && this.pairs.includes(this.current)) return;
    const first = this.pairs.filter(pair => pair.first.kind === this.initialKind);
    this.shuffle(first.length ? first : this.pairs);
  }

  shuffle(pool = this.pairs) {
    this.trend = undefined;
    this.current = sample(pool, this.current);
    if (!this.current) return;
    const { first, second, measures } = this.current;
    if (first.kind === 'things') {
      const story = trendStory(this.current);
      this.trend = { ...story, lineA: line(story.a), lineB: line(story.b) };
      this.index = story.index;
    } else {
      const gaps = first.values.map((value, i) => Math.abs(value - second.values[i]));
      this.gap = Math.max(...gaps);
      this.widest = measures[gaps.indexOf(this.gap)].toLowerCase();
    }
  }
}
