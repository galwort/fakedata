import { Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { IonContent } from '@ionic/angular';
import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getFirestore,
  collection,
  query,
  where,
  getDocs,
  getDoc,
  doc,
  limit,
  orderBy,
  documentId,
} from 'firebase/firestore';
import { environment } from 'src/environments/environment';
import { Chart, registerables } from 'chart.js';
import { colorFor, thingTabTitle, topicHeading, withdrawnTopics } from 'src/app/shared/palette';
import { withTimeout } from '../../shared/with-timeout';
import { ProfileFilters } from 'src/app/shared/profile-filters';
import { topicIcon } from 'src/app/shared/icons';
import { archivedThingIds, archivedThingRuns, mergeThingRuns } from 'src/app/shared/thing-frontier';
import iconManifest from 'icons/index.json';
import {
  FIRST_YEAR,
  LAST_YEAR,
  MIN_MATCH,
  modelId,
  Relevance,
  selectedRuns,
  seriesFor,
  sparkline,
  pearson,
} from 'src/app/shared/trends';

const app = getApps().length ? getApp() : initializeApp(environment.firebase);
const db = getFirestore(app);

const YEARS = Array.from({ length: LAST_YEAR - FIRST_YEAR + 1 }, (_, i) => String(FIRST_YEAR + i));
const MONO = "'Roboto Mono', 'SFMono-Regular', Consolas, monospace";
const RECENT_TOPICS = 30; // Firestore's 'in' query limit.

interface SimilarCard {
  id: string;
  bundledId?: string;
  icon?: string;
  title: string;
  color: string;
  r: number;
  points: string;
  endX: number;
  endY: number;
}

@Component({
  selector: 'app-on',
  templateUrl: './on.page.html',
  styleUrls: ['../../shared/profile-layout.scss', '../../shared/subject-heading.scss',
    '../../shared/similar.scss', './on.page.scss'],
})
export class OnPage implements OnInit, OnDestroy {
  @ViewChild(IonContent) content?: IonContent;

  // Bind to this view's canvas only after Angular swaps out the placeholder.
  private chartCanvas?: HTMLCanvasElement;
  @ViewChild('relevanceChart')
  set canvas(ref: ElementRef<HTMLCanvasElement> | undefined) {
    // Changes to neighboring conditional views can refresh this query too.
    if (this.chartCanvas === ref?.nativeElement) return;
    this.releaseChart();
    this.chartCanvas = ref?.nativeElement;
    if (this.chartCanvas) this.initializeChart(this.chartCanvas);
  }

  state: 'loading' | 'ready' | 'failed' = 'loading';
  metadataPending = false;
  similarPending = false;
  private request = 0;
  topic = '';
  bundledId = '';
  icon?: string;
  heading = '';
  records: Relevance[] = [];
  models: string[] = [];
  selected: string[] = [];
  chart?: Chart<'line', number[], string>;
  private themeObserver?: MutationObserver;
  color = '#1a1a1a';
  private sample = new Map<string, Relevance[]>();
  private names = new Map<string, string>();
  private comparison = 0;
  similar: SimilarCard[] = [];
  private currentSeries: number[] = [];

  constructor(private route: ActivatedRoute, private router: Router, private title: Title, private filters: ProfileFilters) {
    Chart.register(...registerables);
  }

  ngOnInit() {
    this.route.paramMap.subscribe(async (params) => {
      const request = ++this.request;
      this.state = 'loading';
      this.sample.clear();
      this.names.clear();
      this.comparison++;
      this.metadataPending = true;
      this.similarPending = false;
      this.models = [];
      this.records = [];
      this.topic = params.get('topic')!;
      this.bundledId = iconManifest.things.includes(this.topic) ? this.topic : '';
      this.icon = topicIcon(this.topic);
      this.heading = topicHeading(this.topic);
      this.color = colorFor(this.topic);
      this.similar = [];
      this.content?.scrollToTop(0);
      // A title or icon refresh shouldn't hold up the chart. The slug and
      // bundled artwork remain usable if the optional metadata read fails.
      this.fetchTopicMeta().catch(() => {}).finally(() => {
        if (request === this.request) this.metadataPending = false;
      });
      try {
        await this.fetchRecords();
      } catch {
        if (request === this.request) this.state = 'failed';
        return;
      }
      if (request !== this.request) return;
      this.models = [...new Set(this.records.map(modelId).filter(Boolean))].sort();
      this.applyModels(this.filters.get('things', []).models);
      this.state = 'ready';
      if (this.records.length) this.loadSimilar(() => this.fetchSimilar());
    });
  }

  ngOnDestroy() {
    this.request++;
    this.comparison++;
    this.releaseChart();
  }

  private releaseChart() {
    this.themeObserver?.disconnect();
    this.chart?.destroy();
    this.chart = undefined;
  }

  async fetchTopicMeta() {
    const request = this.request;
    const requested = this.topic;
    const snapshot = await withTimeout(getDoc(doc(db, 'topics', requested)));
    const data = snapshot.data() as any;
    if (!data || request !== this.request) return;
    this.icon = topicIcon(requested, data['icon_svg']);
    this.heading = topicHeading(requested, data['displayName']);
    const tabTitle = thingTabTitle(requested, data['inlineName']);
    // Ionic retains earlier views. Only the active detail can update the tab.
    if (this.router.isActive(this.router.createUrlTree(['/things', requested]), false)) {
      this.title.setTitle(tabTitle);
    }
  }

  ionViewWillEnter() {
    if (this.state !== 'ready') return;
    const { models } = this.filters.get('things', []);
    if (this.selected.join() !== models.join()) this.applyModels(models);
  }

  selectModels(models: string[]) {
    this.filters.set('things', models, []);
    this.applyModels(models);
  }

  private applyModels(models: string[]) {
    this.selected = models.filter(id => this.models.includes(id));
    this.currentSeries = seriesFor(this.records, this.selected);
    if (this.chart) {
      this.chart.data.datasets[0].data = this.currentSeries;
      this.chart.update('none');
    }
    // A single sample keeps changes to the matches attributable to the filter.
    if (this.sample.size) this.loadSimilar(() => this.updateMatches());
  }

  async fetchRecords() {
    const request = this.request;
    const relevanceCollection = collection(db, 'relevance');
    const q = query(relevanceCollection, where('topic', '==', this.topic));
    const querySnapshot = await withTimeout(getDocs(q));
    if (request !== this.request) return;
    if (querySnapshot.metadata.fromCache && querySnapshot.empty) throw new Error('Relevance unavailable');
    this.records = mergeThingRuns(this.topic, querySnapshot.docs.map(doc => doc.data()));
  }

  initializeChart(canvas: HTMLCanvasElement) {
    const scores = this.currentSeries;
    // Canvas pixels don't inherit CSS. Resolve the same theme tokens as the
    // surrounding page once per palette change, then redraw without animation.
    const colors = () => {
      const css = getComputedStyle(canvas);
      const token = (name: string) => css.getPropertyValue('--fd-' + name).trim();
      return {
        accent: css.color,
        panel: token('panel') || token('paper'),
        ink: token('ink'),
        gray: token('gray'),
        rule: token('rule'),
      };
    };
    let paint = colors();
    const chart = this.chart = new Chart<'line', number[], string>(canvas, {
      type: 'line',
      data: {
        labels: YEARS,
        datasets: [
          {
            label: 'Relevance',
            data: scores,
            borderColor: () => paint.accent,
            borderWidth: 3,
            tension: 0,
            fill: false,
            pointRadius: scores.map((_, i) =>
              i === scores.length - 1 ? 4 : 0
            ),
            pointBackgroundColor: () => paint.accent,
            pointBorderColor: () => paint.accent,
            pointHoverRadius: 5,
            pointHoverBackgroundColor: () => paint.accent,
            pointHoverBorderColor: () => paint.panel,
            pointHoverBorderWidth: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: { top: 8, right: 16 } },
        interaction: { intersect: false, mode: 'index' },
        scales: {
          x: {
            grid: { display: false },
            border: { color: paint.ink, width: 2 },
            ticks: {
              color: () => paint.gray,
              maxTicksLimit: 9,
              maxRotation: 0,
              font: { family: MONO, size: 12 },
            },
          },
          y: {
            min: 0,
            max: 1,
            border: { display: false },
            grid: { color: () => paint.rule, drawTicks: false },
            ticks: {
              color: () => paint.gray,
              stepSize: 0.25,
              padding: 8,
              callback: (value) => `${Math.round((value as number) * 100)}%`,
              font: { family: MONO, size: 12 },
            },
          },
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            displayColors: false,
            backgroundColor: () => paint.ink,
            bodyColor: () => paint.panel,
            padding: 12,
            cornerRadius: 0,
            caretSize: 0,
            titleFont: { family: MONO, size: 12 },
            bodyFont: { family: MONO, size: 13, weight: 700 },
            callbacks: {
              title: () => '',
              label: (context) => {
                const year = context.label;
                const value = context.raw as number;
                return `${year} · ${Math.round(value * 100)}%`;
              },
            },
          },
        },
      },
    });
    this.themeObserver = new MutationObserver(() => {
      paint = colors();
      chart.options.scales!['x']!.border!.color = paint.ink;
      chart.update('none');
    });
    this.themeObserver.observe(document.documentElement, { attributeFilter: ['data-theme'] });
  }

  // Only the newest selection can dismiss its pending state. Failures and
  // valid empty results both remove this optional section without hiding the chart.
  private async loadSimilar(work: () => Promise<void>) {
    const comparison = ++this.comparison;
    this.similarPending = true;
    this.similar = [];
    try {
      await work();
    } catch {
      // A failed comparison must not replace the loaded chart.
    } finally {
      if (comparison === this.comparison) this.similarPending = false;
    }
  }

  // Use all bundled peers, plus recently added Things. Fetch by topic so a
  // document limit never cuts off runs and skews a peer's model averages.
  async fetchSimilar() {
    if (!this.records.length) return;
    const request = this.request;
    const peers = new Map<string, Relevance[]>();
    for (const id of archivedThingIds) {
      if (id === this.topic || withdrawnTopics.has(id)) continue;
      const records = archivedThingRuns(id);
      if (records.length) peers.set(id, records);
    }
    try {
      const recent = await withTimeout(getDocs(query(
        collection(db, 'topics'), orderBy('modified_time', 'desc'), limit(RECENT_TOPICS)
      )), 4000);
      if (request !== this.request) return;
      const ids: string[] = [];
      for (const entry of recent.docs) {
        const data = entry.data();
        if (data['runs'] === 0 || entry.id === this.topic || withdrawnTopics.has(entry.id)) continue;
        topicIcon(entry.id, data['icon_svg']);
        this.names.set(entry.id, topicHeading(entry.id, data['displayName']));
        if (!peers.has(entry.id)) ids.push(entry.id);
      }
      if (ids.length) {
        const live = await withTimeout(getDocs(query(collection(db, 'relevance'), where('topic', 'in', ids))), 4000);
        if (!live.metadata.fromCache) {
          for (const doc of live.docs) {
            const data = doc.data();
            const id = data['topic'];
            const runs = peers.get(id) ?? [];
            runs.push(data);
            peers.set(id, runs);
          }
          for (const id of ids) {
            const runs = peers.get(id);
            if (runs) peers.set(id, mergeThingRuns(id, runs));
          }
        }
      }
    } catch {
      // A failed refresh still leaves the complete bundled comparisons.
    }
    if (request !== this.request) return;
    this.sample = peers;
    await this.updateMatches();
  }

  private async updateMatches() {
    const comparison = this.comparison;
    const matches = [...this.sample]
      .map(([id, records]) => {
        const runs = selectedRuns(records, this.selected);
        if (!runs.length) return null;
        const series = seriesFor(records, this.selected);
        const r = pearson(this.currentSeries, series);
        return r === null ? null : { id, series, r };
      })
      .filter(
        (m): m is { id: string; series: number[]; r: number } =>
          m !== null && m.r >= MIN_MATCH
      )
      .sort((a, b) => b.r - a.r)
      .slice(0, 3);

    // Relevance records have only IDs. Resolve the saved labels as well as
    // icons for post-snapshot matches, even if the icon was cached earlier.
    const fresh = matches.map(m => m.id)
      .filter(id => !iconManifest.things.includes(id) && !this.names.has(id));
    if (fresh.length) {
      try {
        const docs = await withTimeout(getDocs(query(collection(db, 'topics'), where(documentId(), 'in', fresh))), 4000);
        if (comparison !== this.comparison) return;
        for (const entry of docs.docs) {
          const data = entry.data();
          topicIcon(entry.id, data['icon_svg']);
          this.names.set(entry.id, topicHeading(entry.id, data['displayName']));
        }
      } catch {
        // Trends remain available offline with the standard fallback icon.
      }
    }

    // Ignore results for a previous model selection or page.
    if (comparison !== this.comparison) return;

    this.similar = matches.map((m) => ({
      id: m.id,
      bundledId: iconManifest.things.includes(m.id) ? m.id : '',
      icon: topicIcon(m.id),
      title: this.names.get(m.id) ?? topicHeading(m.id),
      color: colorFor(m.id),
      r: m.r,
      ...sparkline(m.series),
    }));
  }
}
