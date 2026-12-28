import { Component, OnInit } from '@angular/core';
import { getApp, getApps, initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs } from 'firebase/firestore';
import { environment } from 'src/environments/environment';
import { Router } from '@angular/router';
import { topicHeading, withdrawnTopics } from 'src/app/shared/palette';
import { topicIcon } from 'src/app/shared/icons';
import { ProfileFilters } from 'src/app/shared/profile-filters';
import { FIRST_YEAR, modelId, Relevance, selectedRuns, seriesFor } from 'src/app/shared/trends';

const app = getApps().length ? getApp() : initializeApp(environment.firebase);
const db = getFirestore(app);

type SortField =
  | 'title'
  | 'insertMs'
  | 'modifiedMs'
  | 'runs'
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
  runs: number;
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
  readonly columns: { field: SortField; label: string; numeric?: boolean }[] = [
    { field: 'title', label: 'Thing' },
    { field: 'insertMs', label: 'Created' },
    { field: 'modifiedMs', label: 'Updated' },
    { field: 'runs', label: 'Runs', numeric: true },
    { field: 'avg', label: 'Avg', numeric: true },
    { field: 'peak', label: 'Peak', numeric: true },
    { field: 'peakYear', label: 'Peak year', numeric: true },
  ];
  topics: Topic[] = [];
  models: string[] = [];
  selected: string[] = [];
  private rows: TopicRow[] = [];
  view: TopicRow[] = [];
  searchQuery = '';
  loaded = false;
  failed = false;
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
    const [topicsSnap, relevanceSnap] = await Promise.all([
      getDocs(collection(db, 'topics')),
      getDocs(collection(db, 'relevance')),
    ]);

    const recordsByTopic = new Map<string, Relevance[]>();
    for (const d of relevanceSnap.docs) {
      const data = d.data();
      const id = data['topic'];
      if (typeof id !== 'string' || !id) continue;
      const records = recordsByTopic.get(id) ?? [];
      records.push(data);
      recordsByTopic.set(id, records);
    }

    cachedTopics = topicsSnap.docs.map((doc) => {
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
        records: recordsByTopic.get(doc.id) ?? [],
      };
    });
    this.setTopics(cachedTopics);
  }

  setTopics(topics: Topic[]) {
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
      const series = seriesFor(records);
      const hasData = series.some((v) => v > 0);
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
        runs: records.length,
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
    const isStat = field === 'avg' || field === 'peak' || field === 'peakYear';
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
    this.router.navigate(['/on', topicId]);
  }
}
