(function () {
  'use strict';

  const story = document.querySelector('[data-hero-story]');
  const hero = story && story.querySelector('.eloura-exhibition');
  const video = hero && hero.querySelector('[data-showroom-video]');
  if (!video) return;

  const chapters = Array.from(hero.querySelectorAll('[data-scene-time]'));
  const title = hero.querySelector('[data-scene-title]');
  const description = hero.querySelector('[data-scene-description]');
  const progressBar = hero.querySelector('[data-story-progress]');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const compact = window.matchMedia('(max-width: 700px)');
  let activeChapter = 0;
  let targetTime = 0;
  let frame = 0;
  let start = 0;
  let distance = 1;
  let requestedChapter = null;

  video.muted = true;
  video.pause();

  function headerOffset() {
    const header = document.querySelector('.bloom-header-wrap');
    if (!header || getComputedStyle(header).position !== 'sticky') return 0;
    return Math.max(0, header.offsetHeight + (parseFloat(getComputedStyle(header).top) || 0));
  }

  function selectChapter(index) {
    if (index === activeChapter) return;
    activeChapter = index;
    title.textContent = chapters[index].dataset.sceneTitleText;
    description.textContent = chapters[index].dataset.sceneDescriptionText;
    chapters.forEach(function (button, i) {
      if (i === index) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    });
  }

  function seek() {
    if (!Number.isFinite(video.duration) || video.readyState < 1 || video.seeking) return;
    const time = Math.min(Math.max(0, targetTime), Math.max(0, video.duration - .04));
    if (Math.abs(video.currentTime - time) > .025) video.currentTime = time;
  }

  function paint() {
    frame = 0;
    let progress;
    if (reducedMotion.matches) {
      progress = Number(chapters[activeChapter].dataset.sceneTime) / (video.duration || 10);
    } else {
      progress = Math.max(0, Math.min(1, (window.scrollY - start) / distance));
    }
    targetTime = progress * (Number.isFinite(video.duration) ? video.duration : 10);
    let index = 0;
    chapters.forEach(function (button, i) {
      if (targetTime >= Number(button.dataset.sceneTime)) index = i;
    });
    selectChapter(index);
    progressBar.style.transform = 'scaleX(' + progress + ')';
    seek();
  }

  function requestPaint() {
    if (!frame) frame = requestAnimationFrame(paint);
  }

  function configure() {
    story.style.setProperty('--story-width', document.documentElement.clientWidth + 'px');
    story.style.setProperty('--story-top', headerOffset() + 'px');
    story.classList.toggle('is-scroll-ready', !reducedMotion.matches && !compact.matches);
    start = story.getBoundingClientRect().top + window.scrollY - headerOffset();
    distance = Math.max(1, compact.matches ? hero.offsetHeight : story.offsetHeight - hero.offsetHeight);
    requestPaint();
  }

  chapters.forEach(function (button, index) {
    button.addEventListener('click', function () {
      const time = Number(button.dataset.sceneTime);
      if (reducedMotion.matches) {
        selectChapter(index);
        requestPaint();
      } else {
        const fraction = time / (Number.isFinite(video.duration) ? video.duration : 10);
        window.scrollTo({ top: start + distance * fraction + 2, behavior: 'smooth' });
      }
    });
  });

  video.addEventListener('loadedmetadata', configure);
  video.addEventListener('seeked', seek);
  window.addEventListener('scroll', function () {
    if (!reducedMotion.matches) requestPaint();
  }, { passive: true });
  window.addEventListener('resize', configure);
  window.addEventListener('load', configure);
  reducedMotion.addEventListener('change', configure);
  compact.addEventListener('change', configure);
  configure();
})();