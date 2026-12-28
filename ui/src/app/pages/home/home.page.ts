import { Component, ElementRef, HostListener, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { buildRotation, Headline } from './home-rotation';
import { HomeArchive, HomeCard, RankedArchive, homePeople, homePlaces, homeThings } from './home-data';
import { comparisons, Pair } from './home-charts';

@Component({
  selector: 'app-home',
  templateUrl: 'home.page.html',
  styleUrls: ['home.page.scss'],
})
export class HomePage implements OnInit, OnDestroy {
  cards: HomeCard[] = [];
  ranked: RankedArchive[] = [];
  pairs: Pair[] = [];
  loaded = false;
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

  async fetchData() {
    const archives = await Promise.all([homeThings(), homePeople(), homePlaces()].map(
      request => request.catch(() => undefined)
    ));
    if (this.destroyed) return;
    const available = archives.filter((a): a is HomeArchive => !!a?.cards.length);
    this.ranked = available.filter((a): a is RankedArchive => a.kind !== 'things');
    this.pairs = comparisons(available);

    // Only daily profiles have a publication time. Use the whole archive for
    // rankings and the banner, without presenting the original roster as new.
    this.cards = available.reduce<HomeCard[]>((cards, a) =>
      cards.concat(a.cards.filter(c => c.modifiedMs > 0)), []
    ).sort((a, b) => b.modifiedMs - a.modifiedMs);
    const subjects = (archive?: HomeArchive) =>
      archive?.cards.map(card => ({ id: card.id, name: card.title })) ?? [];
    this.rotation = buildRotation(this.cards.filter(c => c.kind === 'things').slice(0, 12),
      subjects(archives[1]), subjects(archives[2]), 12);
    this.loaded = true;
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
