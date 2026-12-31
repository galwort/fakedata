import { Component, OnInit } from '@angular/core';
import { getApp, getApps, initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs } from 'firebase/firestore';
import { environment } from 'src/environments/environment';
import { Router } from '@angular/router';
import { topicHeading, withdrawnTopics } from 'src/app/shared/palette';
import { topicIcon } from 'src/app/shared/icons';
import { ProfileFilters } from 'src/app/shared/profile-filters';
import { withTimeout } from 'src/app/shared/with-timeout';
import { mergeThingRuns } from 'src/app/shared/thing-frontier';
import { FIRST_YEAR, modelId, Relevance, selectedRuns, seriesFor, volatility } from 'src/app/shared/trends';

const app = getApps().length ? getApp() : initializeApp(environment.firebase);
const db = getFirestore(app);

type SortField =
  | 'title'
  | 'insertMs'
  | 'modifiedMs'
  | 'volatility'
  | 'avg'
  | 'peak'
  | 'peakYear';

interface Topic {
  id: string;
  title: string;
  icon?: string;
  formattedInsertTime: string;
  formattedModifiedTime: string;
  insertMs: number;
  modifiedMs: number;
  records: Relevance[];
}

interface TopicRow extends Topic {
  volatility: number;
  volatilityDisplay: string;
  hasData: boolean;
  avg: number;
  peak: number;
  peakYear: number;
  avgDisplay: string;
  peakDisplay: string;
  peakYearDisplay: string;
}

// Cache the original records so a revisit never inherits a filtered set of rows.
let cachedTopics: Topic[] | undefined;

@Component({
  selector: 'app-topics',
  templateUrl: './topics.page.html',
  styleUrls: ['./topics.page.scss'],
})
export class TopicsPage implements OnInit {
  readonly columns: { field: SortField; label: string; numeric?: boolean; description?: string }[] = [
    { field: 'title', label: 'Thing' },
    {
      field: 'volatility', label: 'Volatility', numeric: true,
      description: 'Standard deviation of yearly changes in relevance, measured in percentage points (pp).',
    },
    { field: 'avg', label: 'Avg', numeric: true },
    { field: 'peak', label: 'Peak', numeric: true },
    { field: 'peakYear', label: 'Peak year', numeric: true },
    { field: 'insertMs', label: 'Created' },
    { field: 'modifiedMs', label: 'Updated' },
  ];
  topics: Topic[] = [];
  models: string[] = [];
  selected: string[] = [];
  private rows: TopicRow[] = [];
  view: TopicRow[] = [];
  searchQuery = '';
  loaded = false;
  failed = false;
  scoresPending = false;
  scoresFailed = false;
  sortField: SortField = 'modifiedMs';
  sortAsc = false;

  constructor(private router: Router, private filters: ProfileFilters) {}

  ngOnInit() {
    if (cachedTopics) this.setTopics(cachedTopics);
    this.fetchTopics().catch(() => {
      // A failed refresh should leave the cached archive usable.
      this.failed = !this.loaded;
    });
  }

  ionViewWillEnter() {
    if (!this.loaded) return;
    const { models } = this.filters.get('things', []);
    if (models.join() !== this.selected.join()) this.applyModels(models);
  }

  async fetchTopics() {
    const reviews = withTimeout(getDocs(collection(db, 'relevance'))).catch(() => undefined);
    const topicsSnap = await withTimeout(getDocs(collection(db, 'topics')));
    if (topicsSnap.metadata.fromCache && topicsSnap.empty) throw new Error('Things unavailable');
    // A newly admitted topic remains in the queue until all six runs commit.
    const topics: Topic[] = topicsSnap.docs.filter(doc => doc.data()['runs'] !== 0).map((doc) => {
      const data = doc.data();
      const insertTime = data['insert_time']?.toDate?.();
      const modifiedTime = data['modified_time']?.toDate?.();
      return {
        id: doc.id,
        title: topicHeading(doc.id, data['displayName']),
        icon: topicIcon(doc.id, data['icon_svg']),
        formattedInsertTime: this.formatDate(insertTime),
        formattedModifiedTime: this.formatDate(modifiedTime),
        insertMs: insertTime ? insertTime.getTime() : 0,
        modifiedMs: modifiedTime ? modifiedTime.getTime() : 0,
        records: [],
      };
    });
    // A cached table remains usable while it refreshes. On first visit the
    // smaller metadata request can supply names and dates before the scores.
    if (!this.loaded) this.setTopics(topics, true);
    const relevanceSnap = await reviews;
    if (!relevanceSnap || (relevanceSnap.metadata.fromCache && relevanceSnap.empty)) {
      if (this.scoresPending) {
        this.scoresPending = false;
        this.scoresFailed = true;
      }
      return;
    }

    const recordsByTopic = new Map<string, Relevance[]>();
    for (const d of relevanceSnap.docs) {
      const data = d.data();
      const id = data['topic'];
      if (typeof id !== 'string' || !id) continue;
      const records = recordsByTopic.get(id) ?? [];
      records.push(data);
      recordsByTopic.set(id, records);
    }

    for (const topic of topics) {
      topic.records = mergeThingRuns(topic.id, recordsByTopic.get(topic.id) ?? []);
    }
    cachedTopics = topics;
    this.setTopics(cachedTopics);
  }

  setTopics(topics: Topic[], scoresPending = false) {
    this.scoresPending = scoresPending;
    this.scoresFailed = false;
    this.topics = topics.filter(topic => !withdrawnTopics.has(topic.id));
    const models = new Set<string>();
    for (const topic of this.topics) {
      for (const record of topic.records) {
        const id = modelId(record);
        if (id) models.add(id);
      }
    }
    this.models = [...models].sort();
    this.applyModels(this.filters.get('things', []).models);
    this.failed = false;
    this.loaded = true;
  }

  selectModels(selected: string[]) {
    this.filters.set('things', selected, []);
    this.applyModels(selected);
  }

  private applyModels(models: string[]) {
    this.selected = models.filter(id => this.models.includes(id));
    this.rows = [];
    for (const topic of this.topics) {
      const records = selectedRuns(topic.records, this.selected);
      if (this.selected.length && !records.length) continue;
      const series = seriesFor(topic.records, this.selected);
      // A run of all zeroes is a valid flat series. An empty archive row has no scores.
      const hasData = records.length > 0;
      const variation = volatility(series);
      let avg = 0;
      let peak = 0;
      let peakYear = 0;
      if (hasData) {
        let peakIndex = 0;
        series.forEach((v, i) => {
          if (v > series[peakIndex]) peakIndex = i;
        });
        avg = series.reduce((sum, v) => sum + v, 0) / series.length;
        peak = series[peakIndex];
        peakYear = FIRST_YEAR + peakIndex;
      }

      this.rows.push({
        ...topic,
        records,
        volatility: variation,
        volatilityDisplay: hasData ? `${(variation * 100).toFixed(1)} pp` : '—',
        hasData,
        avg,
        peak,
        peakYear,
        avgDisplay: hasData ? `${Math.round(avg * 100)}%` : '—',
        peakDisplay: hasData ? `${Math.round(peak * 100)}%` : '—',
        peakYearDisplay: hasData ? `${peakYear}` : '—',
      });
    }
    this.applySort();
  }

  private formatDate(date?: Date): string {
    return date
      ? `${date.getMonth() + 1}/${date.getDate()}/${date.getFullYear()}`
      : '';
  }

  sortBy(field: SortField) {
    if (this.sortField === field) {
      this.sortAsc = !this.sortAsc;
    } else {
      this.sortField = field;
      this.sortAsc = field === 'title';
    }
    this.applySort();
  }

  private applySort() {
    const dir = this.sortAsc ? 1 : -1;
    const field = this.sortField;
    const isStat = field === 'volatility' || field === 'avg' || field === 'peak' || field === 'peakYear';
    this.rows.sort((a, b) => {
      // Topics with no relevance data sort last on stat columns either way.
      if (isStat && a.hasData !== b.hasData) return a.hasData ? -1 : 1;
      const av = a[field];
      const bv = b[field];
      if (typeof av === 'string' && typeof bv === 'string') {
        return av.localeCompare(bv) * dir;
      }
      return ((av as number) - (bv as number)) * dir;
    });
    this.updateView();
  }

  updateView() {
    const normalize = (value: string) =>
      value.toLowerCase().replace(/['’]/g, '').replace(/[-_–—\s]+/g, ' ').trim();
    const query = normalize(this.searchQuery);
    this.view = query
      ? this.rows.filter((t) =>
          normalize(t.title).includes(query) || normalize(t.id).includes(query)
        )
      : this.rows;
  }

  navigateToTopic(topicId: string) {
    this.router.navigate(['/things', topicId]);
  }
}
