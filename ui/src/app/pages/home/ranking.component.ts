import { Component, Input, OnChanges } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { SubjectIconComponent } from '../../shared/subject-icon.component';
import { PALETTE } from '../../shared/palette';
import { RankedArchive, routeFor } from './home-data';
import { Ranking, randomRanking, ranking } from './home-charts';
import { SectionHeaderComponent } from './section-header.component';

@Component({
  standalone: true,
  selector: 'fd-ranking',
  imports: [RouterLink, DecimalPipe, SubjectIconComponent, SectionHeaderComponent],
  templateUrl: './ranking.component.html',
  styleUrls: ['./ranking.component.scss'],
})
export class RankingComponent implements OnChanges {
  @Input({ required: true }) archives: RankedArchive[] = [];
  readonly route = routeFor;
  readonly colors = PALETTE;
  current?: Ranking;

  ngOnChanges() { this.shuffle(); }

  shuffle() {
    this.current = this.archives.length ? randomRanking(this.archives, this.current) : undefined;
  }

  change(index: number) {
    if (this.current) this.current = ranking(this.current.archive, this.current.best, index);
  }
}
