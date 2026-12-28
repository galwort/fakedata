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
import { topicIcon } from 'src/app/shared/icons';
import iconManifest from 'icons/index.json';
import {
  FIRST_YEAR,
  LAST_YEAR,
  MIN_MATCH,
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
  meta: string;
  points: string;
  endX: number;
  endY: number;
}

@Component({
  selector: 'app-on',
  templateUrl: './on.page.html',
  styleUrls: ['./on.page.scss', '../../shared/subject-heading.scss'],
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
  topic_title = '';
  heading = '';
  records: any[] = [];
  chart?: Chart<'line', number[], string>;
  private themeObserver?: MutationObserver;
  color = '#1a1a1a';
  updated = '';
  hasData = false;
  peakYear = '';
  peakPct = 0;
  latestPct = 0;
  lastYear = LAST_YEAR;
  similar: SimilarCard[] = [];
  private currentSeries: number[] = [];

  constructor(private route: ActivatedRoute, private router: Router, private title: Title) {
    Chart.register(...registerables);
  }

  ngOnInit() {
    this.route.paramMap.subscribe(async (params) => {
      const request = ++this.request;
      this.state = 'loading';
      this.updated = '';
      this.records = [];
      this.topic = params.get('topic')!;
      this.bundledId = iconManifest.things.includes(this.topic) ? this.topic : '';
      this.icon = topicIcon(this.topic);
      this.topic_title = topicTitle(this.topic);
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
      this.currentSeries = seriesFor(this.records);
      this.computeStats(YEARS, this.currentSeries);
      this.state = 'ready';
      this.fetchSimilar().catch(() => {
        // A failed optional comparison should not replace the loaded chart.
      });
    });
  }

  ngOnDestroy() {
    this.request++;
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
    this.topic_title = topicTitle(requested, data['displayName']);
    this.heading = topicHeading(requested, data['displayName']);
    // Ionic retains earlier views. Only the active detail can update the tab.
    if (this.router.isActive(this.router.createUrlTree(['/on', requested]), false)) {
      this.title.setTitle('data on ' + this.topic_title);
    }
    const modified = data['modified_time']?.toDate?.();
    this.updated = modified
      ? `${
          modified.getMonth() + 1
        }/${modified.getDate()}/${modified.getFullYear()}`
      : '';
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
    if (!this.hasData) return;
    const requested = this.topic;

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

    const recordsByTopic: Record<string, any[]> = {};
    for (const d of sampleDocs) {
      const data = d.data() as any;
      const id = data['topic'];
      if (!id || id === requested || withdrawnTopics.has(id)) continue;
      (recordsByTopic[id] ||= []).push(data);
    }

    const matches = Object.entries(recordsByTopic)
      .map(([id, records]) => {
        const series = seriesFor(records);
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
    const names = new Map<string, string>();
    const fresh = matches.map(m => m.id).filter(id => !iconManifest.things.includes(id));
    if (fresh.length && this.topic === requested) {
      try {
        const docs = await getDocs(query(collection(db, 'topics'), where(documentId(), 'in', fresh)));
        for (const entry of docs.docs) {
          const data = entry.data();
          topicIcon(entry.id, data['icon_svg']);
          names.set(entry.id, topicHeading(entry.id, data['displayName']));
        }
      } catch {
        // Trends remain available offline with the standard fallback icon.
      }
    }

    // A click may have navigated to another topic while we were fetching.
    if (this.topic !== requested) return;

    this.similar = matches.map((m) => ({
      id: m.id,
      icon: topicIcon(m.id),
      title: names.get(m.id) ?? topicHeading(m.id),
      color: colorFor(m.id),
      meta: `r = ${m.r.toFixed(3)}`,
      ...sparkline(m.series),
    }));
  }

  private computeStats(years: string[], scores: number[]) {
    this.hasData = scores.some((s) => s > 0);
    if (!this.hasData) return;
    let peakIndex = 0;
    scores.forEach((s, i) => {
      if (s > scores[peakIndex]) peakIndex = i;
    });
    this.peakYear = years[peakIndex];
    this.peakPct = Math.round(scores[peakIndex] * 100);
    this.latestPct = Math.round(scores[scores.length - 1] * 100);
  }
}
