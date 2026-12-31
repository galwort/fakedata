import { TitleCasePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, Input, OnChanges } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SubjectIconComponent } from '../../shared/subject-icon.component';
import { sparkline } from '../../shared/trends';
import { SectionHeaderComponent } from './section-header.component';
import { HomeSkeletonComponent } from './home-skeleton.component';
import { HomeCard, routeFor } from './home-data';

type Filter = 'all' | HomeCard['kind'];
const limit = 6;

// Give each archive a column on desktop and interleave the same entries on
// phones. Fill any gaps with the most recent remaining entries in the feed.
function mixed(cards: readonly HomeCard[], pending: readonly HomeCard['kind'][]) {
  const kinds = ['things', 'people', 'places'] as const;
  const groups = kinds.map(kind => {
    const available = cards.filter(c => c.kind === kind);
    return !available.length && pending.includes(kind) ? null : available;
  });
  const result: (HomeCard | null)[] = [];
  for (let i = 0; i < 2; i++) {
    for (const group of groups) {
      // Reserve each pending source's own slots to avoid shuffling links.
      if (group === null) result.push(null);
      else if (group[i]) result.push(group[i]);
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
    // Latest shares its source cards with other views. Capitalize just this
    // heading, preserving mixed-case names such as iPhone and eBay.
    const title = card.title.replace(/^\p{Ll}(?!\p{Lu})/u, letter => letter.toUpperCase());
    return { card: { ...card, title }, trend };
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
  imports: [RouterLink, SubjectIconComponent, TitleCasePipe, SectionHeaderComponent, HomeSkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './latest.component.html',
  styleUrls: ['./latest.component.scss'],
})
export class LatestComponent implements OnChanges {
  @Input({ required: true }) cards: readonly HomeCard[] = [];
  @Input() pending: readonly HomeCard['kind'][] = [];
  readonly route = routeFor;
  readonly filters: Filter[] = ['all', 'people', 'places', 'things'];
  selected: Filter = 'all';
  visible: (ReturnType<typeof preview> | null)[] = [];
  available = new Set<Filter>();

  ngOnChanges() {
    this.available = new Set<Filter>(['all', ...this.cards.map(c => c.kind)]);
    this.show(this.available.has(this.selected) ? this.selected : 'all');
  }

  show(filter: Filter) {
    this.selected = filter;
    const entries = filter === 'all' ? mixed(this.cards, this.pending) : this.cards.filter(c => c.kind === filter).slice(0, limit);
    this.visible = entries.map(card => card ? preview(card) : null);
  }
}
