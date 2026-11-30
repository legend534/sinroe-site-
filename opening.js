'use strict';

{
  const opening = document.querySelector('#opening');
  const root = document.documentElement;
  if (opening && typeof opening.showModal === 'function') setUpOpening(opening, root);
  else root.classList.add('entry-ready');
}

function setUpOpening(opening, root) {
  const skip = opening.querySelector('#skip-opening');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let frame = 0;
  let playback = 0;
  let curtain = 0;
  let replayTrigger = null;
  let active = false;

  function clearSchedule() {
    cancelAnimationFrame(frame);
    frame = 0;
    clearTimeout(playback);
    clearTimeout(curtain);
  }

  function revealPage() {
    if (!opening.open || opening.classList.contains('leaving')) return;
    clearSchedule();
    opening.classList.add('leaving');
    root.classList.add('entry-ready');
    document.dispatchEvent(new CustomEvent('sinroe:opening-curtain'));
    if (reducedMotion.matches) opening.close();
    else curtain = setTimeout(() => opening.close(), 780);
  }

  function playOpening(trigger = null) {
    if (opening.open || active) return;
    active = true;
    replayTrigger = trigger;
    root.classList.remove('entry-ready');
    opening.showModal();
    skip.focus({ preventScroll: true });

    if (reducedMotion.matches) {
      opening.classList.add('still');
      playback = setTimeout(revealPage, 1060);
      return;
    }

    frame = requestAnimationFrame(() => {
      opening.classList.add('started');
      playback = setTimeout(revealPage, 5150);
    });
  }

  opening.addEventListener('close', () => {
    clearSchedule();
    active = false;
    opening.classList.remove('started', 'still', 'leaving');
    root.classList.add('entry-ready');
    document.dispatchEvent(new CustomEvent('sinroe:opening-complete'));
    replayTrigger?.focus({ preventScroll: true });
    replayTrigger = null;
  });
  opening.addEventListener('cancel', event => {
    event.preventDefault();
    revealPage();
  });
  skip.addEventListener('click', revealPage);
  reducedMotion.addEventListener('change', event => {
    if (event.matches && opening.open) {
      if (opening.classList.contains('leaving')) opening.close();
      else revealPage();
    }
  });
  document.querySelectorAll('[data-play-opening]').forEach(button => {
    button.addEventListener('click', () => playOpening(button));
  });

  if (reducedMotion.matches) root.classList.add('entry-ready');
  else playOpening();
}
