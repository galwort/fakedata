import { Component, ElementRef, HostListener, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getFirestore,
  collection,
  getDocs,
  query,
  where,
  orderBy,
  limit,
} from 'firebase/firestore';
import { environment } from 'src/environments/environment';
import { Router } from '@angular/router';
import { colorFor, topicHeading, withdrawnTopics } from 'src/app/shared/palette';
import { seriesFor, sparkline } from 'src/app/shared/trends';
import { topicIcon } from 'src/app/shared/icons';
import { loadAdditions } from '../../shared/additions';
import { loadRegistry, parsePersonAddition } from '../people/people-data';
import { extendPlaces, loadPlaces } from '../places/places-data';
import { buildRotation, Headline } from './home-rotation';

const app = getApps().length ? getApp() : initializeApp(environment.firebase);
const db = getFirestore(app);

// How many recently-updated topics make the front page. Keep at or below 30,
// the limit for a Firestore 'in' query.
const LATEST_COUNT = 12;

interface TopicCard {
  id: string;
  title: string;
  inlineName?: string;
  icon?: string;
  color: string;
  meta: string;
  points: string;
  endX: number;
  endY: number;
  modifiedMs: number;
}

@Component({
  selector: 'app-home',
  templateUrl: 'home.page.html',
  styleUrls: ['home.page.scss'],
})
export class HomePage implements OnInit, OnDestroy {
  cards: TopicCard[] = [];
  loaded = false;
  private entries: Headline[] = [];
  measureText = '';
  rotationIndex = 0;
  private timer?: ReturnType<typeof setInterval>;
  private entered = false;
  private destroyed = false;
  private stopFitting?: () => void;

  constructor(private router: Router) {}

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
    // Keep the remaining sections usable if an archive is unavailable.
    const [cards, people, places] = await Promise.all([
      this.latestCards().catch(() => []),
      this.peopleForBanner().catch(() => []),
      this.placesForBanner().catch(() => []),
    ]);
    if (this.destroyed) return;
    this.cards = cards;
    this.rotation = buildRotation(cards, people, places, LATEST_COUNT);
    this.loaded = true;
  }

  private async peopleForBanner() {
    // Only the registry is needed here. Leave the full skill scores for the profiles.
    const [registry, additions] = await Promise.all([loadRegistry(), loadAdditions('people')]);
    if (!additions.length) return registry.people;
    const people = new Map(registry.people.map(person => [person.id, person]));
    for (const doc of additions) {
      const person = parsePersonAddition(doc);
      if (person && !people.has(person.id)) people.set(person.id, person);
    }
    return Array.from(people.values());
  }

  private async placesForBanner() {
    const [archive, additions] = await Promise.all([loadPlaces(), loadAdditions('places')]);
    return extendPlaces(archive, additions).places;
  }

  private async latestCards(): Promise<TopicCard[]> {
    const topicsSnap = await getDocs(
      query(
        collection(db, 'topics'),
        orderBy('modified_time', 'desc'),
        limit(LATEST_COUNT + withdrawnTopics.size)
      )
    );
    const latest = topicsSnap.docs.filter(d => !withdrawnTopics.has(d.id)).slice(0, LATEST_COUNT);
    const ids = latest.map((d) => d.id);

    const recordsByTopic: Record<string, any[]> = {};
    if (ids.length) {
      const relevanceSnap = await getDocs(
        query(collection(db, 'relevance'), where('topic', 'in', ids))
      );
      for (const d of relevanceSnap.docs) {
        const data = d.data() as any;
        if (!data['topic']) continue;
        (recordsByTopic[data['topic']] ||= []).push(data);
      }
    }

    return latest.map((doc) => {
      const data = doc.data() as any;
      const modified = data['modified_time']?.toDate?.();
      const updated = modified
        ? `${
            modified.getMonth() + 1
          }/${modified.getDate()}/${modified.getFullYear()}`
        : '';
      const runs = data['runs'] ?? 0;
      const spark = sparkline(seriesFor(recordsByTopic[doc.id] ?? []));
      return {
        id: doc.id,
        title: topicHeading(doc.id, data['displayName']),
        inlineName: data['inlineName'] ?? data['displayName'],
        icon: topicIcon(doc.id, data['icon_svg']),
        color: colorFor(doc.id),
        meta: [updated && `Updated ${updated}`, `${runs} run${runs === 1 ? '' : 's'}`]
          .filter(Boolean)
          .join(' · '),
        modifiedMs: modified ? modified.getTime() : 0,
        ...spark,
      };
    });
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

  open(topicId: string) {
    this.router.navigate(['/on/', topicId]);
  }
}
