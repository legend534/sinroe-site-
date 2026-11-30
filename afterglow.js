'use strict';

{
  const root = document.documentElement;
  const hero = document.querySelector('.hero');
  const heroArt = hero?.querySelector('.hero-art');
  const mood = document.querySelector('#ritual');
  const moodArt = mood?.querySelector('.mood-visual');
  const opening = document.querySelector('#opening');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const fullTurn = Math.PI * 2;
  const surfaces = [];
  let arrivalTime = -Infinity;
  let entryFrame = 0;
  let entryTimer = 0;
  let paintFrame = 0;
  let lastPaint = 0;
  let startedDuringCurtain = false;

  const crests = [
    { offset: -1.1, width: .85, alpha: .60 },
    { offset: -.6, width: 1.3, alpha: .72 },
    { offset: 0, width: 1.9, alpha: .88 },
    { offset: .55, width: 1.05, alpha: .63 },
    { offset: 1.3, width: .78, alpha: .47 }
  ];
  const motes = Array.from({ length: 20 }, (_, index) => ({
    seed: (index * .618) % 1,
    strand: crests[index % crests.length].offset,
    size: .65 + (index % 5) * .34
  }));

  function makeSurface(host, role) {
    if (!host) return null;
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) return null;
    canvas.className = 'afterglow-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    host.append(canvas);
    const surface = { canvas, context, host, role, visible: false, width: 0, height: 0 };
    surfaces.push(surface);
    return surface;
  }

  function sizeSurface(surface) {
    const { canvas, context, role } = surface;
    const { width, height } = canvas.getBoundingClientRect();
    const scale = Math.min(devicePixelRatio || 1, 1.6);
    if (!width || !height) return;
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    context.setTransform(scale, 0, 0, scale, 0, 0);
    surface.width = width;
    surface.height = height;

    const gradient = context.createLinearGradient(width * (role === 'hero' && width > 800 ? .43 : .02), height * .85, width * .97, height * .20);
    gradient.addColorStop(0, '#f8d89a00');
    gradient.addColorStop(.28, '#ac703b80');
    gradient.addColorStop(.49, '#faebc9');
    gradient.addColorStop(.66, '#fffaf0');
    gradient.addColorStop(.83, '#bb7b3fbe');
    gradient.addColorStop(1, '#e5b86b00');
    surface.gradient = gradient;
  }

  function ribbonPoint(surface, fraction, strand, time) {
    const { width, height, role } = surface;
    const compact = width < 800;
    const center = role === 'studio' ? .50 : compact ? .71 : .76;
    const radius = role === 'studio' ? width * .39 : width * (compact ? .30 : .194);
    const phase = fraction * fullTurn * 1.27 - .9 + time * .30;
    const taper = 1 - fraction * .22;
    const drift = Math.sin(fraction * 8 - time * .9) * Math.min(width, height) * .019;
    return {
      x: width * center + Math.cos(phase) * radius * taper + drift + strand * width * .005,
      y: height * (.80 - fraction * .57) + Math.sin(phase) * height * .13 * taper + strand * height * .011
    };
  }

  function paint(surface, time, reveal) {
    const { context, width, height, gradient, role } = surface;
    if (!gradient) return;
    context.clearRect(0, 0, width, height);
    const steps = role === 'hero' ? 64 : 39;
    const size = width < 800 ? .74 : 1;
    context.strokeStyle = gradient;
    for (const crest of crests) {
      context.beginPath();
      const start = ribbonPoint(surface, 0, crest.offset, time);
      context.moveTo(start.x, start.y);
      for (let step = 1; step <= steps; step++) {
        const point = ribbonPoint(surface, step / steps * reveal, crest.offset, time);
        context.lineTo(point.x, point.y);
      }
      context.globalAlpha = crest.alpha * (role === 'hero' ? .90 : .74);
      context.lineWidth = crest.width * size;
      context.stroke();
    }

    context.fillStyle = '#fff4cf';
    context.shadowColor = '#dc9b4b';
    context.shadowBlur = width < 800 ? 5 : 9;
    const activeMotes = role === 'hero' ? motes : motes.slice(0, 12);
    for (const [index, mote] of activeMotes.entries()) {
      const phase = (mote.seed + time * (.084 + index % 3 * .017)) % 1;
      if (phase > reveal) continue;
      const point = ribbonPoint(surface, phase, mote.strand, time);
      const level = Math.sin(Math.PI * phase) * (.65 + .35 * Math.sin(time * 3 + index));
      context.globalAlpha = Math.max(0, level);
      const radius = mote.size * size;
      context.beginPath();
      if (index % 5 === 0) {
        context.moveTo(point.x, point.y - radius * 3.5);
        context.quadraticCurveTo(point.x + radius * .38, point.y - radius * .28, point.x + radius * 2.9, point.y);
        context.quadraticCurveTo(point.x + radius * .38, point.y + radius * .28, point.x, point.y + radius * 3.5);
        context.quadraticCurveTo(point.x - radius * .38, point.y + radius * .28, point.x - radius * 2.9, point.y);
        context.quadraticCurveTo(point.x - radius * .38, point.y - radius * .28, point.x, point.y - radius * 3.5);
      } else {
        context.arc(point.x, point.y, radius, 0, fullTurn);
      }
      context.fill();
    }
    context.shadowBlur = 0;
    context.globalAlpha = 1;
  }

  function active(surface) {
    return surface.visible && (surface.role === 'hero' || mood?.classList.contains('scene-lit'));
  }

  function queuePaint() {
    if (paintFrame || reduce.matches || document.hidden || opening?.open || !root.classList.contains('entry-ready') || !surfaces.some(active)) return;
    paintFrame = requestAnimationFrame(tick);
  }

  function tick(now) {
    paintFrame = 0;
    if (reduce.matches || document.hidden || opening?.open) return;
    if (now - lastPaint >= 30) {
      lastPaint = now;
      const reveal = Math.min(1, Math.max(.04, (now - arrivalTime - 230) / 1380));
      for (const surface of surfaces) {
        if (active(surface)) paint(surface, now / 1000, surface.role === 'hero' ? reveal : 1);
      }
    }
    queuePaint();
  }

  function arrive() {
    if (!hero || !root.classList.contains('entry-ready') || entryFrame) return;
    if (opening?.open && !opening.classList.contains('leaving')) return;
    if (reduce.matches) return;
    if (hero.classList.contains('afterglow-enter')) {
      queuePaint();
      return;
    }
    startedDuringCurtain = Boolean(opening?.open);
    entryFrame = requestAnimationFrame(now => {
      entryFrame = 0;
      arrivalTime = now;
      clearTimeout(entryTimer);
      hero.classList.remove('afterglow-enter');
      void hero.offsetWidth;
      hero.classList.add('afterglow-enter');
      entryTimer = setTimeout(() => hero.classList.remove('afterglow-enter'), 1740);
      queuePaint();
    });
  }

  function finishCurtain() {
    if (startedDuringCurtain) {
      startedDuringCurtain = false;
      queuePaint();
    } else arrive();
  }

  if (hero && heroArt) {
    root.classList.add('afterglow-ready');
    const curtain = document.createElement('div');
    curtain.className = 'afterglow-veil';
    curtain.setAttribute('aria-hidden', 'true');
    heroArt.append(curtain);
    if (makeSurface(heroArt, 'hero')) hero.classList.add('afterglow-mounted');
    if (makeSurface(moodArt, 'studio')) mood.classList.add('afterglow-studio');

    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver(entries => {
        for (const entry of entries) {
          const surface = surfaces.find(item => item.host === entry.target);
          if (surface) surface.visible = entry.isIntersecting;
        }
        queuePaint();
      }, { threshold: .025 });
      surfaces.forEach(surface => observer.observe(surface.host));
    } else {
      surfaces.forEach(surface => { surface.visible = true; });
    }

    const resize = () => {
      surfaces.forEach(sizeSurface);
      queuePaint();
    };
    window.addEventListener('resize', resize, { passive: true });
    document.addEventListener('visibilitychange', queuePaint);
    reduce.addEventListener('change', () => {
      if (reduce.matches) {
        cancelAnimationFrame(paintFrame);
        cancelAnimationFrame(entryFrame);
        paintFrame = 0;
        entryFrame = 0;
        hero.classList.remove('afterglow-enter');
      } else resize();
    });
    if (mood) new MutationObserver(queuePaint).observe(mood, { attributes: true, attributeFilter: ['class'] });
    const entryObserver = new MutationObserver(() => {
      if (!root.classList.contains('entry-ready')) return;
      entryObserver.disconnect();
      arrive();
    });
    if (!root.classList.contains('entry-ready')) entryObserver.observe(root, { attributes: true, attributeFilter: ['class'] });
    opening?.addEventListener('close', finishCurtain);
    document.addEventListener('sinroe:opening-curtain', arrive);
    document.addEventListener('sinroe:opening-complete', arrive);
    resize();
    arrive();
  }
}
