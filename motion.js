'use strict';

{
  const root = document.documentElement;
  const catalog = document.querySelector('#catalog');
  const hero = document.querySelector('.hero');
  const heroArt = hero?.querySelector('.hero-art');
  const ritual = document.querySelector('#ritual');
  const sceneButton = ritual?.querySelector('[data-scene-light]');
  const moodVideo = ritual?.querySelector('.sinroe-mood-video');
  const scrollSections = [...document.querySelectorAll('[data-scroll-track]')];
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

  if (moodVideo) {
    let mediaBlob;
    let fallbackRequest;
    const showPoster = () => {
      fallbackRequest?.abort();
      fallbackRequest = undefined;
      if (!moodVideo.hasAttribute('src')) return;
      moodVideo.removeAttribute('src');
      moodVideo.load();
      if (mediaBlob) URL.revokeObjectURL(mediaBlob);
      mediaBlob = undefined;
    };
    const syncMoodVideo = () => {
      if (reducedMotion.matches) showPoster();
      else moodVideo.src = moodVideo.dataset.src;
    };
    moodVideo.addEventListener('error', async () => {
      if (reducedMotion.matches || mediaBlob || !moodVideo.hasAttribute('src')) {
        showPoster();
        return;
      }
      // Some browsers need byte ranges for video URLs. Use the same file as a blob if direct playback fails.
      fallbackRequest?.abort();
      const request = new AbortController();
      fallbackRequest = request;
      try {
        const response = await fetch(moodVideo.dataset.src, { signal: request.signal });
        if (!response.ok) throw new Error('Mood video unavailable');
        const clip = await response.blob();
        if (fallbackRequest !== request || reducedMotion.matches) return;
        mediaBlob = URL.createObjectURL(clip);
        moodVideo.src = mediaBlob;
      } catch {
        if (fallbackRequest === request) showPoster();
      } finally {
        if (fallbackRequest === request) fallbackRequest = undefined;
      }
    });
    reducedMotion.addEventListener('change', syncMoodVideo);
    syncMoodVideo();
  }

  function writeProperties(element, properties) {
    for (const [name, value] of Object.entries(properties)) element.style.setProperty(name, value);
  }

  function coordinates(element, event) {
    const rect = element.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const x = clamp(event.clientX - rect.left, 0, rect.width);
    const y = clamp(event.clientY - rect.top, 0, rect.height);
    return { x, y, unitX: x / rect.width, unitY: y / rect.height };
  }

  function animateMotion() {
    const lifecycle = new AbortController();
    const listener = { signal: lifecycle.signal };
    let scrollFrame = 0;
    let pointerFrame = 0;
    let pointer;
    let activeSpot;
    let activeMagnet;
    let lastSpark;
    const sparks = new Map();

    function scheduleScroll() {
      if (scrollFrame) return;
      scrollFrame = requestAnimationFrame(() => {
        scrollFrame = 0;
        const viewportHeight = window.innerHeight;
        const scrollEnd = root.scrollHeight - viewportHeight;
        const heroBounds = hero?.getBoundingClientRect();
        const sections = scrollSections.map(section => [section, section.getBoundingClientRect()]);
        root.style.setProperty('--scroll-progress', scrollEnd > 0 ? clamp(window.scrollY / scrollEnd, 0, 1).toFixed(4) : '0');
        if (heroArt && heroBounds.height) {
          const progress = clamp(-heroBounds.top / heroBounds.height, 0, 1);
          writeProperties(heroArt, {
            '--hero-scroll': progress.toFixed(4),
            '--hero-scroll-y': (progress * 45).toFixed(2) + 'px'
          });
        }
        for (const [section, bounds] of sections) {
          const progress = clamp((viewportHeight - bounds.top) / (viewportHeight + bounds.height), 0, 1);
          section.style.setProperty('--section-progress', progress.toFixed(4));
        }
      });
    }

    const reveal = element => {
      element.classList.add('revealed');
      reveals?.unobserve(element);
    };
    const reveals = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) reveal(entry.target);
    }, { rootMargin: '0px 0px -12px', threshold: .08 }) : null;
    if (reveals) {
      document.querySelectorAll('[data-reveal]:not(.revealed)').forEach(element => reveals.observe(element));
      document.addEventListener('focusin', event => {
        const focused = event.target.closest?.('[data-reveal]:not(.revealed)');
        if (focused) reveal(focused);
      }, listener);
      root.classList.add('motion-on');
    }
    const cards = catalog && new MutationObserver(records => {
      for (const record of records) {
        for (const removed of record.removedNodes) {
          if (removed instanceof Element) reveals?.unobserve(removed);
        }
        for (const added of record.addedNodes) {
          if (added instanceof Element && added.matches('[data-reveal]')) reveals?.observe(added);
        }
      }
      scheduleScroll();
    });
    cards?.observe(catalog, { childList: true });
    const sizeChanges = 'ResizeObserver' in window ? new ResizeObserver(scheduleScroll) : null;
    sizeChanges?.observe(document.body);
    window.addEventListener('scroll', scheduleScroll, { ...listener, passive: true });
    window.addEventListener('resize', scheduleScroll, { ...listener, passive: true });
    scheduleScroll();

    function addSpark(field, point, angle, distance, burst = false) {
      if (sparks.size >= 18) return;
      const spark = document.createElement('span');
      const life = 610 + Math.round(Math.random() * 430);
      spark.className = burst ? 'motion-spark is-burst' : 'motion-spark';
      spark.setAttribute('aria-hidden', 'true');
      writeProperties(spark, {
        '--spark-x': point.x + 'px',
        '--spark-y': point.y + 'px',
        '--spark-angle': (angle * 180 / Math.PI).toFixed(0) + 'deg',
        '--spark-size': (2 + Math.random() * 5).toFixed(1) + 'px',
        '--spark-life': life + 'ms',
        '--spark-drift-x': (Math.cos(angle) * distance).toFixed(1) + 'px',
        '--spark-drift-y': (Math.sin(angle) * distance).toFixed(1) + 'px'
      });
      field.append(spark);
      sparks.set(spark, setTimeout(() => {
        sparks.delete(spark);
        spark.remove();
      }, life + 100));
    }

    function trailSpark(field, point) {
      const now = performance.now();
      const closeToLast = lastSpark?.field === field &&
        Math.hypot(point.x - lastSpark.x, point.y - lastSpark.y) < 19;
      if (closeToLast || now - (lastSpark?.time ?? 0) < 54) return;
      lastSpark = { field, x: point.x, y: point.y, time: now };
      addSpark(field, point, -Math.PI * (.28 + Math.random() * .44), 22 + Math.random() * 19);
    }

    function resetHero() {
      if (!heroArt?.classList.contains('is-tracking')) return;
      heroArt.classList.remove('is-tracking');
      writeProperties(heroArt, {
        '--hero-x': '0px',
        '--hero-y': '0px',
        '--hero-rotate-x': '0deg',
        '--hero-rotate-y': '0deg',
        '--hero-pointer-x': '50%',
        '--hero-pointer-y': '50%'
      });
    }

    function resetSpot() {
      if (!activeSpot) return;
      activeSpot.classList.remove('is-tracking');
      writeProperties(activeSpot, { '--tilt-x': '0deg', '--tilt-y': '0deg' });
      activeSpot = null;
    }

    function resetMagnet() {
      if (!activeMagnet) return;
      activeMagnet.classList.remove('is-magnetic');
      writeProperties(activeMagnet, { '--magnet-x': '0px', '--magnet-y': '0px' });
      activeMagnet = null;
    }

    function resetTracking() {
      cancelAnimationFrame(pointerFrame);
      pointerFrame = 0;
      pointer = null;
      lastSpark = null;
      resetHero();
      resetSpot();
      resetMagnet();
    }

    function renderPointer() {
      pointerFrame = 0;
      if (!pointer || !finePointer.matches) return;
      const target = pointer.target;
      const spot = target.closest?.('.product-photo, .edit-card');
      const magnet = target.closest?.('[data-magnetic]');
      const field = target.closest?.('[data-spark-field]');
      const heroPoint = heroArt && hero.contains(target) ? coordinates(hero, pointer) : null;
      const spotPoint = spot ? coordinates(spot, pointer) : null;
      const magnetPoint = magnet ? coordinates(magnet, pointer) : null;
      const sparkPoint = field ? coordinates(field, pointer) : null;

      if (heroPoint) {
        const { unitX, unitY } = heroPoint;
        writeProperties(heroArt, {
          '--hero-x': ((unitX - .5) * 40).toFixed(2) + 'px',
          '--hero-y': ((unitY - .5) * 32).toFixed(2) + 'px',
          '--hero-rotate-x': ((.5 - unitY) * 9).toFixed(2) + 'deg',
          '--hero-rotate-y': ((unitX - .5) * 12).toFixed(2) + 'deg',
          '--hero-pointer-x': (unitX * 100).toFixed(2) + '%',
          '--hero-pointer-y': (unitY * 100).toFixed(2) + '%'
        });
        heroArt.classList.add('is-tracking');
      } else resetHero();

      if (spot !== activeSpot) resetSpot();
      if (spotPoint) {
        const { unitX, unitY } = spotPoint;
        writeProperties(spot, {
          '--spot-x': (unitX * 100).toFixed(2) + '%',
          '--spot-y': (unitY * 100).toFixed(2) + '%',
          '--tilt-x': ((.5 - unitY) * 10).toFixed(2) + 'deg',
          '--tilt-y': ((unitX - .5) * 10).toFixed(2) + 'deg'
        });
        spot.classList.add('is-tracking');
        activeSpot = spot;
      }

      if (magnet !== activeMagnet) resetMagnet();
      if (magnetPoint) {
        writeProperties(magnet, {
          '--magnet-x': ((magnetPoint.unitX - .5) * 13).toFixed(2) + 'px',
          '--magnet-y': ((magnetPoint.unitY - .5) * 10).toFixed(2) + 'px'
        });
        magnet.classList.add('is-magnetic');
        activeMagnet = magnet;
      }

      if (sparkPoint) trailSpark(field, sparkPoint);
    }

    document.addEventListener('pointermove', event => {
      if (!finePointer.matches || event.pointerType === 'touch') return;
      pointer = event;
      if (!pointerFrame) pointerFrame = requestAnimationFrame(renderPointer);
    }, { ...listener, passive: true });
    root.addEventListener('pointerleave', resetTracking, listener);
    window.addEventListener('blur', resetTracking, listener);
    finePointer.addEventListener('change', resetTracking, listener);
    sceneButton?.addEventListener('click', () => {
      if (!ritual.classList.contains('scene-lit')) return;
      const field = sceneButton.closest('[data-spark-field]') || ritual;
      const bounds = sceneButton.getBoundingClientRect();
      const point = coordinates(field, {
        clientX: bounds.left + bounds.width / 2,
        clientY: bounds.top + bounds.height / 2
      });
      if (!point) return;
      for (let index = 0; index < 8; index++) {
        addSpark(field, point, index * Math.PI / 4, 34 + Math.random() * 36, true);
      }
    }, listener);

    return () => {
      lifecycle.abort();
      reveals?.disconnect();
      cards?.disconnect();
      sizeChanges?.disconnect();
      cancelAnimationFrame(scrollFrame);
      resetTracking();
      root.classList.remove('motion-on');
      root.style.removeProperty('--scroll-progress');
      for (const [spark, timeout] of sparks) {
        clearTimeout(timeout);
        spark.remove();
      }
    };
  }

  sceneButton?.addEventListener('click', () => {
    const lit = ritual.classList.toggle('scene-lit');
    sceneButton.setAttribute('aria-pressed', String(lit));
    const label = sceneButton.querySelector('[data-scene-label]') || sceneButton;
    label.textContent = lit ? 'Dim the scene' : 'Light the scene';
  });

  let stopMotion;
  function syncPreference() {
    if (reducedMotion.matches) {
      stopMotion?.();
      stopMotion = undefined;
    } else if (!stopMotion) {
      stopMotion = animateMotion();
    }
  }
  reducedMotion.addEventListener('change', syncPreference);
  syncPreference();
}
