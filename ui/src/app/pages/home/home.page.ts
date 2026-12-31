import { Component, ElementRef, HostListener, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { buildRotation, Headline } from './home-rotation';
import { HomeArchive, HomeCard, RankedArchive, homePeople, homePlaces, homeThings } from './home-data';
import { comparisons, Pair, sample } from './home-charts';

type Kind = HomeArchive['kind'];

@Component({
  selector: 'app-home',
  templateUrl: 'home.page.html',
  styleUrls: ['home.page.scss'],
})
export class HomePage implements OnInit, OnDestroy {
  cards: HomeCard[] = [];
  ranked: RankedArchive[] = [];
  pairs: Pair[] = [];
  pending: Kind[] = ['things', 'people', 'places'];
  // Draw the first section before fetching. The fastest response shouldn't
  // always occupy the comparison or ranking, and later arrivals mustn't
  // shuffle the chart somebody is already reading.
  readonly comparisonKind = sample(this.pending);
  readonly rankingKind = sample<RankedArchive['kind']>(['people', 'places']);
  get loaded() { return !this.pending.length; }
  get waitingForRanking() { return this.pending.some(kind => kind !== 'things'); }
  private entries: Headline[] = [];
  measureText = '';
  rotationIndex = 0;
  private timer?: ReturnType<typeof setInterval>;
  private entered = false;
  private destroyed = false;
  private stopFitting?: () => void;

  get rotation() { return this.entries; }

  set rotation(entries: Headline[]) {
    this.entries = entries;
    this.rotationIndex = 0;
    this.measureText = entries.map(item => 'Data on ' + item.title).join('\n');
    this.syncRotation();
  }

  ngOnInit() {
    this.fetchData();
  }

  // Ionic retains the home view between visits. Do not keep it rotating offscreen.
  ionViewDidEnter() {
    this.entered = true;
    this.syncRotation();
  }

  ionViewWillLeave() {
    this.entered = false;
    clearInterval(this.timer);
  }

  ngOnDestroy() {
    this.destroyed = true;
    clearInterval(this.timer);
    this.stopFitting?.();
  }

  @ViewChild('headlineLine')
  set headlineLine(ref: ElementRef<HTMLElement> | undefined) {
    this.stopFitting?.();
    if (!ref) return;

    const line = ref.nativeElement;
    const heading = line.parentElement!;
    // Observe a zero-height ruler so changing the visible font cannot resize it.
    const ruler = heading.querySelector<HTMLElement>('.measure')!;
    const sample = ruler.querySelector<HTMLElement>('.sample')!;
    const fit = () => {
      const available = ruler.getBoundingClientRect().width;
      const widest = sample.getBoundingClientRect().width;
      if (available > 1 && widest > 0) {
        line.style.fontSize = `${Math.min(1, (available - 1) / widest)}em`;
      }
    };

    // The sample stays at the design size. Only a new set of labels, a font
    // change or a resize can affect the fit, never the current rotation index.
    const resize = new ResizeObserver(fit);
    resize.observe(ruler);
    resize.observe(sample);
    fit();
    this.stopFitting = () => resize.disconnect();
  }

  async fetchData(requests: Record<Kind, Promise<HomeArchive>> = {
    things: homeThings(), people: homePeople(), places: homePlaces(),
  }) {
    const archives = await Promise.all(this.pending.map(async kind => {
      const archive = await requests[kind].catch(() => undefined);
      if (this.destroyed) return;
      this.pending = this.pending.filter(k => k !== kind);
      if (!archive?.cards.length) return;
      // Only profile additions have a publication time. Use the original
      // roster for rankings and the banner without marking it as new.
      this.cards = this.cards.concat(archive.cards.filter(c => c.modifiedMs > 0))
        .sort((a, b) => b.modifiedMs - a.modifiedMs);
      this.pairs = this.pairs.concat(comparisons([archive]));
      if (archive.kind !== 'things') this.ranked = this.ranked.concat(archive);
      return archive;
    }));
    if (this.destroyed) return;
    // Fit one common font size once every available banner label is known.
    const subjects = (archive?: HomeArchive) =>
      archive?.cards.map(card => ({ id: card.id, name: card.title, slug: card.slug })) ?? [];
    this.rotation = buildRotation(this.cards.filter(c => c.kind === 'things').slice(0, 12),
      subjects(archives[1]), subjects(archives[2]), 12);
  }

  @HostListener('document:visibilitychange')
  syncRotation() {
    clearInterval(this.timer);
    if (this.destroyed || !this.entered || document.hidden || this.rotation.length < 2) return;
    // Update the existing link, underline and sparkle together in one render.
    this.timer = setInterval(() => {
      this.rotationIndex = (this.rotationIndex + 1) % this.rotation.length;
    }, 5000);
  }
}
