/* ==========================================================================
   Ana Kontrol (→ / Space / ← ve Alt Çubuk) ile Yönetilen Odak Takipli Demolar
   - Otomatik zamanlayıcı YOKTUR.
   - Slayt içi ayrı İleri/Geri butonu YOKTUR; ana sunum kontrolü yönetir.
   - Demo son adıma ulaşınca bir sonraki → doğrudan sonraki slayta geçer.
   ========================================================================== */

(function () {
  function setFocus(groupEl, targetKey, colorClass = '') {
    if (!groupEl) return;
    const items = groupEl.querySelectorAll('[data-focus-item]');
    if (!targetKey) {
      groupEl.classList.remove('is-focusing');
      items.forEach((el) => {
        el.classList.remove('is-focused', 'focus-coral', 'focus-green', 'focus-red');
      });
      return;
    }
    groupEl.classList.add('is-focusing');
    const keys = Array.isArray(targetKey) ? targetKey : [targetKey];
    items.forEach((el) => {
      const k = el.getAttribute('data-focus-item');
      const active = keys.includes(k);
      el.classList.remove('focus-coral', 'focus-green', 'focus-red');
      el.classList.toggle('is-focused', active);
      if (active && colorClass) el.classList.add(colorClass);
    });
  }

  function flash(el) {
    if (!el) return;
    el.classList.remove('just-changed');
    void el.offsetWidth;
    el.classList.add('just-changed');
  }

  function setCue(cueEl, stepLabel, text, tone = '') {
    if (!cueEl) return;
    cueEl.className = `focus-cue ${tone}`.trim();
    cueEl.innerHTML = `<span class="cue-step">${stepLabel}</span><span>${text}</span>`;
    flash(cueEl);
  }

  /* ------------------------------------------------------------------------
     1. HTTP & REST RESTORAN SİMÜLATÖRÜ (3 Senaryo Peş Peşe = 12 Adım)
        GET (1..4) → POST (5..8) → 404 (9..12)
     ------------------------------------------------------------------------ */
  const HTTP_ORDER = ['get', 'post', 'notfound'];
  const HTTP_LABELS = { get: 'GET', post: 'POST', notfound: '404' };
  const HTTP_SCENARIOS = {
    get: {
      outText: 'GET /kahveler',
      inText: '200 OK ☕',
      inClass: 'st-ok',
      req: 'GET https://kafe.app/api/kahveler\nAccept: application/json',
      res: 'HTTP 200 OK\n{ "ad": "Latte", "fiyat": 95 }',
      steps: [
        { focus: ['client', 'req'], color: 'focus-coral', tone: 'cue-coral', text: 'Telefon, "GET /kahveler" isteğini ve başlıkları (Headers) hazırladı.' },
        { focus: ['track'], color: '', tone: '', text: 'Garson (HTTP), isteği telefonla sunucu arasındaki ağdan mutfağa taşıyor.' },
        { focus: ['server', 'res'], color: 'focus-green', tone: 'cue-green', text: 'Sunucu menüyü buldu; "200 OK" durum kodu ve JSON gövdesini (Body) hazırladı.' },
        { focus: ['client', 'res'], color: 'focus-green', tone: 'cue-green', text: 'Yanıt telefona ulaştı! Artık JSON ayrıştırılıp ekranda Latte (95 ₺) gösterilebilir.' },
      ],
    },
    post: {
      outText: 'POST /siparisler',
      inText: '201 Oluşturuldu',
      inClass: 'st-create',
      req: 'POST https://kafe.app/api/siparisler\nBody: { "ad": "Latte", "adet": 1 }',
      res: 'HTTP 201 Created\n{ "siparisNo": 42, "durum": "Alındı" }',
      steps: [
        { focus: ['client', 'req'], color: 'focus-coral', tone: 'cue-coral', text: 'Telefon, yeni sipariş verisini POST isteğinin gövdesine (Body) koydu.' },
        { focus: ['track'], color: '', tone: '', text: 'Garson (HTTP), siparişi mutfağa (REST API sunucusuna) götürüyor.' },
        { focus: ['server', 'res'], color: '', tone: '', text: 'Sunucu yeni kaydı oluşturdu ve "201 Created" (Sipariş #42) yanıtını üretti.' },
        { focus: ['client', 'res'], color: 'focus-green', tone: 'cue-green', text: 'Onay telefona döndü! Kullanıcıya "Siparişiniz #42 alındı" gösterilir.' },
      ],
    },
    notfound: {
      outText: 'GET /ejderha',
      inText: '404 Bulunamadı',
      inClass: 'st-err',
      req: 'GET https://kafe.app/api/ejderha\nAccept: application/json',
      res: 'HTTP 404 Not Found\n{ "hata": "Bu ürün menüde yok" }',
      steps: [
        { focus: ['client', 'req'], color: 'focus-coral', tone: 'cue-coral', text: 'Telefon, menüde olmayan "/ejderha" kaynağını istiyor.' },
        { focus: ['track'], color: '', tone: '', text: 'Garson (HTTP), isteği sunucuya iletmek üzere yola çıktı.' },
        { focus: ['server', 'res'], color: 'focus-red', tone: 'cue-red', text: 'Sunucu aradı ama bulamadı → "404 Not Found" durum kodunu döndü.' },
        { focus: ['client', 'res'], color: 'focus-red', tone: 'cue-red', text: 'Telefon 404 yanıtını aldı: Uygulama çökmez, "Ürün bulunamadı" uyarısı verir.' },
      ],
    },
  };

  document.querySelectorAll('[data-demo="http"]').forEach((root) => {
    const slideEl = root.closest('.slide');
    const scope = slideEl || root;
    const cue = scope.querySelector('[data-http-cue]');
    const packet = scope.querySelector('[data-http-packet]');
    const reqBox = scope.querySelector('[data-http-req]');
    const resBox = scope.querySelector('[data-http-res]');
    const actionBtns = scope.querySelectorAll('[data-http-action]');

    let currentStep = 0;

    function render(step) {
      currentStep = step;

      if (step <= 0) {
        const sc = HTTP_SCENARIOS.get;
        actionBtns.forEach((b) => b.classList.toggle('is-active-demo', false));
        setFocus(root, null);
        setCue(cue, 'HAZIR', '→ veya Space ile GET, POST ve 404 senaryolarını sırayla oynat.');
        if (reqBox) reqBox.textContent = sc.req;
        if (resBox) resBox.textContent = 'Henüz yanıt gelmedi...';
        if (packet) {
          packet.className = 'http-packet pos-center';
          packet.textContent = sc.outText;
        }
        return;
      }

      const clampedTotal = Math.min(step, 12);
      const scenarioIdx = Math.floor((clampedTotal - 1) / 4); // 0=get, 1=post, 2=notfound
      const localStep = ((clampedTotal - 1) % 4) + 1;        // 1..4
      const scenarioKey = HTTP_ORDER[scenarioIdx];
      const sc = HTTP_SCENARIOS[scenarioKey];
      const info = sc.steps[localStep - 1];

      actionBtns.forEach((b) =>
        b.classList.toggle('is-active-demo', b.getAttribute('data-http-action') === scenarioKey)
      );

      setFocus(root, info.focus, info.color);
      setCue(cue, `${HTTP_LABELS[scenarioKey]} • ADIM ${localStep} / 4`, info.text, info.tone);

      if (localStep === 1) {
        if (reqBox) { reqBox.textContent = sc.req; flash(reqBox.closest('.http-box')); }
        if (resBox) resBox.textContent = 'Henüz yanıt gelmedi...';
        if (packet) { packet.className = 'http-packet pos-left'; packet.textContent = sc.outText; flash(packet); }
      } else if (localStep === 2) {
        if (reqBox) reqBox.textContent = sc.req;
        if (resBox) resBox.textContent = 'Sunucu isteği bekliyor...';
        if (packet) { packet.className = 'http-packet pos-right'; packet.textContent = sc.outText; flash(packet); }
      } else if (localStep === 3) {
        if (resBox) { resBox.textContent = sc.res; flash(resBox.closest('.http-box')); }
        if (packet) { packet.className = `http-packet pos-right ${sc.inClass}`; packet.textContent = sc.inText; flash(packet); }
      } else if (localStep === 4) {
        if (resBox) resBox.textContent = sc.res;
        if (packet) { packet.className = `http-packet pos-left ${sc.inClass}`; packet.textContent = sc.inText; flash(packet); }
      }
    }

    root._demoController = {
      maxSteps: 12,
      setStep: render,
      getStep: () => currentStep,
    };

    actionBtns.forEach((btn) =>
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-http-action');
        const idx = HTTP_ORDER.indexOf(key);
        const startStep = idx >= 0 ? idx * 4 + 1 : 1;
        btn.blur(); // Space tuşunun butonu tekrar tetiklemesini önle
        if (window.DeckEngine && slideEl) {
          window.DeckEngine.setSlideStep(slideEl, startStep);
        } else {
          render(startStep);
        }
      })
    );

    render(0);
  });

  /* ------------------------------------------------------------------------
     2. JSON -> DART DÖNÜŞÜM SİMÜLATÖRÜ (4 Adım — Ana Kontrole Bağlı)
     ------------------------------------------------------------------------ */
  document.querySelectorAll('[data-demo="json-pipe"]').forEach((root) => {
    const scope = root.closest('.slide') || root;
    const cue = scope.querySelector('[data-pipe-cue]');
    const previewCard = scope.querySelector('[data-pipe-ui]');
    let currentStep = 0;

    const STEPS = [
      { focus: 'p1', color: 'focus-coral', tone: 'cue-coral', text: 'Sunucudan düz bir metin (String) gelir. Dart henüz içindeki alanları okuyamaz.' },
      { focus: 'p2', color: '', tone: '', text: 'jsonDecode() ham metni açar ve anahtar-değer (Map<String, dynamic>) yapısına çevirir.' },
      { focus: 'p3', color: '', tone: '', text: 'Kahve.fromJson() alanları eşleştirir ve tip güvenli Dart nesnesini üretir.' },
      { focus: 'p4', color: 'focus-green', tone: 'cue-green', text: 'Artık kahve.ad ve kahve.fiyat doğrudan Flutter ekranında güvenle çizilir!' },
    ];

    function render(step) {
      currentStep = step;
      if (step <= 0) {
        setFocus(root, null);
        setCue(cue, 'HAZIR', '→ veya Space ile 4 aşamayı adım adım ilerlet.');
        if (previewCard) previewCard.textContent = 'Bekleniyor...';
        return;
      }
      const clamped = Math.min(step, 4);
      const s = STEPS[clamped - 1];
      setFocus(root, s.focus, s.color);
      setCue(cue, `ADIM ${clamped} / 4`, s.text, s.tone);
      flash(root.querySelector(`[data-focus-item="${s.focus}"]`));

      if (previewCard) {
        if (clamped === 4) {
          previewCard.innerHTML = '☕ <strong>Latte</strong> — 95 ₺';
          flash(previewCard);
        } else {
          previewCard.textContent = 'Bekleniyor...';
        }
      }
    }

    root._demoController = {
      maxSteps: 4,
      setStep: render,
      getStep: () => currentStep,
    };

    render(0);
  });

  /* ------------------------------------------------------------------------
     3. FUTUREBUILDER vs STREAMBUILDER (5 Adım — Ana Kontrole Bağlı)
     ------------------------------------------------------------------------ */
  document.querySelectorAll('[data-demo="async"]').forEach((root) => {
    const scope = root.closest('.slide') || root;
    const cue = scope.querySelector('[data-async-cue]');
    const fState = scope.querySelector('[data-future-state]');
    const fLog = scope.querySelector('[data-future-log]');
    const sState = scope.querySelector('[data-stream-state]');
    const sLog = scope.querySelector('[data-stream-log]');
    let currentStep = 0;

    function pill(left, right, cls = '') {
      return `<div class="async-pill ${cls}"><span>${left}</span><span style="opacity:.7;font-size:13.5px">${right}</span></div>`;
    }

    function render(step) {
      currentStep = step;
      if (step <= 0) {
        setFocus(root, null);
        setCue(cue, 'HAZIR', '→ veya Space ile FutureBuilder ve StreamBuilder farkını adım adım izle.');
        fState.textContent = 'Hazır';
        sState.textContent = 'Hazır';
        fLog.innerHTML = pill('💤 Menü henüz istenmedi', 'hazır');
        sLog.innerHTML = pill('💤 Canlı takip kapalı', 'hazır');
        return;
      }

      if (step === 1) {
        setFocus(root, ['future', 'stream']);
        setCue(cue, 'ADIM 1 / 5', 'İkisi de başlangıçta "waiting" durumunda: ekranda yükleniyor çarkı görünür.');
        fState.textContent = 'waiting';
        sState.textContent = 'waiting';
        fLog.innerHTML = pill('⏳ Menü yükleniyor...', 'waiting');
        sLog.innerHTML = pill('📡 Canlı akışa bağlanılıyor...', 'waiting');
        flash(fLog);
        flash(sLog);
      } else if (step === 2) {
        setFocus(root, 'future', 'focus-coral');
        setCue(cue, 'ADIM 2 / 5', 'Sola bak: FutureBuilder menüyü 1 kez getirdi ve "done" olup kapandı!', 'cue-coral');
        fState.textContent = 'done ✅';
        sState.textContent = 'waiting';
        fLog.innerHTML = pill('☕ Menü geldi (Latte • 95 ₺)', 'BİTTİ', 'pill-done') + pill('💤 Bir daha güncellenmez', 'tek seferlik');
        sLog.innerHTML = pill('📡 Canlı akışa bağlanılıyor...', 'waiting');
        flash(fState);
        flash(fLog);
      } else if (step === 3) {
        setFocus(root, 'stream', 'focus-green');
        setCue(cue, 'ADIM 3 / 5', 'Şimdi sağa bak: StreamBuilder açık kalır! 1. canlı durum geldi (active).', 'cue-green');
        fState.textContent = 'done ✅';
        sState.textContent = 'active (1)';
        fLog.innerHTML = pill('☕ Menü geldi (Latte • 95 ₺)', 'BİTTİ', 'pill-done') + pill('💤 Bir daha güncellenmez', 'tek seferlik');
        sLog.innerHTML = pill('🔥 Kahve hazırlanıyor...', 'canlı #1');
        flash(sState);
        flash(sLog);
      } else if (step === 4) {
        setFocus(root, 'stream', 'focus-green');
        setCue(cue, 'ADIM 4 / 5', 'Akışa 2. veri düştü → Ekran otomatik yeniden çizildi!', 'cue-green');
        fState.textContent = 'done ✅';
        sState.textContent = 'active (2)';
        fLog.innerHTML = pill('☕ Menü geldi (Latte • 95 ₺)', 'BİTTİ', 'pill-done') + pill('💤 Bir daha güncellenmez', 'tek seferlik');
        sLog.innerHTML = pill('🔥 Kahve hazırlanıyor...', 'canlı #1') + pill('🥛 Süt köpürtülüyor...', 'canlı #2');
        flash(sState);
        flash(sLog);
      } else {
        setFocus(root, 'stream', 'focus-green');
        setCue(cue, 'ADIM 5 / 5', '3. veri geldi! Future = 1 kez biter, Stream = veri aktıkça yenilenir.', 'cue-green');
        fState.textContent = 'done ✅';
        sState.textContent = 'active (3)';
        fLog.innerHTML = pill('☕ Menü geldi (Latte • 95 ₺)', 'BİTTİ', 'pill-done') + pill('💤 Bir daha güncellenmez', 'tek seferlik');
        sLog.innerHTML =
          pill('🔥 Kahve hazırlanıyor...', 'canlı #1') +
          pill('🥛 Süt köpürtülüyor...', 'canlı #2') +
          pill('✅ Kahven teslime hazır!', 'canlı #3', 'pill-done');
        flash(sState);
        flash(sLog);
      }
    }

    root._demoController = {
      maxSteps: 5,
      setStep: render,
      getStep: () => currentStep,
    };

    render(0);
  });

  /* ------------------------------------------------------------------------
     4. TIMEOUT & RETRY SİMÜLATÖRÜ (3 Adım — Ana Kontrole Bağlı)
     ------------------------------------------------------------------------ */
  document.querySelectorAll('[data-demo="retry"]').forEach((root) => {
    const scope = root.closest('.slide') || root;
    const cue = scope.querySelector('[data-retry-cue]');
    const cards = Array.from(scope.querySelectorAll('[data-focus-item]'));
    let currentStep = 0;

    function setCard(idx, stateCls, statusText) {
      const c = cards[idx];
      if (!c) return;
      c.classList.remove('state-fail', 'state-ok');
      if (stateCls) c.classList.add(stateCls);
      const st = c.querySelector('.retry-status');
      if (st) st.textContent = statusText;
    }

    function render(step) {
      currentStep = step;
      setCard(0, '', 'Beklemede');
      setCard(1, '', 'Beklemede');
      setCard(2, '', 'Beklemede');

      if (step <= 0) {
        setFocus(root, null);
        setCue(cue, 'HAZIR', '→ veya Space ile zayıf internet senaryosunu deneme deneme ilerlet.');
        return;
      }

      if (step >= 1) setCard(0, 'state-fail', '⏱️ TimeoutException (5 sn)');
      if (step >= 2) setCard(1, 'state-fail', '❌ 503 Sunucu Yoğun');
      if (step >= 3) setCard(2, 'state-ok', '✅ 200 OK — Geldi!');

      if (step === 1) {
        setFocus(root, 'r1', 'focus-red');
        flash(cards[0]);
        setCue(cue, 'ADIM 1 / 3', '1. Deneme 5 sn içinde yanıt alamadı (Timeout). İstek kesilir ve 1 sn beklenir.', 'cue-red');
      } else if (step === 2) {
        setFocus(root, 'r2', 'focus-red');
        flash(cards[1]);
        setCue(cue, 'ADIM 2 / 3', '2. Denemede sunucu 503 (yoğun) döndü. Sunucuyu yormamak için 2 sn beklenir.', 'cue-coral');
      } else {
        setFocus(root, 'r3', 'focus-green');
        flash(cards[2]);
        setCue(cue, 'ADIM 3 / 3', '3. Denemede bağlantı geldi (200 OK)! Kullanıcı hiç hata ekranı görmedi.', 'cue-green');
      }
    }

    root._demoController = {
      maxSteps: 3,
      setStep: render,
      getStep: () => currentStep,
    };

    render(0);
  });

  // İlk açılışta aktif slayt bir demo ise senkronla
  window.DeckEngine?.syncCurrent();
})();
