/**
 * Bulut Kafesi — Tahtaya Özel 2.5D Canlı Gökyüzü Yıldız Haritası
 *
 * - 0 m (Zemin Kafe Tepesi) -> 28.000 m (Stratosferin Eşiği & Aurora) tek dikey 2.5D panoramada!
 * - Her aktif oyuncu seçtiği renkte parlayan 4 köşeli yıldız, isim etiketi, irtifa ve ★ puanıyla
 *   canlı olarak gökyüzünde yükselir; bölüm atladığında yıldız tozu kuyruğu & parıltı patlaması çıkarır!
 */

import {
  BoardPresenceWatcher,
  STAR_COLORS,
  getRoomFromUrl,
  getJoinUrl,
  sanitizeRoomCode,
} from './realtime.js?v=5';
import { renderQrToCanvas } from './qr.js?v=5';

const ALT_BANDS = [
  { alt: 0.00, label: '0 m', name: 'Kafe Tepesi' },
  { alt: 0.15, label: '1.400 m', name: 'Rüzgar Geçidi' },
  { alt: 0.30, label: '3.400 m', name: 'Altın Bulutlar' },
  { alt: 0.50, label: '7.200 m', name: 'Bulut Denizi' },
  { alt: 0.64, label: '11.500 m', name: 'Asenkron Kule' },
  { alt: 0.78, label: '17.500 m', name: 'Fırtına Stratosferi' },
  { alt: 1.00, label: '28.000 m', name: 'Stratosfer Eşiği' },
];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

class LiveSkyBoard {
  constructor() {
    this.canvas = document.getElementById('boardCanvas');
    this.ctx = this.canvas.getContext('2d', { alpha: false });
    this.w = 1;
    this.h = 1;
    this.dpr = 1;
    this.time = 0;
    this.lastTs = performance.now();

    this.room = getRoomFromUrl();
    this.watcher = new BoardPresenceWatcher();
    this.realPlayers = [];
    this.kickedIds = new Map();
    this.kickEpoch = 0;
    this._loadKickState(this.room);
    this.demoActive = false;
    this.demoPlayers = [];
    this.demoTickTimer = null;

    // Smooth animated visual actors keyed by playerId
    this.actors = new Map();
    this.bursts = [];
    this.clouds = [];
    this.starsBg = [];
    this.windRibbons = [];
    this.lanterns = [];
    this.grainPattern = null;
    this.moonCanvas = null;

    this._initScenery();
    this._bindUi();
    this.resize();
    this._refreshQr();
    this._connectRoom(this.room);
    this._startLoop();
  }

  _initScenery() {
    // Subtle watercolor grain tile
    const gc = document.createElement('canvas');
    gc.width = 140;
    gc.height = 140;
    const gg = gc.getContext('2d');
    const img = gg.createImageData(140, 140);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 120 + Math.floor((Math.random() - 0.5) * 56);
      img.data[i] = v + 5;
      img.data[i + 1] = v + 2;
      img.data[i + 2] = v - 4;
      img.data[i + 3] = 14;
    }
    gg.putImageData(img, 0, 0);
    this.grainPattern = this.ctx.createPattern(gc, 'repeat');

    // Transparent crescent moon sprite
    const mc = document.createElement('canvas');
    mc.width = 96;
    mc.height = 96;
    const mg = mc.getContext('2d');
    mg.fillStyle = '#f8fcff';
    mg.beginPath();
    mg.arc(48, 48, 34, 0, Math.PI * 2);
    mg.fill();
    mg.globalCompositeOperation = 'destination-out';
    mg.beginPath();
    mg.arc(35, 41, 30, 0, Math.PI * 2);
    mg.fill();
    this.moonCanvas = mc;

    // Background stratosphere stars (top 45% of canvas)
    for (let i = 0; i < 120; i++) {
      this.starsBg.push({
        x: Math.random(),
        y: Math.random() * 0.48,
        r: 0.6 + Math.pow(Math.random(), 2.2) * 1.8,
        tw: 1.2 + Math.random() * 3,
        ph: Math.random() * Math.PI * 2,
      });
    }

    // Layered 2.5D clouds distributed across mid/lower altitude bands
    for (let i = 0; i < 18; i++) {
      const bandY = 0.24 + Math.random() * 0.60; // between storm deck and low cumulus
      const lobes = [];
      const n = 4 + Math.floor(Math.random() * 3);
      for (let j = 0; j < n; j++) {
        const f = j / (n - 1) - 0.5;
        lobes.push({
          ox: f * 1.25,
          oy: -Math.cos(f * Math.PI * 0.85) * 0.26,
          r: 0.34 + (1 - Math.abs(f) * 1.1) * 0.28,
        });
      }
      this.clouds.push({
        x: Math.random() * 1.3 - 0.15,
        y: bandY,
        scale: 0.55 + Math.random() * 0.75,
        speed: 0.005 + Math.random() * 0.014,
        lobes,
      });
    }

    // Drifting wind ribbons
    for (let i = 0; i < 9; i++) {
      this.windRibbons.push({
        x: Math.random(),
        y: 0.14 + Math.random() * 0.74,
        len: 0.1 + Math.random() * 0.14,
        amp: 6 + Math.random() * 12,
        speed: 0.045 + Math.random() * 0.06,
        ph: Math.random() * Math.PI * 2,
      });
    }

    // Twilight lanterns floating in the mid-sky zone
    for (let i = 0; i < 9; i++) {
      this.lanterns.push({
        x: 0.08 + Math.random() * 0.84,
        y: 0.36 + Math.random() * 0.32,
        speed: 0.004 + Math.random() * 0.007,
        sway: Math.random() * Math.PI * 2,
        r: 4 + Math.random() * 3.5,
      });
    }
  }

  _bindUi() {
    window.addEventListener('resize', () => this.resize(), { passive: true });

    // In-page Room Switcher Modal (works inside iframes, fullscreen, and mobile — never uses blocked window.prompt!)
    const roomModal = document.getElementById('roomModal');
    const roomInput = document.getElementById('roomCodeInput');
    const applyRoom = (raw) => {
      const next = sanitizeRoomCode(raw);
      roomModal.classList.add('hidden');
      if (next !== this.room) {
        this.room = next;
        this.realPlayers = [];
        this.actors.clear();
        this._loadKickState(this.room);
        try {
          const u = new URL(window.location.href);
          u.searchParams.set('oda', this.room);
          window.history.replaceState(null, '', u.toString());
        } catch (_) {}
        this._refreshQr();
        this._syncActors();
        this._connectRoom(this.room);
      }
    };

    document.getElementById('roomPillBtn').addEventListener('click', () => {
      roomInput.value = this.room;
      roomModal.classList.remove('hidden');
      setTimeout(() => {
        roomInput.focus();
        roomInput.select();
      }, 30);
    });
    document.getElementById('roomModalCancel').addEventListener('click', () => roomModal.classList.add('hidden'));
    document.getElementById('roomModalSave').addEventListener('click', () => applyRoom(roomInput.value));
    roomInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') applyRoom(roomInput.value);
      else if (e.key === 'Escape') roomModal.classList.add('hidden');
    });
    roomModal.addEventListener('click', (e) => {
      if (e.target === roomModal) roomModal.classList.add('hidden');
    });
    roomModal.querySelectorAll('[data-preset-room]').forEach((btn) => {
      btn.addEventListener('click', () => applyRoom(btn.dataset.presetRoom));
    });
    document.getElementById('roomRandomBtn').addEventListener('click', () => {
      const rnd = `ODA${Math.floor(100 + Math.random() * 899)}`;
      applyRoom(rnd);
    });

    const modal = document.getElementById('qrModal');
    document.getElementById('qrToggleBtn').addEventListener('click', () => modal.classList.remove('hidden'));
    document.getElementById('qrModalClose').addEventListener('click', () => modal.classList.add('hidden'));
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.classList.add('hidden');
    });

    const moreBtn = document.getElementById('moreBtn');
    const moreMenu = document.getElementById('moreMenu');
    moreBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = moreMenu.classList.contains('hidden');
      moreMenu.classList.toggle('hidden', !willOpen);
      moreBtn.setAttribute('aria-expanded', String(willOpen));
    });
    document.addEventListener('click', () => {
      moreMenu.classList.add('hidden');
      moreBtn.setAttribute('aria-expanded', 'false');
    });

    document.getElementById('podiumToggleBtn').addEventListener('click', () => {
      document.getElementById('podiumPanel').classList.toggle('hidden');
    });

    document.getElementById('demoToggleBtn').addEventListener('click', (e) => {
      e.stopPropagation();
      this._toggleDemo();
      moreMenu.classList.add('hidden');
      moreBtn.setAttribute('aria-expanded', 'false');
    });

    document.getElementById('kickAllBtn').addEventListener('click', async (e) => {
      e.stopPropagation();
      moreMenu.classList.add('hidden');
      moreBtn.setAttribute('aria-expanded', 'false');
      await this._kickAllPlayers();
    });

    document.getElementById('fsBtn').addEventListener('click', () => {
      if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
      else document.exitFullscreen?.().catch(() => {});
    });
  }

  _refreshQr() {
    const url = getJoinUrl(this.room);
    document.getElementById('roomPillBtn').textContent = `Oda: ${this.room}`;
    document.getElementById('podiumRoomLabel').textContent = this.room;
    document.getElementById('inlineQrUrl').textContent = url;
    document.getElementById('modalQrUrl').textContent = url;
    renderQrToCanvas(document.getElementById('inlineQrCanvas'), url, 190);
    renderQrToCanvas(document.getElementById('modalQrCanvas'), url, 260);
  }

  _connectRoom(room) {
    const dot = document.getElementById('statusDot');
    this.watcher.watch({
      room,
      onStatus: (st) => {
        dot.classList.toggle('online', st === 'connected');
        dot.classList.toggle('error', st === 'error');
      },
      onPlayers: (players) => {
        // Filter out any kicked/stale/legacy-cached players so they NEVER pop back!
        const filtered = players.filter((p) => {
          const hasJoinedAt = Boolean(p.joinedAt);
          const sessionTs = hasJoinedAt ? p.joinedAt : (p.ts || 0);
          if (this.kickEpoch > 0 && sessionTs <= this.kickEpoch) return false;
          const indivKick = this.kickedIds.get(p.id);
          if (indivKick && (!hasJoinedAt || sessionTs <= indivKick)) return false;
          return true;
        });
        this.realPlayers = filtered;
        if (filtered.length > 0 && this.demoActive) {
          this._stopDemo();
        }
        this._syncActors();
      },
    });
  }

  _updateDemoButtonUi() {
    const btn = document.getElementById('demoToggleBtn');
    const tag = document.getElementById('demoStateTag');
    if (btn) btn.classList.toggle('active', this.demoActive);
    if (tag) tag.textContent = this.demoActive ? 'Açık' : 'Kapalı';
  }

  _kickKey(room) {
    return `bulut_tahta_kicks_v1_${room}`;
  }

  _loadKickState(room) {
    this.kickedIds = new Map();
    this.kickEpoch = 0;
    try {
      const raw = localStorage.getItem(this._kickKey(room));
      if (!raw) return;
      const data = JSON.parse(raw);
      this.kickEpoch = Number(data.epoch) || 0;
      if (Array.isArray(data.ids)) {
        for (const [id, ts] of data.ids) this.kickedIds.set(id, ts);
      }
    } catch (_) {}
  }

  _saveKickState() {
    try {
      localStorage.setItem(
        this._kickKey(this.room),
        JSON.stringify({ epoch: this.kickEpoch, ids: Array.from(this.kickedIds.entries()).slice(-100) })
      );
    } catch (_) {}
  }

  async _kickAllPlayers() {
    if (this.demoActive) this._stopDemo();
    const cutoff = Date.now() + 1500;
    this.kickEpoch = cutoff;
    for (const p of this.realPlayers) {
      this.kickedIds.set(p.id, cutoff);
    }
    this._saveKickState();
    await this.watcher.kickAll();
    this.realPlayers = [];
    this.actors.clear();
    this._syncActors();
  }

  async _kickOnePlayer(playerId) {
    if (!playerId) return;
    if (this.demoActive) {
      this.demoPlayers = this.demoPlayers.filter((p) => p.id !== playerId);
      this._syncActors();
      return;
    }
    const cutoff = Date.now() + 1500;
    this.kickedIds.set(playerId, cutoff);
    this._saveKickState();
    await this.watcher.kickAll(playerId);
    this.realPlayers = this.realPlayers.filter((p) => p.id !== playerId);
    this.actors.delete(playerId);
    this._syncActors();
  }

  _toggleDemo() {
    if (this.demoActive) {
      this._stopDemo();
      return;
    }
    this.demoActive = true;
    this._updateDemoButtonUi();
    const sampleNames = ['Zeynep', 'Efe', 'Ayşe', 'Kerem', 'Defne', 'Mert', 'Elif', 'Emre', 'Selin', 'Arda'];
    this.demoPlayers = sampleNames.map((name, i) => {
      const bandIdx = Math.min(ALT_BANDS.length - 1, Math.floor(Math.random() * 5));
      return {
        id: `demo_${i}`,
        name,
        color: STAR_COLORS[i % STAR_COLORS.length].hex,
        alt: ALT_BANDS[bandIdx].alt,
        lvl: bandIdx,
        stars: bandIdx * 3 + Math.floor(Math.random() * 3),
        done: false,
      };
    });
    this._syncActors();
    this.demoTickTimer = setInterval(() => {
      if (!this.demoActive) return;
      const pick = this.demoPlayers[Math.floor(Math.random() * this.demoPlayers.length)];
      if (pick.lvl < ALT_BANDS.length - 1) {
        pick.lvl++;
        pick.alt = ALT_BANDS[pick.lvl].alt;
        pick.stars = Math.min(21, pick.stars + 2 + Math.floor(Math.random() * 2));
        if (pick.lvl === ALT_BANDS.length - 1) pick.done = true;
        this._syncActors();
      }
    }, 2400);
  }

  _stopDemo() {
    this.demoActive = false;
    this.demoPlayers = [];
    clearInterval(this.demoTickTimer);
    this.demoTickTimer = null;
    this._updateDemoButtonUi();
    this._syncActors();
  }

  _getVisiblePlayers() {
    return this.realPlayers.length > 0 ? this.realPlayers : this.demoActive ? this.demoPlayers : [];
  }

  _altToY(normAlt) {
    // Map altitude 0.0 -> bottom 87% of viewport, 1.0 -> top 13% of viewport
    return lerp(this.h * 0.87, this.h * 0.13, clamp(normAlt, 0, 1));
  }

  _getSafeStarBounds() {
    const leftMin = Math.min(this.w * 0.22, 132);
    let rightMax = this.w - 86;
    const podium = document.getElementById('podiumPanel');
    if (podium && !podium.classList.contains('hidden')) {
      const rect = podium.getBoundingClientRect();
      // Keep generous horizontal clearance so neither the star aura nor its name pill ever sits under the leaderboard!
      if (rect.width > 0) {
        rightMax = Math.min(rightMax, rect.left - 88);
      }
    }
    if (rightMax < leftMin + 60) {
      rightMax = leftMin + 60;
    }
    return { leftMin, rightMax };
  }

  _slotToSafeX(slotFrac) {
    const { leftMin, rightMax } = this._getSafeStarBounds();
    return lerp(leftMin, rightMax, clamp(slotFrac, 0, 1));
  }

  _syncActors() {
    const players = this._getVisiblePlayers();
    const seen = new Set();

    // Update count & empty state banner
    document.getElementById('playerCountPill').textContent = `${players.length} Kurye`;
    document.getElementById('emptyBanner').classList.toggle('hidden', players.length > 0);

    // Spread players horizontally in deterministic pleasing golden-ratio slots strictly inside safe non-podium zone
    players.forEach((p) => {
      seen.add(p.id);
      const h = hashStr(p.id);
      const slotFrac = (h * 0.61803398875) % 1;

      const existing = this.actors.get(p.id);
      if (!existing) {
        const y0 = this._altToY(p.alt);
        const x0 = this._slotToSafeX(slotFrac);
        this.actors.set(p.id, {
          ...p,
          slotFrac,
          drawX: x0,
          drawY: y0,
          curAlt: p.alt,
          targetAlt: p.alt,
          phase: (h % 628) / 100,
          trail: [],
          pulse: 1,
        });
        this._spawnStarBurst(x0, y0, p.color, 18);
      } else {
        const climbed = p.alt > existing.targetAlt + 0.02 || p.stars > existing.stars;
        const justFinished = p.done && !existing.done;
        existing.name = p.name;
        existing.color = p.color;
        existing.targetAlt = p.alt;
        existing.lvl = p.lvl;
        existing.stars = p.stars;
        existing.done = p.done;
        if (climbed || justFinished) {
          existing.pulse = 1.4;
          const sx = existing.drawX ?? this._slotToSafeX(existing.slotFrac);
          const sy = this._altToY(existing.curAlt);
          this._spawnStarBurst(sx, sy, p.color, justFinished ? 36 : 16);
        }
      }
    });

    // Remove disconnected players cleanly
    for (const id of Array.from(this.actors.keys())) {
      if (!seen.has(id)) this.actors.delete(id);
    }

    this._renderPodium(players);
  }

  _renderPodium(players) {
    const listEl = document.getElementById('podiumList');
    if (!players.length) {
      listEl.innerHTML = '<div class="podium-empty">QR kodu okutup oyuna katılanlar burada canlı parlayacak ✨</div>';
      return;
    }
    const sorted = players
      .slice()
      .sort((a, b) => Number(b.done) - Number(a.done) || b.stars - a.stars || b.alt - a.alt)
      .slice(0, 7);

    listEl.innerHTML = sorted
      .map((p) => {
        const band = ALT_BANDS[Math.min(ALT_BANDS.length - 1, p.lvl)] || ALT_BANDS[0];
        return `
          <div class="podium-row">
            <span class="podium-star-icon" style="color:${p.color};">${p.done ? '👑' : '✦'}</span>
            <span class="podium-name">${this._escapeHtml(p.name)}</span>
            <span class="podium-alt">${band.label}</span>
            <span class="podium-pts">★ ${p.stars}</span>
            <button type="button" class="podium-kick" data-kick-id="${this._escapeHtml(p.id)}" title="Bu oyuncuyu odadan çıkar">✕</button>
          </div>
        `;
      })
      .join('');

    listEl.querySelectorAll('[data-kick-id]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this._kickOnePlayer(btn.dataset.kickId);
      });
    });
  }

  _escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  _spawnStarBurst(x, y, color, count = 18) {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + Math.random() * 0.3;
      const spd = 45 + Math.random() * 120;
      this.bursts.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        r: 2 + Math.random() * 3.5,
        color: i % 3 === 0 ? '#ffffff' : color,
        life: 0.7 + Math.random() * 0.5,
        maxLife: 1.2,
      });
    }
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = Math.floor(this.w * this.dpr);
    this.canvas.height = Math.floor(this.h * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  _startLoop() {
    const tick = (ts) => {
      const dt = Math.min(0.05, (ts - this.lastTs) / 1000);
      this.lastTs = ts;
      this._update(dt);
      this._render();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  _update(dt) {
    this.time += dt;

    for (const c of this.clouds) {
      c.x += c.speed * dt;
      if (c.x > 1.28) c.x = -0.28;
    }

    for (const r of this.windRibbons) {
      r.x += r.speed * dt;
      if (r.x > 1.2) r.x = -0.2;
    }

    for (const l of this.lanterns) {
      l.y -= l.speed * dt;
      if (l.y < 0.30) {
        l.y = 0.68;
        l.x = 0.08 + Math.random() * 0.84;
      }
    }

    const { leftMin, rightMax } = this._getSafeStarBounds();
    for (const actor of this.actors.values()) {
      const diff = actor.targetAlt - actor.curAlt;
      actor.curAlt += diff * Math.min(1, dt * 2.6);
      actor.pulse = Math.max(0, actor.pulse - dt * 1.4);

      const baseTargetX = lerp(leftMin, rightMax, clamp(actor.slotFrac ?? 0.5, 0, 1));
      const desiredX = clamp(baseTargetX + Math.sin(this.time * 0.9 + actor.phase) * 12, leftMin, rightMax);
      const x = actor.drawX === undefined ? desiredX : lerp(actor.drawX, desiredX, Math.min(1, dt * 5));
      const y = this._altToY(actor.curAlt) + Math.cos(this.time * 1.3 + actor.phase) * 5;
      actor.drawX = x;
      actor.drawY = y;

      if (Math.abs(diff) > 0.004 || actor.trail.length > 0) {
        if (Math.abs(diff) > 0.004) {
          actor.trail.push({ x, y, life: 1 });
          if (actor.trail.length > 24) actor.trail.shift();
        }
        for (let i = actor.trail.length - 1; i >= 0; i--) {
          actor.trail[i].life -= dt * 2.2;
          if (actor.trail[i].life <= 0) actor.trail.splice(i, 1);
        }
      }
    }

    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.bursts.splice(i, 1);
        continue;
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vx *= Math.pow(0.22, dt);
      b.vy *= Math.pow(0.22, dt);
    }
  }

  _render() {
    const ctx = this.ctx;
    const w = this.w;
    const h = this.h;

    // 1. Continuous 7-Biome Panoramic Vertical Sky Gradient (28km Space Edge -> 0m Sunlit Meadow)
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0.00, '#070e2e'); // 28.000 m Edge of Space
    sky.addColorStop(0.16, '#14275c'); // 17.500 m Storm Stratosphere
    sky.addColorStop(0.32, '#2d3b7d'); // 11.500 m Upper Twilight
    sky.addColorStop(0.48, '#7e4d88'); //  7.200 m Cloud Sea Twilight
    sky.addColorStop(0.64, '#e39988'); //  3.400 m Golden Hour
    sky.addColorStop(0.78, '#7ec2eb'); //  1.400 m Breeze Valley
    sky.addColorStop(0.90, '#c8e8f8'); //    0 m Horizon glow
    sky.addColorStop(1.00, '#9bd684'); // Meadow base
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // 2. Stratosphere Twinkling Stars & Pastel Aurora Curtains (Top Band)
    this._drawStarsAndAurora(ctx, w, h);

    // 3. Crescent Moon (Upper Right) & Warm Golden Sun (Lower Mid-Right)
    if (this.moonCanvas) {
      const ms = Math.min(w, h) * 0.085;
      ctx.drawImage(this.moonCanvas, w * 0.87 - ms / 2, h * 0.11 - ms / 2, ms, ms);
    }

    const sunX = w * 0.84;
    const sunY = h * 0.66;
    const sunGlow = ctx.createRadialGradient(sunX, sunY, 6, sunX, sunY, Math.min(w, h) * 0.24);
    sunGlow.addColorStop(0, 'rgba(255, 245, 205, 0.72)');
    sunGlow.addColorStop(0.4, 'rgba(255, 208, 138, 0.22)');
    sunGlow.addColorStop(1, 'rgba(255, 180, 120, 0)');
    ctx.fillStyle = sunGlow;
    ctx.beginPath();
    ctx.arc(sunX, sunY, Math.min(w, h) * 0.24, 0, Math.PI * 2);
    ctx.fill();

    // 4. Sculpted 2.5D Clouds Tinted By Their Altitude!
    this._drawClouds(ctx, w, h);

    // 5. Mid-Sky Twilight Lanterns & Calligraphic Wind Ribbons
    this._drawLanternsAndWind(ctx, w, h);

    // 6. Ground Rolling Sunlit Hills + Cypress Trees + Windmill at 0 m!
    this._drawGroundHills(ctx, w, h);

    // 7. Subtle Left-Margin Altitude Elevation Rulers (0 m -> 28.000 m)
    this._drawAltitudeScale(ctx, w, h);

    // 8. Watercolor Grain Warmth
    if (this.grainPattern) {
      ctx.save();
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = this.grainPattern;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    // 9. ALL LIVE STUDENTS AS RADIANT COLORED GLOWING STARS!
    this._drawPlayerStars(ctx);

    // 10. Celebration Sparkle Bursts
    this._drawBursts(ctx);
  }

  _drawStarsAndAurora(ctx, w, h) {
    ctx.save();
    for (const s of this.starsBg) {
      const fade = 1 - clamp((s.y - 0.26) / 0.22, 0, 1);
      const a = (0.4 + 0.6 * Math.sin(this.time * s.tw + s.ph)) * fade;
      if (a <= 0.03) continue;
      ctx.fillStyle = `rgba(255,255,255,${a})`;
      ctx.beginPath();
      ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Flowing Aurora Ribbons near top (28.000 m)
    ctx.globalCompositeOperation = 'screen';
    const bands = [
      { y: h * 0.14, col: 'rgba(94, 245, 212, 0.20)', spd: 0.42, amp: 20 },
      { y: h * 0.20, col: 'rgba(192, 132, 252, 0.15)', spd: -0.32, amp: 24 },
    ];
    for (let b = 0; b < bands.length; b++) {
      const band = bands[b];
      ctx.beginPath();
      for (let i = 0; i <= 24; i++) {
        const fx = i / 24;
        const x = fx * w;
        const y = band.y + Math.sin(fx * 5 + this.time * band.spd + b * 2) * band.amp;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.lineTo(w, band.y - 80);
      ctx.lineTo(0, band.y - 80);
      ctx.closePath();
      const grad = ctx.createLinearGradient(0, band.y + 18, 0, band.y - 80);
      grad.addColorStop(0, band.col);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fill();
    }
    ctx.restore();
  }

  _drawClouds(ctx, w, h) {
    ctx.save();
    for (const c of this.clouds) {
      const px = c.x * w;
      const py = c.y * h;
      const baseR = Math.min(w, h) * 0.052 * c.scale;

      // Altitude-matched cloud color
      let topCol = 'rgba(255, 252, 246, 0.72)';
      let botCol = 'rgba(176, 200, 228, 0.50)';
      if (c.y < 0.36) {
        topCol = 'rgba(148, 180, 218, 0.42)';
        botCol = 'rgba(34, 48, 86, 0.44)';
      } else if (c.y < 0.56) {
        topCol = 'rgba(255, 196, 178, 0.55)';
        botCol = 'rgba(92, 68, 128, 0.48)';
      } else if (c.y < 0.72) {
        topCol = 'rgba(255, 238, 204, 0.74)';
        botCol = 'rgba(218, 162, 146, 0.54)';
      }

      ctx.save();
      ctx.translate(px, py);
      ctx.fillStyle = botCol;
      ctx.beginPath();
      for (const l of c.lobes) {
        ctx.moveTo(l.ox * baseR + l.r * baseR, l.oy * baseR + baseR * 0.16);
        ctx.arc(l.ox * baseR, l.oy * baseR + baseR * 0.16, l.r * baseR * 0.94, 0, Math.PI * 2);
      }
      ctx.fill();

      ctx.fillStyle = topCol;
      ctx.beginPath();
      for (const l of c.lobes) {
        ctx.moveTo(l.ox * baseR + l.r * baseR, l.oy * baseR);
        ctx.arc(l.ox * baseR, l.oy * baseR, l.r * baseR, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  _drawLanternsAndWind(ctx, w, h) {
    ctx.save();
    for (const l of this.lanterns) {
      const x = l.x * w + Math.sin(this.time * 0.9 + l.sway) * 8;
      const y = l.y * h;
      const g = ctx.createRadialGradient(x, y, 1, x, y, l.r * 3.4);
      g.addColorStop(0, 'rgba(255, 224, 150, 0.72)');
      g.addColorStop(1, 'rgba(255, 140, 80, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, l.r * 3.4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.lineCap = 'round';
    for (const r of this.windRibbons) {
      const sx = r.x * w;
      const sy = r.y * h;
      const len = r.len * w;
      const g = ctx.createLinearGradient(sx - len, sy, sx, sy);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.5, 'rgba(255,255,255,0.22)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.strokeStyle = g;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let i = 0; i <= 10; i++) {
        const t = i / 10;
        const x = sx - len * (1 - t);
        const y = sy + Math.sin(t * Math.PI * 2 + this.time * 2 + r.ph) * r.amp * Math.sin(t * Math.PI);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawGroundHills(ctx, w, h) {
    ctx.save();
    const baseY = h * 0.92;
    ctx.fillStyle = 'rgba(92, 166, 114, 0.82)';
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w + 30; x += 28) {
      const y = baseY - 12 + Math.sin(x * 0.006 + 1) * 16;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    const fg = ctx.createLinearGradient(0, baseY, 0, h);
    fg.addColorStop(0, '#88cf70');
    fg.addColorStop(1, '#3d8858');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w + 30; x += 24) {
      const y = baseY + 14 + Math.cos(x * 0.008) * 11;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  _drawAltitudeScale(ctx, w, h) {
    ctx.save();
    ctx.font = '700 11px "JetBrains Mono", monospace';
    ctx.textBaseline = 'middle';

    for (const band of ALT_BANDS) {
      const y = this._altToY(band.alt);
      // Faint dotted sky elevation line
      ctx.strokeStyle = band.alt >= 0.48 ? 'rgba(210, 238, 255, 0.14)' : 'rgba(20, 42, 76, 0.12)';
      ctx.setLineDash([4, 8]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(118, y);
      ctx.lineTo(w - 20, y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Clean altitude badge on left margin
      ctx.fillStyle = band.alt >= 0.48 ? 'rgba(232, 246, 255, 0.78)' : 'rgba(18, 38, 68, 0.78)';
      ctx.fillText(band.label, 20, y);
    }
    ctx.restore();
  }

  _drawPlayerStars(ctx) {
    ctx.save();
    for (const a of this.actors.values()) {
      const x = a.drawX ?? this._slotToSafeX(a.slotFrac ?? 0.5);
      const y = a.drawY ?? this._altToY(a.curAlt);
      const col = a.color || '#ffd166';
      const twinkle = 0.88 + 0.18 * Math.sin(this.time * 3.4 + a.phase);
      const boost = 1 + a.pulse * 0.45;
      const r = (a.done ? 17 : 13) * twinkle * boost;

      // 1. Shimmering colored stardust comet tail while climbing!
      if (a.trail.length > 1) {
        ctx.lineCap = 'round';
        for (let i = 1; i < a.trail.length; i++) {
          const p0 = a.trail[i - 1];
          const p1 = a.trail[i];
          ctx.strokeStyle = col;
          ctx.globalAlpha = clamp(p1.life * 0.65, 0, 0.65);
          ctx.lineWidth = Math.max(1.5, p1.life * 7);
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }

      // 2. Radiant outer star aura halo
      const halo = ctx.createRadialGradient(x, y, 2, x, y, r * 3.1);
      halo.addColorStop(0, '#ffffff');
      halo.addColorStop(0.28, col);
      halo.addColorStop(0.6, col + '55');
      halo.addColorStop(1, col + '00');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(x, y, r * 3.1, 0, Math.PI * 2);
      ctx.fill();

      // 3. Handcrafted Glowing 4-Point Star Flare
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.sin(this.time * 1.4 + a.phase) * 0.18);
      ctx.fillStyle = col;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const ang = (Math.PI / 4) * i;
        const rad = i % 2 === 0 ? r * 1.38 : r * 0.38;
        const px = Math.cos(ang) * rad;
        const py = Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();

      // Bright incandescent white core
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const ang = (Math.PI / 4) * i;
        const rad = i % 2 === 0 ? r * 0.72 : r * 0.22;
        const px = Math.cos(ang) * rad;
        const py = Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // 4. Crisp Floating Name + Star Score Tag underneath the star
      const label = `${a.done ? '👑 ' : ''}${a.name}  ★${a.stars}`;
      ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
      const tw = ctx.measureText(label).width + 18;
      const pillX = x - tw / 2;
      const pillY = y + r * 1.25 + 4;

      ctx.fillStyle = 'rgba(8, 18, 44, 0.72)';
      ctx.strokeStyle = col + 'aa';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(pillX, pillY, tw, 24, 12);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, x, pillY + 12);
      ctx.textAlign = 'left';
    }
    ctx.restore();
  }

  _drawBursts(ctx) {
    ctx.save();
    for (const b of this.bursts) {
      ctx.globalAlpha = clamp(b.life / b.maxLife, 0, 1);
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new LiveSkyBoard();
});
