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
  startAt,
  documentId,
} from 'firebase/firestore';
import { environment } from 'src/environments/environment';
import { Chart, registerables } from 'chart.js';
import { colorFor, topicHeading, topicTitle, withdrawnTopics } from 'src/app/shared/palette';
import { ProfileFilters } from 'src/app/shared/profile-filters';
import { topicIcon } from 'src/app/shared/icons';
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
const SAMPLE_SIZE = 200;

interface SimilarCard {
  id: string;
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
  @ViewChild('relevanceChart')
  set canvas(ref: ElementRef<HTMLCanvasElement> | undefined) {
    this.releaseChart();
    if (ref) this.initializeChart(ref.nativeElement);
  }

  state: 'loading' | 'ready' | 'failed' = 'loading';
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
      this.records = [];
      this.topic = params.get('topic')!;
      this.bundledId = iconManifest.things.includes(this.topic) ? this.topic : '';
      this.icon = topicIcon(this.topic);
      this.heading = topicHeading(this.topic);
      this.color = colorFor(this.topic);
      this.similar = [];
      this.content?.scrollToTop(0);
      try {
        await Promise.all([this.fetchTopicMeta(), this.fetchRecords()]);
      } catch {
        if (request === this.request) this.state = 'failed';
        return;
      }
      if (request !== this.request) return;
      this.models = [...new Set(this.records.map(modelId).filter(Boolean))].sort();
      this.applyModels(this.filters.get('things', []).models);
      this.state = 'ready';
      this.fetchSimilar().catch(() => {
        // A failed optional comparison should not replace the loaded chart.
      });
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
    const snapshot = await getDoc(doc(db, 'topics', requested));
    const data = snapshot.data() as any;
    if (!data || request !== this.request) return;
    this.icon = topicIcon(requested, data['icon_svg']);
    this.heading = topicHeading(requested, data['displayName']);
    // Ionic retains earlier views. Only the active detail can update the tab.
    if (this.router.isActive(this.router.createUrlTree(['/on', requested]), false)) {
      this.title.setTitle('data on ' + topicTitle(requested, data['displayName']));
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
    this.currentSeries = seriesFor(selectedRuns(this.records, this.selected));
    if (this.chart) {
      this.chart.data.datasets[0].data = this.currentSeries;
      this.chart.update('none');
    }
    // A single sample keeps changes to the matches attributable to the filter.
    if (this.sample.size) this.updateMatches();
  }

  async fetchRecords() {
    const request = this.request;
    const relevanceCollection = collection(db, 'relevance');
    const q = query(relevanceCollection, where('topic', '==', this.topic));
    const querySnapshot = await getDocs(q);
    if (request !== this.request) return;
    this.records = querySnapshot.docs.map((doc) => doc.data());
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

  // Correlate this topic's curve against a sample of other topics and keep
  // the closest shapes. A sample keeps Firestore reads bounded — the archive
  // holds thousands of topics.
  async fetchSimilar() {
    if (!this.records.length) return;
    const requested = this.topic;
    const request = this.request;

    // Relevance doc ids start with the topic name, so a plain limit() would
    // always sample the same alphabetical head. Start at a random letter and
    // top up from the beginning when the window lands near the end.
    const randomStart = String.fromCharCode(
      97 + Math.floor(Math.random() * 26)
    );
    const sampleSnap = await getDocs(
      query(
        collection(db, 'relevance'),
        orderBy(documentId()),
        startAt(randomStart),
        limit(SAMPLE_SIZE)
      )
    );
    let sampleDocs = sampleSnap.docs;
    if (sampleDocs.length < SAMPLE_SIZE) {
      const topUpSnap = await getDocs(
        query(
          collection(db, 'relevance'),
          orderBy(documentId()),
          limit(SAMPLE_SIZE - sampleDocs.length)
        )
      );
      sampleDocs = sampleDocs.concat(topUpSnap.docs);
    }

    if (request !== this.request) return;
    for (const d of sampleDocs) {
      const data = d.data();
      const id = data['topic'];
      if (!id || id === requested || withdrawnTopics.has(id)) continue;
      const runs = this.sample.get(id) ?? [];
      runs.push(data);
      this.sample.set(id, runs);
    }
    await this.updateMatches();
  }

  private async updateMatches() {
    const comparison = ++this.comparison;
    this.similar = [];
    const matches = [...this.sample]
      .map(([id, records]) => {
        const runs = selectedRuns(records, this.selected);
        if (!runs.length) return null;
        const series = seriesFor(runs);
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
        const docs = await getDocs(query(collection(db, 'topics'), where(documentId(), 'in', fresh)));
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
      icon: topicIcon(m.id),
      title: this.names.get(m.id) ?? topicHeading(m.id),
      color: colorFor(m.id),
      r: m.r,
      ...sparkline(m.series),
    }));
  }
}
