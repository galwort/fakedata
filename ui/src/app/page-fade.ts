import { createAnimation, TransitionOptions } from '@ionic/angular';

export function pageFade(_: HTMLElement, { enteringEl, leavingEl, direction }: TransitionOptions) {
  const fade = createAnimation()
    .duration(window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 180)
    .easing('cubic-bezier(.25,.8,.25,1)')
    .fill('both')
    .beforeAddWrite(() => enteringEl.classList.remove('ion-page-invisible'));

  // Fade only the upper page. Ionic reverses the stacking order on Back.
  if (direction === 'back' && leavingEl) {
    return fade.addElement(leavingEl).fromTo('opacity', 1, 0).onFinish(step => {
      // Avoid a flash between animation cleanup and the router hiding the page.
      // A cancelled swipe still needs the outgoing page.
      if (step === 1) leavingEl.classList.add('ion-page-hidden');
    });
  }
  return fade.addElement(enteringEl).fromTo('opacity', 0, 1);
}
