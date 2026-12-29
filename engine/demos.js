/* ==========================================================================
   Canlı Sınıf İçi İnteraktif Simülatörler
   1) HTTP & REST Restoran Simülatörü
   2) FutureBuilder vs StreamBuilder Canlı Karşılaştırma
   3) Hata, Zaman Aşımı (Timeout) & Yeniden Deneme (Retry) Simülatörü
   ========================================================================== */

(function () {
  /* ------------------------------------------------------------------------
     1. HTTP & REST RESTORAN SİMÜLATÖRÜ
     ------------------------------------------------------------------------ */
  const HTTP_SCENARIOS = {
    get: {
      packetOut: 'GET /kahve 🏃',
      packetIn: '200 OK ☕',
      statusType: 'ok',
      request: 'GET https://kafe.app/api/kahve\nAccept: application/json',
      response: 'HTTP 200 OK ✅\n{ "ad": "Latte", "fiyat": 95 }',
      human: 'Garson mutfağa gitti, menüdeki Latte’yi masana getirdi. Her şey yolunda (200)!',
    },
    post: {
      packetOut: 'POST /siparis 📝',
      packetIn: '201 Oluşturuldu 🎉',
      statusType: 'create',
      request: 'POST https://kafe.app/api/siparis\nBody: { "ad": "Espresso", "adet": 2 }',
      response: 'HTTP 201 Created 🎉\n{ "siparisNo": 42, "durum": "Hazırlanıyor" }',
      human: 'Garsona yeni sipariş yazdırdın. Mutfak yeni kayıt açtı (201 Created)!',
    },
    notfound: {
      packetOut: 'GET /ejderha 🐉',
      packetIn: '404 Bulunamadı 🤷',
      statusType: 'err',
      request: 'GET https://kafe.app/api/ejderha\nAccept: application/json',
      response: 'HTTP 404 Not Found ❌\n{ "hata": "Menüde ejderha yok!" }',
      human: 'Menüde olmayan bir şey istedin. Garson kibarca "öyle bir şey yok (404)" dedi!',
    },
  };

  document.querySelectorAll('[data-demo="http"]').forEach((root) => {
    const scope = root.closest('.slide') || root;
    const packet = scope.querySelector('[data-http-packet]');
    const reqBox = scope.querySelector('[data-http-req]');
    const resBox = scope.querySelector('[data-http-res]');
    const humanBox = scope.querySelector('[data-http-human]');
    const buttons = scope.querySelectorAll('[data-http-action]');
    let timer = null;

    function runScenario(key) {
      const sc = HTTP_SCENARIOS[key];
      if (!sc) return;
      clearTimeout(timer);

      buttons.forEach((b) => b.classList.toggle('is-active-demo', b.getAttribute('data-http-action') === key));

      if (reqBox) reqBox.textContent = sc.request;
      if (resBox) resBox.textContent = '⏳ Garson mutfağa gidiyor...';
      if (humanBox) humanBox.textContent = 'İstek yola çıktı: Telefon sunucuya mesaj gönderiyor...';

      if (packet) {
        packet.className = 'http-packet to-client';
        packet.textContent = sc.packetOut;
        requestAnimationFrame(() => {
          packet.className = 'http-packet to-server';
        });
      }

      timer = setTimeout(() => {
        if (packet) {
          packet.textContent = sc.packetIn;
          packet.className = `http-packet to-client status-${sc.statusType}`;
        }
        if (resBox) resBox.textContent = sc.response;
        if (humanBox) humanBox.textContent = sc.human;
      }, 620);
    }

    buttons.forEach((btn) => {
      btn.addEventListener('click', () => runScenario(btn.getAttribute('data-http-action')));
    });
  });

  /* ------------------------------------------------------------------------
     2. FUTUREBUILDER vs STREAMBUILDER CANLI YARIŞ
     ------------------------------------------------------------------------ */
  document.querySelectorAll('[data-demo="async"]').forEach((root) => {
    const scope = root.closest('.slide') || root;
    const startBtn = scope.querySelector('[data-async-start]');
    const futureState = scope.querySelector('[data-future-state]');
    const futureLog = scope.querySelector('[data-future-log]');
    const streamState = scope.querySelector('[data-stream-state]');
    const streamLog = scope.querySelector('[data-stream-log]');
    let timers = [];

    function clearAll() {
      timers.forEach((t) => clearTimeout(t));
      timers = [];
    }

    function addPill(container, left, right, cls = '') {
      const div = document.createElement('div');
      div.className = `async-pill ${cls}`;
      div.innerHTML = `<span>${left}</span><span style="opacity:.75;font-size:12.5px">${right}</span>`;
      container.appendChild(div);
    }

    function runRace() {
      clearAll();
      if (futureLog) futureLog.innerHTML = '';
      if (streamLog) streamLog.innerHTML = '';

      // Başlangıç: İkisi de bekliyor
      if (futureState) futureState.textContent = 'ConnectionState.waiting';
      if (streamState) streamState.textContent = 'ConnectionState.waiting';

      addPill(futureLog, '⏳ Pizza fırında pişiyor...', '1 kez gelecek');
      addPill(streamLog, '📡 Canlı haritaya bağlanılıyor...', 'akış açıldı');

      // Stream güncelleme 1
      timers.push(
        setTimeout(() => {
          if (streamState) streamState.textContent = 'ConnectionState.active (1)';
          streamLog.innerHTML = '';
          addPill(streamLog, '🛵 Kurye yola çıktı (1.2 km)', 'canlı akış');
        }, 700)
      );

      // Future biter (tek seferlik!)
      timers.push(
        setTimeout(() => {
          if (futureState) futureState.textContent = 'ConnectionState.done ✅';
          futureLog.innerHTML = '';
          addPill(futureLog, '🍕 Pizza geldi! Afiyet olsun!', 'BİTTİ (tek veri)', 'pill-done');
          addPill(futureLog, '💤 Future kapandı. Yeni veri gelmez.', 'statik');
        }, 1400)
      );

      // Stream güncelleme 2
      timers.push(
        setTimeout(() => {
          if (streamState) streamState.textContent = 'ConnectionState.active (2)';
          addPill(streamLog, '🛵 Köşeyi döndü (0.6 km)', 'canlı akış');
        }, 1550)
      );

      // Stream güncelleme 3
      timers.push(
        setTimeout(() => {
          if (streamState) streamState.textContent = 'ConnectionState.active (3)';
          addPill(streamLog, '🚪 Kurye kapıda! (0.0 km)', 'anlık güncelleme', 'pill-done');
        }, 2400)
      );
    }

    startBtn?.addEventListener('click', runRace);
  });

  /* ------------------------------------------------------------------------
     3. HATA, ZAMAN AŞIMI (TIMEOUT) & YENİDEN DENEME (RETRY)
     ------------------------------------------------------------------------ */
  document.querySelectorAll('[data-demo="retry"]').forEach((root) => {
    const scope = root.closest('.slide') || root;
    const startBtn = scope.querySelector('[data-retry-start]');
    const resetBtn = scope.querySelector('[data-retry-reset]');
    const banner = scope.querySelector('[data-retry-banner]');
    const cards = Array.from(scope.querySelectorAll('[data-retry-step]'));
    let timers = [];

    function reset() {
      timers.forEach((t) => clearTimeout(t));
      timers = [];
      cards.forEach((c) => {
        c.classList.remove('is-running', 'is-done', 'state-fail', 'state-ok');
        const st = c.querySelector('.retry-status');
        if (st) st.textContent = 'Beklemede';
      });
      if (banner) {
        banner.textContent = 'Butona bas: Zayıf metro internetinde uygulamanın pes etmeden nasıl kurtardığını izle!';
      }
    }

    function runRetry() {
      reset();
      if (banner) banner.textContent = '📡 1. Deneme gönderildi... Sunucudan cevap bekleniyor (limit: 3 sn)';
      cards[0]?.classList.add('is-running');
      const s0 = cards[0]?.querySelector('.retry-status');
      if (s0) s0.textContent = '⏳ İstek atıldı...';

      timers.push(
        setTimeout(() => {
          cards[0]?.classList.remove('is-running');
          cards[0]?.classList.add('is-done', 'state-fail');
          if (s0) s0.textContent = '⏱️ TimeoutException (3 sn)';
          if (banner) banner.textContent = '⚠️ 1. deneme zaman aşımına uğradı! 1 saniye nefes alıp tekrar deniyoruz...';
        }, 900)
      );

      timers.push(
        setTimeout(() => {
          cards[1]?.classList.add('is-running');
          const s1 = cards[1]?.querySelector('.retry-status');
          if (s1) s1.textContent = '⏳ 2. Deneme...';
          if (banner) banner.textContent = '📡 2. Deneme gönderildi... (Üstel bekleme: 2 sn kuralı hazır)';
        }, 1650)
      );

      timers.push(
        setTimeout(() => {
          cards[1]?.classList.remove('is-running');
          cards[1]?.classList.add('is-done', 'state-fail');
          const s1 = cards[1]?.querySelector('.retry-status');
          if (s1) s1.textContent = '❌ 503 Sunucu Yoğun';
          if (banner) banner.textContent = '⚠️ Sunucu hâlâ meşgul! 2 saniye bekleyip son kez (3. deneme) deniyoruz...';
        }, 2500)
      );

      timers.push(
        setTimeout(() => {
          cards[2]?.classList.add('is-running');
          const s2 = cards[2]?.querySelector('.retry-status');
          if (s2) s2.textContent = '⏳ 3. Deneme...';
        }, 3250)
      );

      timers.push(
        setTimeout(() => {
          cards[2]?.classList.remove('is-running');
          cards[2]?.classList.add('is-done', 'state-ok');
          const s2 = cards[2]?.querySelector('.retry-status');
          if (s2) s2.textContent = '✅ 200 OK — Geldi!';
          if (banner) banner.textContent = '🎉 Başarılı! Kullanıcı tek bir kırmızı hata ekranı bile görmeden veriyi aldı!';
        }, 4050)
      );
    }

    startBtn?.addEventListener('click', runRetry);
    resetBtn?.addEventListener('click', reset);
  });
})();
