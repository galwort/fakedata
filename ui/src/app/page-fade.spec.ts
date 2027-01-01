import { pageFade } from './page-fade';

describe('Page transitions', () => {
  const baseEl = document.createElement('div');
  let enteringEl: HTMLElement;
  let leavingEl: HTMLElement;
  let reduced: boolean;

  beforeEach(() => {
    reduced = false;
    spyOn(window, 'matchMedia').and.callFake(query => ({
      matches: reduced && query === '(prefers-reduced-motion: reduce)',
    } as MediaQueryList));
    enteringEl = document.createElement('div');
    enteringEl.classList.add('ion-page-invisible');
    leavingEl = document.createElement('div');
    baseEl.append(leavingEl, enteringEl);
    document.body.append(baseEl);
  });

  afterEach(() => {
    baseEl.replaceChildren();
    baseEl.remove();
  });

  for (const direction of ['forward', 'back'] as const) {
    it('fades only the front page when going ' + direction, async () => {
      const fade = pageFade(baseEl, { baseEl, enteringEl, leavingEl, direction });
      const back = direction === 'back';
      expect(fade.elements).toEqual([back ? leavingEl : enteringEl]);
      expect(fade.getDuration()).toBe(180);
      expect(fade.getEasing()).toBe('cubic-bezier(.25,.8,.25,1)');
      expect(fade.getKeyframes()).toEqual([
        { offset: 0, opacity: back ? 1 : 0 },
        { offset: 1, opacity: back ? 0 : 1 },
      ]);
      await fade.play({ sync: true });
      fade.destroy();
      expect(enteringEl.classList.contains('ion-page-invisible')).toBeFalse();
      expect(leavingEl.classList.contains('ion-page-hidden')).toBe(back);
    });
  }

  it('keeps the current page visible after a cancelled back swipe', async () => {
    const fade = pageFade(baseEl, { baseEl, enteringEl, leavingEl, direction: 'back' });
    const done = new Promise<void>(resolve => fade.onFinish(() => resolve()));
    fade.progressStart(true).progressStep(.4).progressEnd(0, .4, 0);
    await done;
    fade.destroy();
    expect(leavingEl.classList.contains('ion-page-hidden')).toBeFalse();
  });

  it('honors changes to the reduced motion preference between navigations', () => {
    for (reduced of [false, true, false]) {
      const fade = pageFade(baseEl, { baseEl, enteringEl, leavingEl, direction: 'forward' });
      expect(fade.getDuration()).toBe(reduced ? 0 : 180);
      fade.destroy();
    }
  });
});
