import { TitleCasePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, Input, OnChanges } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SubjectIconComponent } from '../../shared/subject-icon.component';
import { sparkline } from '../../shared/trends';
import { SectionHeaderComponent } from './section-header.component';
import type { HomeCard } from './home-data';

type Filter = 'all' | HomeCard['kind'];
const limit = 6;

// Give each archive a column on desktop and interleave the same entries on
// phones. Fill any gaps with the most recent remaining entries in the feed.
function mixed(cards: readonly HomeCard[]): HomeCard[] {
  const groups = ['things', 'people', 'places'].map(kind => cards.filter(c => c.kind === kind));
  const result: HomeCard[] = [];
  for (let i = 0; i < 2; i++) {
    for (const group of groups) {
      if (group[i]) result.push(group[i]);
    }
  }
  for (const card of cards) {
    if (result.length === limit) break;
    if (!result.includes(card)) result.push(card);
  }
  return result;
}

function preview(card: HomeCard) {
  const { kind, values } = card;
  if (kind === 'things') {
    // Fit the trend to its own range, leaving small fluctuations small.
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = Math.max(max - min, .22);
    const trend = sparkline(values.map(v => .5 + (v - (max + min) / 2) / span));
    return { card, trend };
  }
  if (kind === 'people') {
    const ends = values.map((_, i) => {
      const angle = i * 2 * Math.PI / values.length;
      return [Math.sin(angle) * 100, -Math.cos(angle) * 100];
    });
    const dots = ends.map((end, i) => end.map(v => v * values[i] / 100));
    return { card, radar: { ends, dots, grid: ends.join(' '), polygon: dots.join(' ') } };
  }
  return { card };
}

@Component({
  selector: 'fd-latest',
  standalone: true,
  imports: [RouterLink, SubjectIconComponent, TitleCasePipe, SectionHeaderComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './latest.component.html',
  styleUrls: ['./latest.component.scss'],
})
export class LatestComponent implements OnChanges {
  @Input({ required: true }) cards: readonly HomeCard[] = [];
  readonly filters: Filter[] = ['all', 'people', 'places', 'things'];
  selected: Filter = 'all';
  visible: ReturnType<typeof preview>[] = [];
  available = new Set<Filter>();

  ngOnChanges() {
    this.available = new Set<Filter>(['all', ...this.cards.map(c => c.kind)]);
    this.show(this.available.has(this.selected) ? this.selected : 'all');
  }

  show(filter: Filter) {
    this.selected = filter;
    const entries = filter === 'all' ? mixed(this.cards) : this.cards.filter(c => c.kind === filter).slice(0, limit);
    this.visible = entries.map(preview);
  }
}
