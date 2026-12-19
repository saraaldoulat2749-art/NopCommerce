(function () {
  'use strict';

  const carousel = document.querySelector('[data-hero-carousel]');
  if (carousel) {
    const slides = Array.from(carousel.querySelectorAll('[data-hero-slide]'));
    const count = carousel.querySelector('[data-hero-count]');
    const previews = Array.from(carousel.querySelectorAll('[data-hero-preview]'));
    let activeIndex = 0;

    function showSlide(index) {
      activeIndex = (index + slides.length) % slides.length;
      slides.forEach(function (slide, slideIndex) {
        const isActive = slideIndex === activeIndex;
        slide.hidden = !isActive;
        slide.classList.toggle('is-active', isActive);
        slide.setAttribute('aria-hidden', String(!isActive));
      });
      previews.forEach(function (preview, previewIndex) {
        const targetIndex = (activeIndex + previewIndex + 1) % slides.length;
        const targetSlide = slides[targetIndex];
        const image = targetSlide?.querySelector('.eloura-boutique-hero__image img');
        const title = targetSlide?.querySelector('h1')?.textContent?.trim() || '';
        const previewImage = preview.querySelector('img');
        const previewTitle = preview.querySelector('span');

        preview.hidden = !targetSlide || previewIndex >= slides.length - 1;
        if (!preview.hidden && image && previewImage) {
          preview.dataset.heroIndex = String(targetIndex);
          previewImage.src = image.currentSrc || image.src;
          previewImage.alt = title;
          if (previewTitle) previewTitle.textContent = title;
          preview.setAttribute('aria-label', title);
          preview.classList.toggle('is-next', previewIndex === 0);
        }
      });
      if (count) {
        count.textContent = String(activeIndex + 1).padStart(2, '0') + ' / ' + String(slides.length).padStart(2, '0');
      }
    }

    if (slides.length > 1) {
      let wheelDelta = 0;
      let wheelDirection = 0;
      let wheelHandled = false;
      let wheelTimer;
      function resetWheel() {
        wheelDelta = 0;
        wheelDirection = 0;
        wheelHandled = false;
      }
      carousel.addEventListener('wheel', function (event) {
        if (event.ctrlKey || !event.cancelable) return;
        const delta = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
        if (!delta) return;
        const direction = Math.sign(delta);
        if (wheelDirection && direction !== wheelDirection) resetWheel();
        const nextIndex = activeIndex + direction;
        if (!wheelHandled && (nextIndex < 0 || nextIndex >= slides.length)) {
          window.clearTimeout(wheelTimer);
          resetWheel();
          return;
        }
        event.preventDefault();
        wheelDirection = direction;
        window.clearTimeout(wheelTimer);
        wheelTimer = window.setTimeout(resetWheel, 180);
        if (wheelHandled) return;
        const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerHeight : 1;
        wheelDelta += Math.abs(delta) * unit;
        if (wheelDelta >= 45) {
          showSlide(nextIndex);
          wheelHandled = true;
        }
      }, { passive: false });

      let touchStart;
      carousel.addEventListener('touchstart', function (event) {
        if (event.touches.length === 1) {
          touchStart = { x: event.touches[0].clientX, y: event.touches[0].clientY };
        } else touchStart = null;
      }, { passive: true });
      carousel.addEventListener('touchend', function (event) {
        if (!touchStart || !event.changedTouches.length) return;
        const dx = event.changedTouches[0].clientX - touchStart.x;
        const dy = event.changedTouches[0].clientY - touchStart.y;
        touchStart = null;
        if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5) {
          showSlide(activeIndex + (dx < 0 ? 1 : -1));
        }
      }, { passive: true });
      carousel.addEventListener('touchcancel', function () { touchStart = null; }, { passive: true });
      previews.forEach(function (preview) {
        preview.addEventListener('click', function () {
          showSlide(Number(preview.dataset.heroIndex));
        });
      });
      carousel.addEventListener('keydown', function (event) {
        if (event.key === 'ArrowLeft') {
          event.preventDefault();
          showSlide(activeIndex - 1);
        } else if (event.key === 'ArrowRight') {
          event.preventDefault();
          showSlide(activeIndex + 1);
        }
      });
      showSlide(0);
    }
  }

  const dialog = document.querySelector('[data-tour-dialog]');
  const triggers = Array.from(document.querySelectorAll('[data-tour-open]'));
  if (!dialog || !triggers.length || !dialog.showModal) return;

  const video = dialog.querySelector('[data-tour-video]');
  const caption = dialog.querySelector('[data-tour-caption]');
  const scenes = Array.from(dialog.querySelectorAll('[data-time]'));
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let frame = 0;
  let target = 0;
  let activeTrigger = triggers[0];

  function seek() {
    if (reducedMotion.matches || !Number.isFinite(video.duration) || video.seeking) return;
    const time = Math.min(target * video.duration, Math.max(0, video.duration - 0.04));
    if (Math.abs(video.currentTime - time) > 0.025) video.currentTime = time;
  }

  function paint() {
    frame = 0;
    target = Math.max(0, Math.min(1, dialog.scrollTop / Math.max(1, dialog.scrollHeight - dialog.clientHeight)));
    const time = target * (Number.isFinite(video.duration) ? video.duration : 10);
    let scene = scenes[0];
    scenes.forEach(function (item) { if (Number(item.dataset.time) <= time) scene = item; });
    if (scene) caption.textContent = scene.textContent;
    seek();
  }

  function requestPaint() {
    if (!frame) frame = requestAnimationFrame(paint);
  }

  function setMotionMode() {
    video.controls = reducedMotion.matches;
    dialog.classList.toggle('is-reduced-motion', reducedMotion.matches);
    requestPaint();
  }

  triggers.forEach(function (trigger) {
    trigger.addEventListener('click', function () {
      activeTrigger = trigger;
      dialog.showModal();
      dialog.scrollTop = 0;
      video.pause();
      setMotionMode();
      requestPaint();
    });
  });
  dialog.querySelector('[data-tour-close]').addEventListener('click', function () { dialog.close(); });
  dialog.addEventListener('close', function () { video.pause(); activeTrigger.focus({ preventScroll: true }); });
  dialog.addEventListener('scroll', requestPaint, { passive: true });
  video.addEventListener('loadedmetadata', requestPaint);
  video.addEventListener('seeked', seek);
  reducedMotion.addEventListener('change', setMotionMode);
}());
