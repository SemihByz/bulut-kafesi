/**
 * Bulut Kafesi: Gökyüzü Kuryesi — 7 İrtifalı Ana Oyun Kontrolcüsü
 * - Varsayılan açık müzik & canlı yıldız puanı hapı (★ X / 21)
 * - Her oturum/render'da Fisher-Yates ile rastgeleleştirilmiş cevap sıralaması
 * - 4. Bölüm (Future vs Stream): rastgele renkler, ipuçsuz etiketler + sahte (bait) cevaplar
 * - 5. Bölüm (Asenkron Kule): 2×4 çift şeritli, bağımlılık ve canlı simülasyonlu düşünme bulmacası
 */

import { SkyWorldEngine } from './sky-engine.js';
import { skyAudio } from './audio.js';
import { ART } from './art.js';
import { LEVELS } from './levels.js';
import { renderPassportCanvas } from './passport.js';
import {
  STAR_COLORS,
  PlayerPresenceSession,
  getRoomFromUrl,
  sanitizeRoomCode,
} from './realtime.js?v=5';

const STORAGE_KEY = 'bulut_kafesi_progress_v4';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const clampNum = (v, min, max) => Math.max(min, Math.min(max, v));

function shuffleArray(list) {
  const arr = list.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function centerOf(el) {
  if (!el) return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

class BulutKafesiGame {
  constructor() {
    this.sky = new SkyWorldEngine($('#skyCanvas'));
    this.sky.start();

    this.introLayer = $('#introLayer');
    this.stageWorld = $('#stageWorld');
    this.stageScene = $('#stageScene');
    this.trayDock = $('#trayDock');
    this.whisperBar = $('#whisperBar');
    this.whisperText = $('#whisperText');
    this.whisperSub = $('#whisperSub');
    this.altValue = $('#altValue');
    this.altDots = $('#altDots');
    this.altPopover = $('#altPopover');
    this.scorePill = $('#scorePill');
    this.scoreVal = $('#scoreVal');
    this.scoreDelta = $('#scoreDelta');
    this.scoreDeltaTimer = null;
    this.liveChip = $('#liveChip');
    this.liveStarDot = $('#liveStarDot');
    this.liveChipTxt = $('#liveChipTxt');
    this.lobbyNameInput = $('#lobbyNameInput');
    this.lobbyStarPreview = $('#lobbyStarPreview');
    this.lobbyRoomInput = $('#lobbyRoomInput');
    this.lobbyOnlineFields = $('#lobbyOnlineFields');
    this.starColorRow = $('#starColorRow');
    this.hintCooldownUntil = 0;
    this.hintCooldownTimer = null;

    // Online Classroom Presence state
    this.onlineMode = true;
    this.roomCode = getRoomFromUrl();
    this.presence = new PlayerPresenceSession();
    this.playerColor = STAR_COLORS[Math.floor(Math.random() * STAR_COLORS.length)].hex;
    this.soundBtn = $('#soundBtn');
    this.hintBtn = $('#hintBtn');
    this.ascentFlash = $('#ascentFlash');
    this.ascentAlt = $('#ascentAlt');
    this.ascentName = $('#ascentName');
    this.microToast = $('#microToast');
    this.finaleOverlay = $('#finaleOverlay');
    this.passportCanvas = $('#passportCanvas');
    this.pilotNameInput = $('#pilotNameInput');

    this.progress = this._loadProgress();
    this.currentLevelIdx = 0;
    this.subRound = 0;
    this.l2Unlocked = false;
    this.busy = false;
    this.started = false;
    this.startTime = 0;
    this.totalMistakes = 0;
    this.levelMistakes = 0;
    this.starsByLevel = LEVELS.map(() => 0);

    // Drag & Tap-to-place state
    this.selectedTokenId = null;
    this.dragState = null;
    this.activeTokens = new Map();
    this.slotFillMap = new Map();
    this.toastTimer = null;
    this.currentCode = '';

    // Level 2 (Swipe Sorter) session deck
    this.swipeDeck = [];
    this.swipeIdx = 0;
    this.swipeDrag = null;

    // Level 5 (Async Timeline) board state: cellKey "ui-0" .. "bg-3" -> task obj
    this.timelineBoard = new Map();

    this._initIntroVisual();
    this._bindGlobalEvents();
    this._syncSoundButton(skyAudio.enabled);
    this._renderAltitudeHud(0);
    this._renderScoreHud(false);
  }

  _loadProgress() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const stars = LEVELS.map((_, i) => (Array.isArray(parsed.stars) ? parsed.stars[i] || 0 : 0));
        return {
          unlocked: Math.max(0, Math.min(LEVELS.length - 1, parsed.unlocked || 0)),
          stars,
          pilotName: parsed.pilotName || '',
          starColor: parsed.starColor || '',
        };
      }
    } catch (_) {}
    return { unlocked: 0, stars: LEVELS.map(() => 0), pilotName: '', starColor: '' };
  }

  _saveProgress() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.progress));
    } catch (_) {}
  }

  _initIntroVisual() {
    const prev = $('#introIslandPreview');
    if (prev) prev.innerHTML = ART.cafeIsland;
    if (this.progress.pilotName) {
      this.pilotNameInput.value = this.progress.pilotName;
      if (this.lobbyNameInput) this.lobbyNameInput.value = this.progress.pilotName;
    }
    if (this.progress.starColor && STAR_COLORS.some((c) => c.hex === this.progress.starColor)) {
      this.playerColor = this.progress.starColor;
    }
    if (this.lobbyRoomInput) {
      this.lobbyRoomInput.value = this.roomCode;
    }
    this._renderStarSwatches();
    this._applyStarColorPreview();
  }

  _renderStarSwatches() {
    if (!this.starColorRow) return;
    this.starColorRow.innerHTML = STAR_COLORS.map(
      (c) => `
      <button type="button" class="star-swatch ${c.hex === this.playerColor ? 'active' : ''}"
        data-star-hex="${c.hex}"
        title="${c.name}"
        aria-label="${c.name}"
        style="--sw-hex:${c.hex};--sw-core:${c.core};">✦</button>`
    ).join('');

    $$('.star-swatch', this.starColorRow).forEach((btn) => {
      btn.addEventListener('click', () => {
        this.playerColor = btn.dataset.starHex;
        this.progress.starColor = this.playerColor;
        this._saveProgress();
        $$('.star-swatch', this.starColorRow).forEach((b) => b.classList.toggle('active', b === btn));
        this._applyStarColorPreview();
        skyAudio.play('pickup', { rate: 1.15, volume: 0.6 });
        skyAudio.haptic(8);
      });
    });
  }

  _applyStarColorPreview() {
    if (this.lobbyStarPreview) {
      this.lobbyStarPreview.style.setProperty('--picked-star', this.playerColor);
    }
    if (this.liveStarDot) {
      this.liveStarDot.style.setProperty('--player-star', this.playerColor);
    }
  }

  _bindGlobalEvents() {
    $('#startBtn').addEventListener('click', () => this.startGame());
    $('#modeOnlineBtn')?.addEventListener('click', () => this._setOnlineMode(true));
    $('#modeSoloBtn')?.addEventListener('click', () => this._setOnlineMode(false));
    this.lobbyRoomInput?.addEventListener('change', () => {
      this.roomCode = sanitizeRoomCode(this.lobbyRoomInput.value);
      this.lobbyRoomInput.value = this.roomCode;
    });
    this.lobbyRoomInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        this.roomCode = sanitizeRoomCode(this.lobbyRoomInput.value);
        this.lobbyRoomInput.value = this.roomCode;
        this.startGame();
      }
    });
    this.lobbyNameInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        this.startGame();
      }
    });
    $('#introSoundBtn').addEventListener('click', async () => {
      const on = await skyAudio.toggle();
      this._syncSoundButton(on);
    });

    this.soundBtn.addEventListener('click', async () => {
      const on = await skyAudio.toggle();
      this._syncSoundButton(on);
    });

    this.hintBtn.addEventListener('click', () => this.triggerHint());

    $('#altPillBtn').addEventListener('click', (e) => {
      e.stopPropagation();
      this.altPopover.classList.toggle('hidden');
    });

    document.addEventListener('click', () => this.altPopover.classList.add('hidden'));

    this.pilotNameInput.addEventListener('input', () => {
      this.progress.pilotName = this.pilotNameInput.value;
      this._saveProgress();
      this._refreshPassport();
    });

    $('#copyCodeBtn').addEventListener('click', async () => {
      const text = `☕ Bulut Kafesi: Gökyüzü Kuryesi — ${this.currentCode} (28.000 m!)`;
      try {
        await navigator.clipboard.writeText(text);
        this.showToast('Skor kodu kopyalandı! ✨');
      } catch (_) {
        this.showToast(this.currentCode);
      }
      skyAudio.play('snap');
      skyAudio.haptic(12);
    });

    $('#downloadCardBtn').addEventListener('click', () => {
      const link = document.createElement('a');
      link.download = 'bulut-kafesi-pasaport.png';
      link.href = this.passportCanvas.toDataURL('image/png');
      link.click();
      skyAudio.play('pickup');
      this.showToast('Pasaport kartı indirildi! 🪪');
    });

    $('#replayBtn').addEventListener('click', () => {
      this.finaleOverlay.classList.add('hidden');
      this.startTime = Date.now();
      this.totalMistakes = 0;
      this.starsByLevel = LEVELS.map(() => 0);
      this._renderScoreHud(false);
      this.goToLevel(0, true);
    });

    window.addEventListener('pointermove', (e) => this._onPointerMove(e), { passive: false });
    window.addEventListener('pointerup', (e) => this._onPointerUp(e));
    window.addEventListener('pointercancel', (e) => this._onPointerUp(e));
  }

  _syncSoundButton(on) {
    this.soundBtn.textContent = on ? '🔊' : '🔇';
    this.soundBtn.classList.toggle('sound-pulse', !on);
    this.soundBtn.setAttribute('aria-label', on ? 'Sesi kapat' : 'Sesi aç');
    const introBtn = $('#introSoundBtn');
    if (introBtn) {
      introBtn.textContent = on ? '🔊 Müzik & Sesler Açık' : '🔇 Sesi & Müziği Aç';
    }
  }

  _getCurrentTotalStars() {
    // Combine live session stars with saved best per level so pill always reflects current progress
    return LEVELS.reduce((sum, _, i) => sum + Math.max(this.starsByLevel[i] || 0, this.progress.stars[i] || 0), 0);
  }

  _renderScoreHud(bump = false) {
    const maxStars = LEVELS.length * 3;
    const total = this._getCurrentTotalStars();
    this.scoreVal.textContent = `${total} / ${maxStars}`;
    if (bump && this.scorePill) {
      this.scorePill.classList.remove('bump');
      void this.scorePill.offsetWidth;
      this.scorePill.classList.add('bump');
    }
  }

  showToast(msg, ms = 2400) {
    this.microToast.textContent = msg;
    this.microToast.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.microToast.classList.remove('show'), ms);
  }

  setWhisper(main, sub = '') {
    this.whisperText.textContent = main;
    this.whisperSub.textContent = sub;
    this.whisperBar.classList.toggle('hidden', !main);
  }

  _setOnlineMode(isOnline) {
    this.onlineMode = isOnline;
    $('#modeOnlineBtn')?.classList.toggle('active', isOnline);
    $('#modeSoloBtn')?.classList.toggle('active', !isOnline);
    this.lobbyOnlineFields?.classList.toggle('hidden', !isOnline);
    skyAudio.play('pickup', { volume: 0.55 });
  }

  _syncOnlineState(extra = {}) {
    if (!this.onlineMode || !this.started) return;
    const lvl = LEVELS[this.currentLevelIdx] || LEVELS[0];
    this.presence.update({
      alt: lvl.altitudeNorm,
      lvl: this.currentLevelIdx,
      stars: this._getCurrentTotalStars(),
      ...extra,
    });
  }

  startGame() {
    if (this.started) return;
    if (this.lobbyRoomInput) {
      this.roomCode = sanitizeRoomCode(this.lobbyRoomInput.value);
      this.lobbyRoomInput.value = this.roomCode;
    }
    const rawName = (this.lobbyNameInput?.value || this.progress.pilotName || '').trim();
    const chosenName = rawName || `Kurye-${Math.floor(10 + Math.random() * 89)}`;
    if (this.onlineMode) {
      this.progress.pilotName = chosenName;
      this.progress.starColor = this.playerColor;
      this.pilotNameInput.value = chosenName;
      this._saveProgress();
    }

    this.started = true;
    this.startTime = Date.now();
    this.totalMistakes = 0;
    this.introLayer.classList.add('gone');
    this.stageWorld.classList.remove('hidden');
    this.hintBtn.style.display = 'inline-flex';
    if (skyAudio.enabled) {
      skyAudio.enable();
      skyAudio.play('whoosh', { volume: 0.55 });
    }
    skyAudio.haptic(15);

    if (this.onlineMode) {
      this._applyStarColorPreview();
      this.liveChip?.classList.remove('hidden');
      if (this.liveChipTxt) this.liveChipTxt.textContent = 'Bağlanıyor...';
      this.presence.connect(
        {
          room: this.roomCode,
          name: chosenName,
          color: this.playerColor,
          alt: 0,
          levelIdx: 0,
          stars: this._getCurrentTotalStars(),
          done: false,
        },
        (status) => {
          if (!this.liveChipTxt) return;
          if (status === 'connected') this.liveChipTxt.textContent = this.roomCode;
          else if (status === 'connecting') this.liveChipTxt.textContent = '...';
          else if (status === 'kicked') this.liveChipTxt.textContent = 'Çıkarıldı';
          else this.liveChipTxt.textContent = 'Çevrimdışı';
        },
        () => {
          // Teacher cleared the room: return cleanly to intro lobby so student can rejoin fresh
          this.started = false;
          this.busy = false;
          this.finaleOverlay?.classList.add('hidden');
          this.stageWorld.classList.add('hidden');
          this.introLayer.classList.remove('gone');
          this.liveChip?.classList.add('hidden');
          this.hintBtn.style.display = 'none';
          this.sky.setAltitude(0, false);
          this.showToast('Oda sıfırlandı — tekrar katılabilirsin ✨', 3200);
        }
      );
    }

    this.goToLevel(0, false);
  }

  _renderAltitudeHud(activeIdx) {
    const lvl = LEVELS[activeIdx];
    this.altValue.textContent = lvl.altitudeLabel;
    document.body.classList.toggle('sky-dark', lvl.darkSky);

    this.altDots.innerHTML = LEVELS.map((l, idx) => {
      const cls = idx === activeIdx ? 'active' : idx < activeIdx || this.progress.stars[idx] > 0 ? 'done' : '';
      return `<span class="alt-dot ${cls}"></span>`;
    }).join('');

    this.altPopover.innerHTML = LEVELS.map((l, idx) => {
      const unlocked = idx <= Math.max(this.progress.unlocked, activeIdx);
      const best = Math.max(this.starsByLevel[idx] || 0, this.progress.stars[idx] || 0);
      const starHtml = [0, 1, 2]
        .map((s) => `<span class="alt-star ${s < best ? 'earned' : 'empty'}">★</span>`)
        .join('');
      return `
        <button type="button" class="alt-pop-item ${idx === activeIdx ? 'current' : ''}" data-jump="${idx}" ${unlocked ? '' : 'disabled'}>
          <span class="alt-pop-title">${idx + 1}. ${l.biomeName}</span>
          <span class="alt-pop-stars" aria-label="${best} / 3 yıldız">${starHtml}</span>
          <span class="alt-pop-m">${l.altitudeLabel}</span>
        </button>
      `;
    }).join('');

    $$('[data-jump]', this.altPopover).forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const target = Number(btn.dataset.jump);
        this.altPopover.classList.add('hidden');
        if (!this.busy && target !== this.currentLevelIdx) {
          this.goToLevel(target, true);
        }
      });
    });
  }

  async goToLevel(idx, animateAscent = true) {
    this.busy = true;
    this.selectedTokenId = null;
    this.dragState = null;
    this.swipeDrag = null;
    this.slotFillMap.clear();
    this.timelineBoard.clear();
    this.levelMistakes = 0;

    const lvl = LEVELS[idx];
    const prevIdx = this.currentLevelIdx;
    this.currentLevelIdx = idx;
    this.subRound = 0;
    this.l2Unlocked = false;
    this.swipeIdx = 0;

    if (lvl.type === 'swipe_sort') {
      this.swipeDeck = shuffleArray(lvl.cards).slice(0, lvl.cardsPerRun || lvl.cards.length);
    }

    if (idx > this.progress.unlocked) {
      this.progress.unlocked = idx;
      this._saveProgress();
    }

    if (animateAscent && this.started) {
      this.stageScene.classList.add('ascending-out');
      this.trayDock.classList.add('empty');
      this.setWhisper('');
      skyAudio.play('ascend', { volume: 0.78 });
      skyAudio.haptic([14, 40, 22]);

      this.sky.setAltitude(lvl.altitudeNorm, false);
      this._renderAltitudeHud(idx);

      this.ascentAlt.textContent = lvl.altitudeLabel;
      this.ascentName.textContent = `${lvl.biomeName} • ${lvl.topic}`;
      this.ascentFlash.classList.add('show');

      await wait(1050);
      this.ascentFlash.classList.remove('show');
      await wait(220);
    } else {
      this.sky.setAltitude(lvl.altitudeNorm, prevIdx === idx);
      this._renderAltitudeHud(idx);
    }

    this.stageScene.classList.remove('ascending-out');
    this._mountLevel(idx);
    this.stageScene.classList.add('ascending-in');
    setTimeout(() => this.stageScene.classList.remove('ascending-in'), 740);
    this.busy = false;
    this._syncOnlineState({ alt: lvl.altitudeNorm, lvl: idx });
  }

  _mountLevel(idx) {
    this.slotFillMap.clear();
    this.selectedTokenId = null;
    const type = LEVELS[idx].type;
    if (type === 'http') this._renderHttpLevel();
    else if (type === 'swipe_sort') this._renderSwipeSortLevel();
    else if (type === 'json_model') this._renderJsonModelLevel();
    else if (type === 'future_stream') this._renderFutureStreamLevel();
    else if (type === 'async_timeline') this._renderAsyncTimelineLevel();
    else if (type === 'storm_shields') this._renderStormShieldsLevel();
    else if (type === 'grand_finale') this._renderGrandFinaleLevel();
  }

  /* ==================== BÖLÜM 1: 0m KAFE TEPESİ (HTTP & REST) ==================== */
  _renderHttpLevel() {
    const lvl = LEVELS[this.currentLevelIdx];
    const round = lvl.rounds[this.subRound];
    this.setWhisper(round.whisper, `${lvl.altitudeLabel} • ${lvl.biomeName} (${this.subRound + 1}/3)`);

    this.stageScene.innerHTML = `
      <div class="l1-stage">
        <div class="island-wrap l1-client" id="l1Client">
          ${ART.cafeIsland}
          <span class="island-caption">Bulut Kafesi • İstemci</span>
        </div>

        <div class="l1-bridge">
          <span class="reply-pill hidden" id="l1ReplyPill"></span>
          <div class="l1-slots">
            ${round.slots
              .map(
                (s) => `
              <div class="drop-slot" data-slot="${s.id}" data-accept="${s.accept}">
                <span class="slot-hint">${s.label}</span>
              </div>`
              )
              .join('')}
          </div>
          <div class="l1-arc-line"></div>
        </div>

        <div class="island-wrap delay-b l1-server" id="l1Server">
          ${ART.serverIsland}
          <span class="island-caption">REST Mutfağı • Sunucu</span>
        </div>
      </div>
    `;

    this._renderTray(shuffleArray(round.tokens));
    this._bindSlotClicks();
  }

  async _onHttpReady() {
    this.busy = true;
    const lvl = LEVELS[this.currentLevelIdx];
    const round = lvl.rounds[this.subRound];
    const clientPt = centerOf($('#l1Client'));
    const serverPt = centerOf($('#l1Server'));
    const replyPill = $('#l1ReplyPill');

    skyAudio.play('whoosh', { volume: 0.72 });
    await new Promise((resolve) => {
      this.sky.launchFlight({
        fromX: clientPt.x,
        fromY: clientPt.y - 24,
        toX: serverPt.x,
        toY: serverPt.y - 24,
        duration: 0.9,
        arcHeight: 80,
        color: round.flight.color,
        label: round.flight.label,
        onArrive: resolve,
      });
    });

    replyPill.textContent = round.flight.reply;
    replyPill.style.background = round.flight.replyColor;
    replyPill.classList.remove('hidden');
    skyAudio.play('cup', { volume: 0.72 });

    await wait(220);
    await new Promise((resolve) => {
      this.sky.launchFlight({
        fromX: serverPt.x,
        fromY: serverPt.y - 24,
        toX: clientPt.x,
        toY: clientPt.y - 24,
        duration: 0.8,
        arcHeight: 62,
        color: round.flight.replyColor,
        label: round.flight.reply,
        onArrive: resolve,
      });
    });

    this.setWhisper(round.successWhisper, 'HTTP & REST ✓');
    skyAudio.haptic([12, 30, 16]);
    await wait(980);

    if (this.subRound < lvl.rounds.length - 1) {
      this.subRound++;
      this.slotFillMap.clear();
      this._renderHttpLevel();
      this.busy = false;
    } else {
      await this._completeLevel(this.currentLevelIdx);
    }
  }

  /* ==================== BÖLÜM 2: 1.400m RÜZGAR GEÇİDİ (SWIPE / FLICK SORTER) ==================== */
  _renderSwipeSortLevel() {
    const lvl = LEVELS[this.currentLevelIdx];
    const card = this.swipeDeck[this.swipeIdx];
    this.trayDock.innerHTML = '';
    this.trayDock.classList.add('empty');
    this.setWhisper(lvl.whisper, `${lvl.altitudeLabel} • ${lvl.biomeName} (${this.swipeIdx + 1}/${this.swipeDeck.length})`);

    this.stageScene.innerHTML = `
      <div class="swipe-stage">
        <div class="swipe-pips">
          ${this.swipeDeck
            .map((_, i) => `<span class="swipe-pip ${i < this.swipeIdx ? 'done' : i === this.swipeIdx ? 'cur' : ''}"></span>`)
            .join('')}
        </div>

        <div class="swipe-arena">
          <button type="button" class="swipe-gate swipe-gate-left island-wrap" id="swipeGateReq" aria-label="Giden İstek (Request)">
            ${ART.requestGate}
            <span class="island-caption">📤 Request (İstek)</span>
          </button>

          <div class="swipe-card-wrap">
            <div class="swipe-envelope" id="swipeEnvelope">
              <span class="swipe-env-stamp">${card.tag}</span>
              <div class="swipe-env-icon">${card.icon}</div>
              <div class="swipe-env-title">${card.title}</div>
              <div class="swipe-env-hint">${card.hint}</div>
            </div>
          </div>

          <button type="button" class="swipe-gate swipe-gate-right island-wrap delay-b" id="swipeGateRes" aria-label="Gelen Yanıt (Response)">
            ${ART.responseGate}
            <span class="island-caption">📥 Response (Yanıt)</span>
          </button>
        </div>

        <div class="swipe-arrows-hint">
          <button type="button" class="swipe-quick-btn req" id="btnQuickReq">← İstek</button>
          <button type="button" class="swipe-quick-btn res" id="btnQuickRes">Yanıt →</button>
        </div>
      </div>
    `;

    const envEl = $('#swipeEnvelope');
    const gateReq = $('#swipeGateReq');
    const gateRes = $('#swipeGateRes');

    gateReq.addEventListener('click', () => this._resolveSwipeChoice('request'));
    gateRes.addEventListener('click', () => this._resolveSwipeChoice('response'));
    $('#btnQuickReq').addEventListener('click', () => this._resolveSwipeChoice('request'));
    $('#btnQuickRes').addEventListener('click', () => this._resolveSwipeChoice('response'));

    envEl.addEventListener('pointerdown', (e) => {
      if (this.busy) return;
      if (e.button && e.button !== 0) return;
      envEl.setPointerCapture?.(e.pointerId);
      envEl.classList.add('dragging');
      skyAudio.play('pickup', { volume: 0.6 });
      this.swipeDrag = {
        pointerId: e.pointerId,
        el: envEl,
        startX: e.clientX,
        startY: e.clientY,
        dx: 0,
        dy: 0,
      };
    });
  }

  async _resolveSwipeChoice(chosenSide) {
    if (this.busy) return;
    const card = this.swipeDeck[this.swipeIdx];
    const envEl = $('#swipeEnvelope');
    const gateReq = $('#swipeGateReq');
    const gateRes = $('#swipeGateRes');
    if (!envEl) return;

    if (chosenSide === card.side) {
      this.busy = true;
      const fromPt = centerOf(envEl);
      const targetGate = chosenSide === 'request' ? gateReq : gateRes;
      const toPt = centerOf(targetGate);
      const color = chosenSide === 'request' ? '#3b82f6' : '#10b981';

      envEl.classList.remove('dragging');
      envEl.style.transform = `translate3d(${chosenSide === 'request' ? -150 : 150}px, -45px, 0) rotate(${chosenSide === 'request' ? -22 : 22}deg) scale(0.55)`;
      envEl.style.opacity = '0';

      skyAudio.play('whoosh', { volume: 0.72, rate: chosenSide === 'request' ? 1.05 : 0.96 });
      skyAudio.haptic(14);

      await new Promise((resolve) => {
        this.sky.launchFlight({
          fromX: fromPt.x,
          fromY: fromPt.y,
          toX: toPt.x,
          toY: toPt.y - 14,
          duration: 0.5,
          arcHeight: 46,
          color,
          label: card.title,
          onArrive: resolve,
        });
      });

      skyAudio.play('snap', { volume: 0.74, rate: 0.94 + this.swipeIdx * 0.08 });

      if (this.swipeIdx < this.swipeDeck.length - 1) {
        this.swipeIdx++;
        this._renderSwipeSortLevel();
        this.busy = false;
      } else {
        this.setWhisper('Tüm istek ve yanıt paketleri doğru kapıya ulaştı! ✨', 'Request & Response ✓');
        await wait(620);
        await this._completeLevel(this.currentLevelIdx);
      }
    } else {
      this.levelMistakes++;
      this.totalMistakes++;
      envEl.classList.remove('dragging', 'lean-left', 'lean-right');
      envEl.style.transform = `translate3d(${chosenSide === 'request' ? -32 : 32}px, 0, 0) rotate(${chosenSide === 'request' ? -6 : 6}deg)`;
      skyAudio.play('wrong', { volume: 0.65 });
      skyAudio.haptic([22, 28, 16]);
      this.sky.triggerShake(4);

      const explain =
        card.side === 'request'
          ? `${card.tag} istemciden giden İstek (Request) parçasıdır → sola savur!`
          : `${card.tag} sunucudan dönen Yanıt (Response) parçasıdır → sağa savur!`;
      this.showToast(explain, 2500);

      setTimeout(() => {
        if (envEl) envEl.style.transform = '';
      }, 170);
    }
  }

  /* ==================== BÖLÜM 3: 3.400m ALTIN BULUTLAR (JSON & MODEL) ==================== */
  _renderJsonModelLevel() {
    const lvl = LEVELS[this.currentLevelIdx];
    if (!this.l2Unlocked) {
      this.setWhisper('Mühürlü JSON kargosu geldi — doğru fonksiyonla kutuyu aç', `${lvl.altitudeLabel} • ${lvl.biomeName}`);
      this.stageScene.innerHTML = `
        <div class="l2-stage">
          <div class="island-wrap l2-crate-wrap" id="l2Crate">
            ${ART.jsonCrate}
            <div class="l2-raw-pill">${lvl.rawJson}</div>
          </div>
          <div class="drop-slot" data-slot="unlock" data-accept="jsonDecode" style="min-width:152px;">
            <span class="slot-hint">Kilit Yuvası</span>
          </div>
        </div>
      `;
      this._renderTray(shuffleArray([lvl.unlockToken, ...lvl.unlockDecoys]));
    } else {
      this.setWhisper('Geçerli ve doğru tipteki değerleri Kahve.fromJson kalıbına oturt', `${lvl.altitudeLabel} • Tip Güvenli Model`);
      this.stageScene.innerHTML = `
        <div class="l2-stage" id="l2MoldRoot">
          <div class="l2-raw-pill" style="margin-top:0;">Kahve.fromJson(Map&lt;String, dynamic&gt;)</div>
          <div class="l2-mold-grid">
            ${lvl.slots
              .map(
                (s) => `
              <div class="drop-slot" data-slot="${s.id}" data-accept="${s.accept}" style="min-width:118px;">
                <span class="slot-hint">${s.label}</span>
              </div>`
              )
              .join('')}
          </div>
        </div>
      `;
      this._renderTray(shuffleArray(lvl.tokens));
    }
    this._bindSlotClicks();
  }

  async _onJsonUnlock() {
    this.busy = true;
    const pt = centerOf($('#l2Crate'));
    skyAudio.play('unlock', { volume: 0.8 });
    skyAudio.haptic([16, 30, 22]);
    this.sky.spawnBurst(pt.x, pt.y, {
      count: 28,
      colors: ['#ffd166', '#fff8dc', '#ff9f5a', '#6ef2d6'],
      speed: 165,
      shape: 'petal',
    });
    await wait(640);
    this.l2Unlocked = true;
    this.slotFillMap.clear();
    this._renderJsonModelLevel();
    this.busy = false;
  }

  async _onJsonComplete() {
    this.busy = true;
    const root = $('#l2MoldRoot');
    const pt = centerOf(root);
    skyAudio.play('cup', { volume: 0.82 });
    this.sky.spawnBurst(pt.x, pt.y, {
      count: 26,
      colors: ['#ffe082', '#ffffff', '#ff8c61'],
      speed: 155,
      shape: 'petal',
    });
    this.setWhisper('Tertemiz Kahve("Latte", 95) nesnesi hazır! ☕', 'Model Sınıfı ✓');
    this.trayDock.classList.add('empty');
    root.innerHTML = `<div class="l2-cup-reward">${ART.latteCup}</div>`;
    await wait(1350);
    await this._completeLevel(this.currentLevelIdx);
  }

  /* ==================== BÖLÜM 4: 7.200m BULUT DENİZİ ÜSTÜ (BLIND COLORS, NO HINTS) ==================== */
  _renderFutureStreamLevel() {
    const lvl = LEVELS[this.currentLevelIdx];
    this.setWhisper(lvl.whisper, `${lvl.altitudeLabel} • ${lvl.biomeName}`);

    const fSlots = lvl.slots.filter((s) => s.side === 'future');
    const sSlots = lvl.slots.filter((s) => s.side === 'stream');

    this.stageScene.innerHTML = `
      <div class="l3-stage">
        <div class="l3-pavilion" id="l3Future">
          <div class="island-wrap l3-art">
            ${ART.futurePavilion}
            <span class="island-caption">Future</span>
          </div>
          <div class="l3-live-badge" id="l3FutureBadge">bekliyor...</div>
          <div class="l3-slots">
            ${fSlots
              .map(
                (s) => `
              <div class="drop-slot" data-slot="${s.id}" data-accept="${s.accept}">
                <span class="slot-hint">${s.label}</span>
              </div>`
              )
              .join('')}
          </div>
        </div>

        <div class="l3-pavilion" id="l3Stream">
          <div class="island-wrap delay-b l3-art">
            ${ART.streamPavilion}
            <span class="island-caption">Stream</span>
          </div>
          <div class="l3-live-badge" id="l3StreamBadge">bekliyor...</div>
          <div class="l3-slots">
            ${sSlots
              .map(
                (s) => `
              <div class="drop-slot" data-slot="${s.id}" data-accept="${s.accept}">
                <span class="slot-hint">${s.label}</span>
              </div>`
              )
              .join('')}
          </div>
        </div>
      </div>
    `;

    // Assign completely randomized colors so color gives ZERO clue!
    const colors = shuffleArray(lvl.colorPool || ['#f97316', '#3b82f6', '#a855f7', '#10b981', '#ec4899', '#eab308', '#06b6d4']);
    const blindTokens = shuffleArray(lvl.tokens).map((tok, i) => ({
      ...tok,
      color: colors[i % colors.length],
    }));

    this._renderTray(blindTokens);
    this._bindSlotClicks();
  }

  async _onFutureStreamComplete() {
    this.busy = true;
    this.trayDock.classList.add('empty');
    const lvl = LEVELS[this.currentLevelIdx];
    const fBadge = $('#l3FutureBadge');
    const sBadge = $('#l3StreamBadge');
    const fPt = centerOf($('#l3Future'));
    const sPt = centerOf($('#l3Stream'));
    const balloon = $('.future-balloon');

    this.setWhisper('Future 1 kez tamamlanır — Stream canlı akmaya devam eder!', 'waiting → done / active');

    fBadge.textContent = 'waiting → done ☕';
    fBadge.classList.add('future-done');
    if (balloon) balloon.classList.add('risen');
    skyAudio.play('cup', { volume: 0.72 });
    this.sky.spawnBurst(fPt.x, fPt.y - 35, { count: 18, colors: ['#ff9e70', '#ffe4b5', '#fff'], speed: 120 });

    for (let i = 0; i < lvl.streamSteps.length; i++) {
      await wait(580);
      sBadge.textContent = lvl.streamSteps[i];
      sBadge.classList.add('active');
      skyAudio.play('snap', { rate: 1.0 + i * 0.14, volume: 0.75 });
      this.sky.launchFlight({
        fromX: sPt.x - 45,
        fromY: sPt.y + 30,
        toX: sPt.x + 25,
        toY: sPt.y - 52,
        duration: 0.52,
        arcHeight: 28,
        color: '#38f2d0',
      });
    }

    await wait(960);
    await this._completeLevel(this.currentLevelIdx);
  }

  /* ==================== YENİ BÖLÜM 5: 11.500m ASENKRON KULE (2×4 TIMELINE PLANNER) ==================== */
  _renderAsyncTimelineLevel() {
    const lvl = LEVELS[this.currentLevelIdx];
    this.timelineBoard.clear();
    this.setWhisper(lvl.whisper, `${lvl.altitudeLabel} • ${lvl.biomeName}`);

    this.stageScene.innerHTML = `
      <div class="tl-stage">
        <div class="tl-rules">
          <span class="tl-rule-chip">🌐 Ağ / Veri → Arka Plan</span>
          <span class="tl-rule-chip">📱 Widget → Ekran (UI)</span>
          <span class="tl-rule-chip">⏱ İstek → Aç → Model → Kart</span>
        </div>

        <div class="tl-board" id="tlBoard">
          <div class="tl-cols-head">
            <span></span>
            <span class="tl-col-lbl" data-col-head="0">T1</span>
            <span class="tl-col-lbl" data-col-head="1">T2</span>
            <span class="tl-col-lbl" data-col-head="2">T3</span>
            <span class="tl-col-lbl" data-col-head="3">T4</span>
          </div>

          <div class="tl-row">
            <div class="tl-lane-tag ui"><span>📱</span><span>Ekran<br/>(UI)</span></div>
            ${[0, 1, 2, 3].map((c) => `<div class="tl-cell" data-tl-cell="ui-${c}" data-track="ui" data-col="${c}"></div>`).join('')}
          </div>

          <div class="tl-row">
            <div class="tl-lane-tag bg"><span>⚡</span><span>Arka<br/>Plan</span></div>
            ${[0, 1, 2, 3].map((c) => `<div class="tl-cell" data-tl-cell="bg-${c}" data-track="bg" data-col="${c}"></div>`).join('')}
          </div>
        </div>

        <div class="tl-actions">
          <button type="button" class="tl-reset-btn" id="tlResetBtn">↺ Temizle</button>
          <button type="button" class="tl-run-btn" id="tlRunBtn">▶ Çalıştır</button>
        </div>
      </div>
    `;

    this._renderTray(shuffleArray(lvl.tasks));

    // Tap cell to place selected task OR tap filled cell to return it to tray (free rethinking!)
    $$('.tl-cell', this.stageScene).forEach((cell) => {
      cell.addEventListener('click', () => {
        if (this.busy) return;
        const key = cell.dataset.tlCell;

        if (this.selectedTokenId) {
          const tok = this.activeTokens.get(this.selectedTokenId);
          const srcEl = $(`.token-tile[data-token-id="${CSS.escape(this.selectedTokenId)}"]`, this.trayDock);
          this._clearSelection();
          if (tok) this._placeTimelineTask(tok, cell, srcEl);
          return;
        }

        // Pull back placed task to tray so player can freely experiment!
        if (this.timelineBoard.has(key)) {
          const old = this.timelineBoard.get(key);
          this.timelineBoard.delete(key);
          this._updateTimelineCellDom(cell, null);
          const btn = $(`.token-tile[data-token-id="${CSS.escape(old.id)}"]`, this.trayDock);
          if (btn) btn.classList.remove('used');
          skyAudio.play('pickup', { rate: 0.9, volume: 0.55 });
        }
      });
    });

    $('#tlResetBtn').addEventListener('click', () => {
      if (this.busy) return;
      this.timelineBoard.clear();
      $$('.tl-cell', this.stageScene).forEach((c) => this._updateTimelineCellDom(c, null));
      $$('.token-tile', this.trayDock).forEach((b) => b.classList.remove('used'));
      this._clearSelection();
      skyAudio.play('whoosh', { rate: 1.2, volume: 0.45 });
    });

    $('#tlRunBtn').addEventListener('click', () => this._runAsyncTimelineSimulation());
  }

  _placeTimelineTask(tok, cell, srcEl) {
    const key = cell.dataset.tlCell;
    // If cell already occupied, swap the previous task back into the tray
    if (this.timelineBoard.has(key)) {
      const prev = this.timelineBoard.get(key);
      const prevBtn = $(`.token-tile[data-token-id="${CSS.escape(prev.id)}"]`, this.trayDock);
      if (prevBtn) prevBtn.classList.remove('used');
    }

    this.timelineBoard.set(key, tok);
    this._updateTimelineCellDom(cell, tok);
    if (srcEl) srcEl.classList.add('used');

    const pt = centerOf(cell);
    skyAudio.play('snap', { volume: 0.72 });
    skyAudio.haptic(10);
    this.sky.spawnBurst(pt.x, pt.y, { count: 9, colors: [tok.color, '#ffffff'], speed: 78 });
  }

  _updateTimelineCellDom(cell, tok) {
    cell.classList.remove('ok', 'err', 'scanning');
    if (!tok) {
      cell.classList.remove('filled');
      cell.style.removeProperty('--tok-bg');
      cell.innerHTML = '';
      return;
    }
    cell.classList.add('filled');
    cell.style.setProperty('--tok-bg', tok.color);
    cell.innerHTML = `<span class="tl-cell-icon">${tok.icon}</span><span class="tl-cell-lbl">${tok.short || tok.label}</span>`;
  }

  async _runAsyncTimelineSimulation() {
    if (this.busy) return;
    this.busy = true;
    const boardEl = $('#tlBoard');
    $$('.tl-cell', this.stageScene).forEach((c) => c.classList.remove('ok', 'err', 'scanning'));

    // Build lookup map taskId -> { track, col, cell }
    const placed = new Map();
    let baitError = null;
    for (const [key, tok] of this.timelineBoard.entries()) {
      const [track, colStr] = key.split('-');
      const col = Number(colStr);
      const cell = $(`[data-tl-cell="${key}"]`, this.stageScene);
      placed.set(tok.id, { track, col, cell, tok });
      if (tok.isBait && !baitError) {
        baitError = { cell, msg: tok.baitMsg || 'Sahte blok akışı kilitliyor!' };
      }
    }

    // Animated playhead sweep across T1 -> T2 -> T3 -> T4!
    for (let c = 0; c < 4; c++) {
      const head = $(`[data-col-head="${c}"]`, this.stageScene);
      head?.classList.add('scanning');
      $$(`[data-col="${c}"]`, this.stageScene).forEach((el) => el.classList.add('scanning'));
      skyAudio.play('pickup', { rate: 0.92 + c * 0.14, volume: 0.55 });
      await wait(240);
      head?.classList.remove('scanning');
      $$(`[data-col="${c}"]`, this.stageScene).forEach((el) => el.classList.remove('scanning'));
    }

    // Diagnose rules in clear educational order
    const fail = async (cell, msg, freezeBoard = false) => {
      this.levelMistakes++;
      this.totalMistakes++;
      if (cell) cell.classList.add('err');
      if (freezeBoard) {
        boardEl.classList.remove('frozen-flash');
        void boardEl.offsetWidth;
        boardEl.classList.add('frozen-flash');
      }
      skyAudio.play('wrong', { volume: 0.72 });
      skyAudio.haptic([24, 30, 18]);
      this.sky.triggerShake(5);
      this.showToast(msg, 3000);
      this.busy = false;
    };

    if (baitError) {
      return fail(baitError.cell, baitError.msg, true);
    }

    const req = [
      { id: 'http_get', name: 'http.get()' },
      { id: 'decode', name: 'jsonDecode()' },
      { id: 'from_json', name: 'fromJson()' },
      { id: 'spinner', name: 'Yükleme Çarkı' },
      { id: 'draw_card', name: 'Kahve Kartı' },
    ];

    const missing = req.filter((r) => !placed.has(r.id));
    if (missing.length > 0) {
      return fail(null, `Eksik görev: ${missing.map((m) => m.name).join(', ')}`, false);
    }

    const http = placed.get('http_get');
    const dec = placed.get('decode');
    const model = placed.get('from_json');
    const spin = placed.get('spinner');
    const card = placed.get('draw_card');

    // Track rules
    if (http.track === 'ui') {
      return fail(http.cell, 'Ekran Dondu! 🥶 http.get() Arka Plan şeridine konmalı.', true);
    }
    if (dec.track === 'ui') {
      return fail(dec.cell, 'Ağır JSON çözme işi Arka Plan şeridinde çalışmalı!', true);
    }
    if (model.track === 'ui') {
      return fail(model.cell, 'Model dönüştürme (fromJson) Arka Plan şeridinde olmalı!', false);
    }
    if (spin.track !== 'ui') {
      return fail(spin.cell, 'Yükleme Çarkı bir widget’tır — Ekran (UI) şeridine koy!', false);
    }
    if (card.track !== 'ui') {
      return fail(card.cell, 'Kahve Kartı ekranda çizilir — Ekran (UI) şeridine koy!', false);
    }

    // Causal order rules
    if (!(http.col < dec.col)) {
      return fail(dec.cell, 'Sıra hatası! jsonDecode(), http.get() bittikten sonra çalışmalı.', false);
    }
    if (!(dec.col < model.col)) {
      return fail(model.cell, 'Sıra hatası! fromJson(), jsonDecode()’dan sonra çalışmalı.', false);
    }
    if (!(model.col < card.col)) {
      return fail(card.cell, 'Sıra hatası! Kahve Kartı, fromJson() hazır olduktan sonra çizilir.', false);
    }
    if (!(spin.col < card.col)) {
      return fail(spin.cell, 'Yükleme Çarkı, Kahve Kartı çizilmeden ÖNCE dönmelidir!', false);
    }

    // ALL CHECKS PASSED — silky 60 FPS async pipeline celebration!
    [http, dec, model, spin, card].forEach((p) => p.cell.classList.add('ok'));
    this.setWhisper('Ekran hiç donmadan 60 FPS aktı! ✨', 'Event Loop & Async/Await ✓');
    skyAudio.play('unlock', { volume: 0.85 });
    skyAudio.haptic([16, 30, 24]);

    const chain = [http.cell, dec.cell, model.cell, card.cell].map((c) => centerOf(c));
    for (let i = 0; i < chain.length - 1; i++) {
      await new Promise((resolve) => {
        this.sky.launchFlight({
          fromX: chain[i].x,
          fromY: chain[i].y,
          toX: chain[i + 1].x,
          toY: chain[i + 1].y,
          duration: 0.34,
          arcHeight: 24,
          color: '#34d399',
          onArrive: resolve,
        });
      });
    }

    await wait(850);
    await this._completeLevel(this.currentLevelIdx);
  }

  /* ==================== BÖLÜM 6: 17.500m FIRTINA STRATOSFERİ (STORM SHIELDS) ==================== */
  _renderStormShieldsLevel() {
    const lvl = LEVELS[this.currentLevelIdx];
    const round = lvl.rounds[this.subRound];
    this.setWhisper(round.whisper, `${lvl.altitudeLabel} • ${lvl.biomeName} (${this.subRound + 1}/3)`);
    this.sky.triggerLightning();

    this.stageScene.innerHTML = `
      <div class="l4-stage">
        <div class="l4-hazard-pill" id="l4Hazard">${round.hazardBadge}</div>
        <div class="island-wrap l4-fortress-wrap" id="l4Fortress">
          ${ART.stormFortress}
        </div>
        <div class="drop-slot l4-shield-slot" data-slot="shield" data-accept="${round.accept}">
          <span class="slot-hint">Kalkan Yuvası</span>
        </div>
        <div class="l4-retry-strip" id="l4RetryStrip"></div>
      </div>
    `;

    this._renderTray(shuffleArray(lvl.tokens));
    this._bindSlotClicks();
  }

  async _onStormShieldSolved() {
    this.busy = true;
    const lvl = LEVELS[this.currentLevelIdx];
    const round = lvl.rounds[this.subRound];
    const pt = centerOf($('#l4Fortress'));
    const hazard = $('#l4Hazard');
    const strip = $('#l4RetryStrip');

    skyAudio.play('shield', { volume: 0.85 });
    skyAudio.haptic([18, 28, 24]);
    this.sky.triggerShieldWave(pt.x, pt.y, round.shieldColor);
    this.sky.spawnBurst(pt.x, pt.y, {
      count: 24,
      colors: [round.shieldColor, '#ffffff', '#bae6fd'],
      speed: 145,
    });

    hazard.style.background = 'rgba(16, 185, 129, 0.34)';
    hazard.style.borderColor = '#6ee7b7';
    hazard.textContent = '✓ Kalkan Aktif';

    if (round.showRetryArc) {
      const tries = [
        { txt: '1. Timeout', cls: 'fail' },
        { txt: '2. 503', cls: 'fail' },
        { txt: '3. 200 OK ✓', cls: 'ok' },
      ];
      for (let i = 0; i < tries.length; i++) {
        const span = document.createElement('span');
        span.className = `l4-try-dot ${tries[i].cls}`;
        span.textContent = tries[i].txt;
        strip.appendChild(span);
        skyAudio.play(i === 2 ? 'cup' : 'pickup', { rate: 0.95 + i * 0.14 });
        await wait(440);
      }
    }

    this.setWhisper(round.successWhisper, 'Dayanıklı Ağ ✓');
    await wait(1000);

    if (this.subRound < lvl.rounds.length - 1) {
      this.subRound++;
      this.slotFillMap.clear();
      this._renderStormShieldsLevel();
      this.busy = false;
    } else {
      await this._completeLevel(this.currentLevelIdx);
    }
  }

  /* ==================== BÖLÜM 7: 28.000m STRATOSFERİN EŞİĞİ (BÜYÜK FİNAL) ==================== */
  _renderGrandFinaleLevel() {
    const lvl = LEVELS[this.currentLevelIdx];
    this.setWhisper(lvl.whisper, `${lvl.altitudeLabel} • ${lvl.biomeName}`);

    const arcOffsets = [16, -6, -22, -6, 16];
    this.stageScene.innerHTML = `
      <div class="l5-stage">
        <svg class="l5-constellation" viewBox="0 0 600 180" preserveAspectRatio="none" aria-hidden="true">
          <path d="M55,126 Q180,74 300,66 Q420,74 545,126" fill="none" stroke="rgba(134,245,220,0.65)" stroke-width="2" stroke-dasharray="6 8" stroke-linecap="round"/>
        </svg>
        <div class="l5-archipelago">
          ${lvl.slots
            .map(
              (s, i) => `
            <div class="l5-node" id="l5Node${i}" style="--arc-y:${arcOffsets[i]}px;">
              <div class="drop-slot" data-slot="${s.id}" data-accept="${s.accept}">
                <span class="slot-hint">${s.num}. ${s.title}</span>
              </div>
              <div class="island-wrap l5-pedestal-art ${i % 2 ? 'delay-b' : ''}">
                ${ART.pedestalIsland(s.num, s.color)}
              </div>
            </div>`
            )
            .join('')}
        </div>
      </div>
    `;

    this._renderTray(shuffleArray(lvl.tokens));
    this._bindSlotClicks();
  }

  async _onGrandFinaleComplete() {
    this.busy = true;
    const lvl = LEVELS[this.currentLevelIdx];
    this.trayDock.classList.add('empty');
    this.setWhisper('Uçtan uca Flutter akışı ateşlendi! ✨', '28.000 m • Stratosferin Eşiği');

    const nodes = lvl.slots.map((_, i) => centerOf($(`#l5Node${i}`)));
    for (let i = 0; i < nodes.length - 1; i++) {
      skyAudio.play('snap', { rate: 0.92 + i * 0.14, volume: 0.78 });
      await new Promise((resolve) => {
        this.sky.launchFlight({
          fromX: nodes[i].x,
          fromY: nodes[i].y - 12,
          toX: nodes[i + 1].x,
          toY: nodes[i + 1].y - 12,
          duration: 0.44,
          arcHeight: 42,
          color: lvl.slots[i].color,
          onArrive: resolve,
        });
      });
    }

    const lastPt = nodes[nodes.length - 1];
    skyAudio.duck(1800);
    skyAudio.play('victory', { volume: 0.9 });
    skyAudio.haptic([18, 40, 18, 40, 35]);

    this.sky.spawnBurst(lastPt.x, lastPt.y - 20, {
      count: 42,
      colors: ['#78f5d4', '#ffd166', '#ff8c69', '#c4a1ff', '#ffffff'],
      speed: 210,
      shape: 'petal',
    });

    await this._recordStars(this.currentLevelIdx);
    await wait(1350);
    this._openFinalePassport();
    this.busy = false;
  }

  _showScoreDelta(gained) {
    if (!this.scoreDelta) return;
    this.scoreDelta.textContent = `⭐ +${gained}`;
    this.scoreDelta.classList.toggle('zero', gained === 0);
    this.scoreDelta.classList.remove('show');
    void this.scoreDelta.offsetWidth;
    this.scoreDelta.classList.add('show');
    clearTimeout(this.scoreDeltaTimer);
    this.scoreDeltaTimer = setTimeout(() => {
      this.scoreDelta.classList.remove('show');
    }, 5000);
  }

  /* ==================== LEVEL COMPLETION, LIVE SCORE & PASSPORT ==================== */
  async _recordStars(idx) {
    const prevBest = Math.max(this.starsByLevel[idx] || 0, this.progress.stars[idx] || 0);
    const earned = this.levelMistakes === 0 ? 3 : this.levelMistakes <= 2 ? 2 : 1;
    const newBest = Math.max(prevBest, earned);
    const gained = Math.max(0, newBest - prevBest);

    this.starsByLevel[idx] = earned;
    this.progress.stars[idx] = newBest;
    this.progress.unlocked = Math.max(this.progress.unlocked, Math.min(LEVELS.length - 1, idx + 1));
    this._saveProgress();
    this._renderAltitudeHud(idx);
    this._renderScoreHud(gained > 0);
    this._showScoreDelta(gained);
    this._syncOnlineState({
      stars: this._getCurrentTotalStars(),
      done: idx === LEVELS.length - 1,
    });
  }

  async _completeLevel(idx) {
    await this._recordStars(idx);
    skyAudio.play('victory', { volume: 0.72 });
    const cx = window.innerWidth / 2;
    const cy = window.innerHeight * 0.42;
    this.sky.spawnBurst(cx, cy, {
      count: 30,
      colors: ['#ffd166', '#78f5d4', '#ff8566', '#ffffff'],
      speed: 180,
      shape: 'petal',
    });
    await wait(700);
    if (idx < LEVELS.length - 1) {
      await this.goToLevel(idx + 1, true);
    }
  }

  _openFinalePassport() {
    this._refreshPassport();
    this.finaleOverlay.classList.remove('hidden');
  }

  _refreshPassport() {
    const maxStars = LEVELS.length * 3;
    const totalStars = this._getCurrentTotalStars();
    const elapsedMs = Math.max(15000, Date.now() - (this.startTime || Date.now() - 90000));
    this.currentCode = renderPassportCanvas(this.passportCanvas, {
      name: this.pilotNameInput.value || this.progress.pilotName || 'Gökyüzü Kuryesi',
      stars: Math.min(maxStars, Math.max(LEVELS.length, totalStars)),
      maxStars,
      elapsedMs,
      mistakes: this.totalMistakes,
    });
  }

  /* ==================== TRAY & INSTANT-SPAWN 2.5D DRAG-AND-DROP ==================== */
  _renderTray(tokens) {
    this.activeTokens.clear();
    this.trayDock.innerHTML = '';
    this.trayDock.classList.remove('empty');
    tokens.forEach((tok) => {
      this.activeTokens.set(tok.id, tok);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'token-tile';
      btn.dataset.tokenId = tok.id;
      btn.style.setProperty('--tok-bg', tok.color || '#64748b');
      btn.innerHTML = `
        <span class="tok-icon">${tok.icon || '◆'}</span>
        <span class="tok-texts">
          <span class="tok-main">${tok.label}</span>
          ${tok.sub ? `<span class="tok-sub">${tok.sub}</span>` : ''}
        </span>
      `;
      btn.addEventListener('pointerdown', (e) => this._onTokenPointerDown(e, tok, btn));
      this.trayDock.appendChild(btn);
    });
  }

  _bindSlotClicks() {
    $$('.drop-slot', this.stageScene).forEach((slotEl) => {
      slotEl.addEventListener('click', () => {
        if (this.busy || !this.selectedTokenId || slotEl.classList.contains('filled')) return;
        const tok = this.activeTokens.get(this.selectedTokenId);
        const srcEl = $(`.token-tile[data-token-id="${CSS.escape(this.selectedTokenId)}"]`, this.trayDock);
        if (tok) {
          this._clearSelection();
          this._tryPlaceToken(tok, slotEl, srcEl);
        }
      });
    });
  }

  _clearSelection() {
    this.selectedTokenId = null;
    $$('.token-tile.selected', this.trayDock).forEach((el) => el.classList.remove('selected'));
  }

  _onTokenPointerDown(e, tok, el) {
    if (this.busy || el.classList.contains('used')) return;
    if (e.button && e.button !== 0) return;

    const rect = el.getBoundingClientRect();
    this.dragState = {
      pointerId: e.pointerId,
      tok,
      srcEl: el,
      startX: e.clientX,
      startY: e.clientY,
      grabX: e.clientX - rect.left,
      grabY: e.clientY - rect.top,
      width: rect.width,
      height: rect.height,
      dragging: false,
      ghost: null,
      hoveredSlot: null,
    };
  }

  _onPointerMove(e) {
    if (this.swipeDrag && e.pointerId === this.swipeDrag.pointerId) {
      e.preventDefault();
      const sd = this.swipeDrag;
      sd.dx = e.clientX - sd.startX;
      sd.dy = (e.clientY - sd.startY) * 0.28;
      const rot = clampNum(sd.dx * 0.14, -20, 20);
      sd.el.style.transform = `translate3d(${sd.dx}px, ${sd.dy}px, 0) rotate(${rot}deg)`;

      const leanLeft = sd.dx < -35;
      const leanRight = sd.dx > 35;
      sd.el.classList.toggle('lean-left', leanLeft);
      sd.el.classList.toggle('lean-right', leanRight);
      $('#swipeGateReq')?.classList.toggle('glow-left', leanLeft);
      $('#swipeGateRes')?.classList.toggle('glow-right', leanRight);

      this.sky.addDragTrailPoint(e.clientX, e.clientY, leanLeft ? '#60a5fa' : leanRight ? '#34d399' : '#fff7e6');
      return;
    }

    const ds = this.dragState;
    if (!ds || e.pointerId !== ds.pointerId) return;
    const dx = e.clientX - ds.startX;
    const dy = e.clientY - ds.startY;

    if (!ds.dragging && Math.hypot(dx, dy) > 5) {
      ds.dragging = true;
      this._clearSelection();
      skyAudio.play('pickup', { volume: 0.65 });
      skyAudio.haptic(8);

      const ghost = ds.srcEl.cloneNode(true);
      ghost.classList.add('drag-ghost');
      ghost.style.width = `${ds.width}px`;
      ghost.style.height = `${ds.height}px`;
      const gx = e.clientX - ds.grabX;
      const gy = e.clientY - ds.grabY;
      ghost.style.transform = `translate3d(${gx}px, ${gy}px, 0) scale(1.07)`;
      document.body.appendChild(ghost);
      ds.ghost = ghost;
      ds.srcEl.classList.add('dragging-source');
    }

    if (ds.dragging) {
      e.preventDefault();
      const vx = clampNum((e.movementX || 0) * 0.85, -13, 13);
      const gx = e.clientX - ds.grabX;
      const gy = e.clientY - ds.grabY;
      ds.ghost.style.transform = `translate3d(${gx}px, ${gy}px, 0) scale(1.07) rotate(${vx}deg)`;

      this.sky.addDragTrailPoint(e.clientX, e.clientY, ds.tok.color || '#ffffff');
      this.sky.setTiltImpulse(
        (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 1.4,
        (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 1.2
      );

      const nearest = this._findMagneticTarget(e.clientX, e.clientY);
      if (ds.hoveredSlot && ds.hoveredSlot !== nearest) ds.hoveredSlot.classList.remove('magnet');
      ds.hoveredSlot = nearest;
      if (nearest) nearest.classList.add('magnet');
    }
  }

  _onPointerUp(e) {
    if (this.swipeDrag && e.pointerId === this.swipeDrag.pointerId) {
      const sd = this.swipeDrag;
      this.swipeDrag = null;
      this.sky.clearDragTrail();
      $('#swipeGateReq')?.classList.remove('glow-left');
      $('#swipeGateRes')?.classList.remove('glow-right');

      if (sd.dx < -54) {
        this._resolveSwipeChoice('request');
      } else if (sd.dx > 54) {
        this._resolveSwipeChoice('response');
      } else {
        sd.el.classList.remove('dragging', 'lean-left', 'lean-right');
        sd.el.style.transform = '';
      }
      return;
    }

    const ds = this.dragState;
    if (!ds || e.pointerId !== ds.pointerId) return;
    this.dragState = null;
    this.sky.clearDragTrail();

    if (ds.dragging) {
      if (ds.ghost) ds.ghost.remove();
      ds.srcEl.classList.remove('dragging-source');
      if (ds.hoveredSlot) {
        ds.hoveredSlot.classList.remove('magnet');
        if (ds.hoveredSlot.classList.contains('tl-cell')) {
          this._placeTimelineTask(ds.tok, ds.hoveredSlot, ds.srcEl);
        } else {
          this._tryPlaceToken(ds.tok, ds.hoveredSlot, ds.srcEl);
        }
      }
    } else {
      if (this.selectedTokenId === ds.tok.id) {
        this._clearSelection();
      } else {
        this._clearSelection();
        this.selectedTokenId = ds.tok.id;
        ds.srcEl.classList.add('selected');
        skyAudio.play('pickup', { volume: 0.65 });
        skyAudio.haptic(8);

        if (LEVELS[this.currentLevelIdx].type !== 'async_timeline') {
          const openSlots = $$('.drop-slot:not(.filled)', this.stageScene);
          if (openSlots.length === 1) {
            this._clearSelection();
            this._tryPlaceToken(ds.tok, openSlots[0], ds.srcEl);
          }
        }
      }
    }
  }

  _findMagneticTarget(x, y) {
    const isTimeline = LEVELS[this.currentLevelIdx].type === 'async_timeline';
    const sel = isTimeline ? '.tl-cell' : '.drop-slot:not(.filled)';
    const pad = isTimeline ? 14 : 34;
    let best = null;
    let bestDist = Infinity;
    $$(sel, this.stageScene).forEach((el) => {
      const r = el.getBoundingClientRect();
      if (x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad) {
        const d = Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2));
        if (d < bestDist) {
          bestDist = d;
          best = el;
        }
      }
    });
    return best;
  }

  _tryPlaceToken(tok, slotEl, srcEl) {
    if (this.busy) return;
    const expected = slotEl.dataset.accept;

    if (tok.id === expected) {
      slotEl.classList.add('filled');
      slotEl.style.setProperty('--slot-color', tok.color);
      slotEl.innerHTML = `<span class="slot-val"><span>${tok.icon || '◆'}</span><span>${tok.label}</span></span>`;
      if (srcEl) srcEl.classList.add('used');
      this.slotFillMap.set(slotEl.dataset.slot, tok.id);

      const pt = centerOf(slotEl);
      skyAudio.play('snap', { volume: 0.78 });
      skyAudio.haptic(14);
      this.sky.spawnBurst(pt.x, pt.y, {
        count: 14,
        colors: [tok.color, '#ffffff', '#ffe599'],
        speed: 110,
      });

      this._checkStageProgress();
    } else {
      this.levelMistakes++;
      this.totalMistakes++;
      slotEl.classList.remove('shake');
      void slotEl.offsetWidth;
      slotEl.classList.add('shake');
      skyAudio.play('wrong', { volume: 0.65 });
      skyAudio.haptic([24, 30, 18]);
      this.sky.triggerShake(4.5);

      const type = LEVELS[this.currentLevelIdx].type;
      if (tok.isDecoy && tok.decoyMsg) {
        this.showToast(tok.decoyMsg, 2600);
      } else if (type === 'json_model' && !this.l2Unlocked) {
        this.showToast('Önce jsonDecode() ile ham JSON metnini çöz!', 2400);
      } else {
        this.showToast('Bu yuvaya başka bir parça uyuyor — tekrar dene!', 1900);
      }
    }
  }

  _checkStageProgress() {
    const remaining = $$('.drop-slot:not(.filled)', this.stageScene).length;
    if (remaining > 0) return;

    const type = LEVELS[this.currentLevelIdx].type;
    if (type === 'http') this._onHttpReady();
    else if (type === 'json_model') {
      if (!this.l2Unlocked) this._onJsonUnlock();
      else this._onJsonComplete();
    } else if (type === 'future_stream') this._onFutureStreamComplete();
    else if (type === 'storm_shields') this._onStormShieldSolved();
    else if (type === 'grand_finale') this._onGrandFinaleComplete();
  }

  _startHintCooldown(sec = 20) {
    this.hintCooldownUntil = Date.now() + sec * 1000;
    clearInterval(this.hintCooldownTimer);
    const update = () => {
      const rem = Math.ceil((this.hintCooldownUntil - Date.now()) / 1000);
      if (rem > 0) {
        this.hintBtn.classList.add('cooldown');
        this.hintBtn.disabled = true;
        this.hintBtn.textContent = `✦ ${rem}s`;
      } else {
        clearInterval(this.hintCooldownTimer);
        this.hintCooldownTimer = null;
        this.hintBtn.classList.remove('cooldown');
        this.hintBtn.disabled = false;
        this.hintBtn.textContent = '✦ İpucu';
      }
    };
    update();
    this.hintCooldownTimer = setInterval(update, 250);
  }

  triggerHint() {
    if (this.busy || Date.now() < this.hintCooldownUntil) return;
    this._startHintCooldown(20);
    const lvl = LEVELS[this.currentLevelIdx];

    if (lvl.type === 'swipe_sort') {
      const card = this.swipeDeck[this.swipeIdx];
      const gate = card.side === 'request' ? $('#swipeGateReq') : $('#swipeGateRes');
      if (gate) {
        gate.classList.remove('hint-glow');
        void gate.offsetWidth;
        gate.classList.add('hint-glow');
      }
      skyAudio.play('pickup', { rate: 1.25 });
      return;
    }

    if (lvl.type === 'async_timeline') {
      const targetPlan = [
        { id: 'spinner', cellKey: 'ui-0' },
        { id: 'http_get', cellKey: 'bg-0' },
        { id: 'decode', cellKey: 'bg-1' },
        { id: 'from_json', cellKey: 'bg-2' },
        { id: 'draw_card', cellKey: 'ui-3' },
      ];
      // First clear any wrong/bait task sitting in a cell
      const baitEntry = Array.from(this.timelineBoard.entries()).find(([, t]) => t.isBait);
      if (baitEntry) {
        const badCell = $(`[data-tl-cell="${baitEntry[0]}"]`, this.stageScene);
        if (badCell) {
          badCell.classList.remove('err');
          void badCell.offsetWidth;
          badCell.classList.add('err');
        }
        skyAudio.play('pickup', { rate: 0.9, volume: 0.6 });
        skyAudio.haptic(10);
        return;
      }

      // Otherwise find first task not yet in its target slot and glow BOTH task + target cell!
      const nextHint = targetPlan.find((p) => this.timelineBoard.get(p.cellKey)?.id !== p.id);
      if (nextHint) {
        const targetCell = $(`[data-tl-cell="${nextHint.cellKey}"]`, this.stageScene);
        if (targetCell) {
          targetCell.classList.remove('hint-glow');
          void targetCell.offsetWidth;
          targetCell.classList.add('hint-glow');
        }
        const matchingToken = $(`.token-tile[data-token-id="${CSS.escape(nextHint.id)}"]:not(.used)`, this.trayDock);
        if (matchingToken) {
          this._clearSelection();
          matchingToken.classList.add('selected');
          this.selectedTokenId = nextHint.id;
        } else {
          // If the task is already placed in a wrong cell, pulse that cell too so player sees to move it!
          const curEntry = Array.from(this.timelineBoard.entries()).find(([, t]) => t.id === nextHint.id);
          if (curEntry) {
            const curCell = $(`[data-tl-cell="${curEntry[0]}"]`, this.stageScene);
            if (curCell) {
              curCell.classList.remove('err');
              void curCell.offsetWidth;
              curCell.classList.add('err');
            }
          }
        }
      }
      skyAudio.play('pickup', { rate: 1.25, volume: 0.6 });
      skyAudio.haptic(10);
      return;
    }

    const openSlot = $('.drop-slot:not(.filled)', this.stageScene);
    if (!openSlot) return;
    const expectedId = openSlot.dataset.accept;
    const matchingToken = $(`.token-tile[data-token-id="${CSS.escape(expectedId)}"]:not(.used)`, this.trayDock);

    openSlot.classList.remove('hint-glow');
    void openSlot.offsetWidth;
    openSlot.classList.add('hint-glow');

    if (matchingToken) {
      this._clearSelection();
      matchingToken.classList.add('selected');
      this.selectedTokenId = expectedId;
    }
    skyAudio.play('pickup', { rate: 1.25, volume: 0.6 });
    skyAudio.haptic(10);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new BulutKafesiGame();
});
