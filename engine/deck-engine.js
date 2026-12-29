/* ==========================================================================
   Sunum Motoru: 16:9 Ölçekleme, Klavye Navigasyonu, Tek-Tek-Satır Kod Turu,
   Sunucu Notları ve Genel Bakış (Overview)
   ========================================================================== */

(function () {
  const STAGE_W = 1280;
  const STAGE_H = 720;

  const slides = Array.from(document.querySelectorAll('.slide'));
  if (!slides.length) return;

  const progressBar = document.getElementById('progressBar');
  const slideCounter = document.getElementById('slideCounter');
  const notesDrawer = document.getElementById('notesDrawer');
  const notesText = document.getElementById('notesText');
  const notesToggleBtn = document.getElementById('notesToggleBtn');
  const overviewOverlay = document.getElementById('overviewOverlay');
  const overviewGrid = document.getElementById('overviewGrid');

  let currentSlide = 0;
  // Her slaydın mevcut adım indeksi (0 = ilk durum)
  const slideStepState = slides.map(() => 0);

  /* ---- 16:9 Otomatik Ölçekleme ---- */
  function updateScale() {
    const isFs = document.body.classList.contains('is-fullscreen') || Boolean(document.fullscreenElement);
    const padX = isFs ? 0 : 28;
    const padY = isFs ? 0 : 66;
    const vw = Math.max(320, window.innerWidth - padX);
    const vh = Math.max(240, window.innerHeight - padY);
    const rawScale = Math.min(vw / STAGE_W, vh / STAGE_H);
    const scale = isFs ? rawScale : Math.min(rawScale, 1.35);
    document.documentElement.style.setProperty('--stage-scale', scale.toFixed(4));
  }

  window.addEventListener('resize', updateScale);
  updateScale();

  /* ---- Bir Slayttaki Maksimum Adım Sayısını Bul ---- */
  function getMaxSteps(slideEl) {
    let maxStep = 0;

    // 1. Tek-tek-satır kod stepper adımları
    const stepper = slideEl.querySelector('[data-code-stepper]');
    if (stepper) {
      const dataScript = stepper.querySelector('script[type="application/json"]');
      if (dataScript) {
        try {
          const steps = JSON.parse(dataScript.textContent);
          maxStep = Math.max(maxStep, steps.length);
        } catch (e) {
          console.warn('Code stepper JSON parse error', e);
        }
      }
    }

    // 2. İnteraktif simülatör adımları
    const demoEl = slideEl.querySelector('[data-demo]');
    if (demoEl && demoEl._demoController) {
      maxStep = Math.max(maxStep, demoEl._demoController.maxSteps || 0);
    }

    // 3. Normal fragment adımları
    slideEl.querySelectorAll('[data-step]').forEach((el) => {
      const n = Number(el.getAttribute('data-step')) || 0;
      if (n > maxStep) maxStep = n;
    });

    return maxStep;
  }

  /* ---- Kod Stepper Görünümünü Güncelle ---- */
  function applyCodeStepper(slideEl, stepIndex) {
    const stepper = slideEl.querySelector('[data-code-stepper]');
    if (!stepper) return;

    const dataScript = stepper.querySelector('script[type="application/json"]');
    if (!dataScript) return;

    let steps = [];
    try {
      steps = JSON.parse(dataScript.textContent);
    } catch {
      return;
    }

    const linesContainer = stepper.querySelector('.code-lines');
    const allLines = Array.from(stepper.querySelectorAll('.code-line'));
    const badge = stepper.querySelector('.code-step-badge');
    const explainCard = slideEl.querySelector('[data-explain-card]');
    const syncFields = Array.from(slideEl.querySelectorAll('[data-json-key]'));

    // İlk durum (stepIndex === 0): 1. adımı otomatik göster ki ekran hiç boş kalmasın
    const activeIdx = stepIndex <= 0 ? 1 : Math.min(stepIndex, steps.length);
    const activeData = steps[activeIdx - 1];

    if (linesContainer) {
      linesContainer.classList.add('has-active');
    }

    allLines.forEach((line) => {
      const lineSteps = (line.getAttribute('data-line-step') || '')
        .split(',')
        .map((s) => Number(s.trim()))
        .filter(Boolean);
      line.classList.toggle('is-highlighted', lineSteps.includes(activeIdx));
    });

    if (badge) {
      badge.textContent = `Satır Adımı ${activeIdx} / ${steps.length}`;
    }

    if (explainCard && activeData) {
      const tagEl = explainCard.querySelector('.explain-tag');
      const titleEl = explainCard.querySelector('.explain-title');
      const textEl = explainCard.querySelector('.explain-text');
      const analogyEl = explainCard.querySelector('.explain-analogy');

      if (tagEl) tagEl.textContent = activeData.tag || `Adım ${activeIdx}`;
      if (titleEl) titleEl.textContent = activeData.title || '';
      if (textEl) textEl.textContent = activeData.text || '';
      if (analogyEl) analogyEl.textContent = activeData.analogy || '';

      explainCard.classList.remove('pulse');
      void explainCard.offsetWidth;
      explainCard.classList.add('pulse');
    }

    // JSON önizleme alanıyla senkron vurgulama
    syncFields.forEach((f) => {
      const key = f.getAttribute('data-json-key');
      const targets = activeData && activeData.syncKeys ? activeData.syncKeys : [];
      f.classList.toggle('is-synced', targets.includes(key));
    });
  }

  /* ---- Slayt Adımlarını Uygula ---- */
  function applySlideSteps(idx) {
    const slideEl = slides[idx];
    const currentStep = slideStepState[idx];

    // Fragmentlar
    slideEl.querySelectorAll('[data-step]').forEach((el) => {
      const n = Number(el.getAttribute('data-step')) || 0;
      const visible = currentStep >= n;
      el.classList.toggle('step-visible', visible);
      el.classList.toggle('step-hidden', !visible);
    });

    // Kod stepper varsa
    if (slideEl.querySelector('[data-code-stepper]')) {
      if (slideStepState[idx] === 0) slideStepState[idx] = 1;
      applyCodeStepper(slideEl, slideStepState[idx]);
    }

    // İnteraktif simülatör varsa ana adım durumuna göre güncelle
    const demoEl = slideEl.querySelector('[data-demo]');
    if (demoEl && demoEl._demoController) {
      demoEl._demoController.setStep(slideStepState[idx]);
    }
  }

  /* ---- Slayta Git ---- */
  function goToSlide(idx, resetStep = true) {
    const clamped = Math.max(0, Math.min(slides.length - 1, idx));
    currentSlide = clamped;

    slides.forEach((s, i) => {
      s.classList.toggle('is-active', i === currentSlide);
    });

    if (resetStep) {
      const hasStepper = Boolean(slides[currentSlide].querySelector('[data-code-stepper]'));
      slideStepState[currentSlide] = hasStepper ? 1 : 0;
    }

    applySlideSteps(currentSlide);

    // İlerleme çubuğu & sayaç
    const pct = ((currentSlide + 1) / slides.length) * 100;
    if (progressBar) progressBar.style.width = `${pct}%`;
    if (slideCounter) slideCounter.textContent = `${currentSlide + 1} / ${slides.length}`;

    // Konuşma notu
    if (notesText) {
      notesText.textContent =
        slides[currentSlide].getAttribute('data-notes') ||
        'Bu slayt için konuşma notu eklenmedi.';
    }

    // URL hash güncelle
    history.replaceState(null, '', `#slayt-${currentSlide + 1}`);

    // Overview aktif sınıfını güncelle
    if (overviewGrid) {
      overviewGrid.querySelectorAll('.overview-item').forEach((item, i) => {
        item.classList.toggle('is-current', i === currentSlide);
      });
    }
  }

  /* ---- İleri / Geri (Adım + Slayt Birleşik) ---- */
  function next() {
    const slideEl = slides[currentSlide];
    const maxSteps = getMaxSteps(slideEl);
    if (slideStepState[currentSlide] < maxSteps) {
      slideStepState[currentSlide] += 1;
      applySlideSteps(currentSlide);
      return;
    }
    if (currentSlide < slides.length - 1) {
      goToSlide(currentSlide + 1, true);
    }
  }

  function prev() {
    const slideEl = slides[currentSlide];
    const minStep = slideEl.querySelector('[data-code-stepper]') ? 1 : 0;
    if (slideStepState[currentSlide] > minStep) {
      slideStepState[currentSlide] -= 1;
      applySlideSteps(currentSlide);
      return;
    }
    if (currentSlide > 0) {
      goToSlide(currentSlide - 1, false);
    }
  }

  /* ---- Kod Satırlarına Doğrudan Tıklama ---- */
  slides.forEach((slideEl, sIdx) => {
    const stepper = slideEl.querySelector('[data-code-stepper]');
    if (!stepper) return;

    stepper.querySelectorAll('.code-line[data-line-step]').forEach((line) => {
      line.addEventListener('click', () => {
        const firstStep = Number((line.getAttribute('data-line-step') || '').split(',')[0]);
        if (firstStep) {
          slideStepState[sIdx] = firstStep;
          applyCodeStepper(slideEl, firstStep);
        }
      });
    });

    const prevLineBtn = slideEl.querySelector('[data-step-prev]');
    const nextLineBtn = slideEl.querySelector('[data-step-next]');
    if (prevLineBtn) {
      prevLineBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (slideStepState[sIdx] > 1) {
          slideStepState[sIdx] -= 1;
          applyCodeStepper(slideEl, slideStepState[sIdx]);
        }
      });
    }
    if (nextLineBtn) {
      nextLineBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const maxSteps = getMaxSteps(slideEl);
        if (slideStepState[sIdx] < maxSteps) {
          slideStepState[sIdx] += 1;
          applyCodeStepper(slideEl, slideStepState[sIdx]);
        } else {
          slideStepState[sIdx] = 1;
          applyCodeStepper(slideEl, 1);
        }
      });
    }
  });

  /* ---- Overview Izgarasını Oluştur ---- */
  if (overviewGrid) {
    overviewGrid.innerHTML = '';
    slides.forEach((s, i) => {
      const title =
        s.getAttribute('data-title') ||
        (s.querySelector('.slide-title')?.textContent || `Slayt ${i + 1}`).trim();
      const sub =
        s.getAttribute('data-summary') ||
        (s.querySelector('.slide-subtitle')?.textContent || '').trim();

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'overview-item';
      btn.innerHTML = `
        <div class="overview-num">SLAYT ${String(i + 1).padStart(2, '0')}</div>
        <div class="overview-title">${title}</div>
        <div class="overview-sub">${sub}</div>
      `;
      btn.addEventListener('click', () => {
        goToSlide(i, true);
        overviewOverlay.classList.remove('is-open');
      });
      overviewGrid.appendChild(btn);
    });
  }

  /* ---- HUD Butonları ---- */
  document.getElementById('prevSlideBtn')?.addEventListener('click', prev);
  document.getElementById('nextSlideBtn')?.addEventListener('click', next);

  function toggleNotes() {
    if (!notesDrawer) return;
    const isOpen = notesDrawer.classList.toggle('is-open');
    notesToggleBtn?.classList.toggle('is-on', isOpen);
  }

  function toggleOverview() {
    if (!overviewOverlay) return;
    overviewOverlay.classList.toggle('is-open');
  }

  let nativeFsActive = false;

  function syncFullscreenState(forceState) {
    const active = typeof forceState === 'boolean' ? forceState : Boolean(document.fullscreenElement);
    document.body.classList.toggle('is-fullscreen', active);
    updateScale();
  }

  function enterFullscreen() {
    // Önce sahneyi anında tam çerçeveye oturt, alt barı gizle ve çıkış düğmesini göster
    syncFullscreenState(true);
    const el = document.documentElement;
    if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => {});
    }
  }

  function exitFullscreen() {
    nativeFsActive = false;
    syncFullscreenState(false);
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  }

  function toggleFullscreen() {
    const isFs = document.body.classList.contains('is-fullscreen') || Boolean(document.fullscreenElement);
    if (!isFs) {
      enterFullscreen();
    } else {
      exitFullscreen();
    }
  }

  document.addEventListener('fullscreenchange', () => {
    if (document.fullscreenElement) {
      nativeFsActive = true;
      syncFullscreenState(true);
    } else if (nativeFsActive) {
      nativeFsActive = false;
      syncFullscreenState(false);
    }
  });

  notesToggleBtn?.addEventListener('click', toggleNotes);
  document.getElementById('overviewToggleBtn')?.addEventListener('click', toggleOverview);
  document.getElementById('overviewCloseBtn')?.addEventListener('click', toggleOverview);
  document.getElementById('fullscreenBtn')?.addEventListener('click', toggleFullscreen);
  document.getElementById('fsExitBtn')?.addEventListener('click', exitFullscreen);

  /* ---- Klavye Kısayolları ---- */
  window.addEventListener('keydown', (e) => {
    if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;

    if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') {
      e.preventDefault();
      next();
    } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
      e.preventDefault();
      prev();
    } else if (e.key === 'n' || e.key === 'N') {
      toggleNotes();
    } else if (e.key === 'o' || e.key === 'O') {
      toggleOverview();
    } else if (e.key === 'f' || e.key === 'F') {
      toggleFullscreen();
    } else if (e.key === 'Escape') {
      overviewOverlay?.classList.remove('is-open');
      notesDrawer?.classList.remove('is-open');
      notesToggleBtn?.classList.remove('is-on');
      if (document.body.classList.contains('is-fullscreen')) {
        exitFullscreen();
      }
    }
  });

  /* ---- Dışarıdan (Simülatör senaryo seçiminden) adım eşitleme API'si ---- */
  window.DeckEngine = {
    setSlideStep(slideEl, stepNum) {
      const idx = slides.indexOf(slideEl);
      if (idx === -1) return;
      slideStepState[idx] = stepNum;
      if (idx === currentSlide) {
        applySlideSteps(idx);
      }
    },
    syncCurrent() {
      applySlideSteps(currentSlide);
    },
  };

  /* ---- Başlangıç Slaydı (Hash'ten oku) ---- */
  const hashMatch = window.location.hash.match(/slayt-(\d+)/i);
  const startIdx = hashMatch ? Number(hashMatch[1]) - 1 : 0;
  // Demo scripti yüklendikten sonra ilk render'ı da senkronla
  window.addEventListener('DOMContentLoaded', () => applySlideSteps(currentSlide));
  goToSlide(startIdx, true);
})();
