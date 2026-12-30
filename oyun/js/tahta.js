/**
 * Bulut Kafesi — Tahtaya Özel Majestik 16:9 Canlı Gökyüzü Yıldız Haritası
 *
 * - 0 m (Zemin Kafe Tepesi) -> 28.000 m (Stratosfer Eşiği & Aurora) tek panoramik 16:9 şaheser arka plan!
 * - Nano Banana ile üretilmiş yüksek detaylı yerden göğe panorama + hacimsel hareketli bulut katmanları,
 *   güneş ışınları (god-rays), yaşayan aurora perdeleri, kayan yıldızlar, süzülen fenerler ve
 *   sinematik parlayan öğrenci yıldızlarıyla projeksiyon/akıllı tahta için tasarlandı.
 */

import {
  BoardPresenceWatcher,
  STAR_COLORS,
  getRoomFromUrl,
  getJoinUrl,
  sanitizeRoomCode,
} from './realtime.js?v=6';
import { renderQrToCanvas } from './qr.js?v=6';
import { CosmicFinaleController } from './finale-engine.js?v=18';

const ALT_BANDS = [
  { alt: 0.00, label: '0 m', name: 'Kafe Tepesi' },
  { alt: 0.15, label: '1.400 m', name: 'Rüzgar Geçidi' },
  { alt: 0.30, label: '3.400 m', name: 'Altın Bulutlar' },
  { alt: 0.50, label: '7.200 m', name: 'Bulut Denizi' },
  { alt: 0.64, label: '11.500 m', name: 'Asenkron Kule' },
  { alt: 0.78, label: '17.500 m', name: 'Stratosfer' },
  { alt: 1.00, label: '28.000 m', name: 'Uzay Eşiği' },
];

// Altitude color palettes for tinting volumetric Nano Banana cloud sprites
const CLOUD_PALETTES = {
  golden: {
    // Low sunlit golden-hour cumulus (0m - 3.400m)
    shadow: [204, 134, 114],
    mid: [248, 212, 174],
    light: [255, 250, 232],
    gamma: 0.74,
  },
  twilight: {
    // Mid rose-gold & lavender cloud sea (3.400m - 11.500m)
    shadow: [104, 82, 142],
    mid: [228, 162, 152],
    light: [255, 232, 214],
    gamma: 0.78,
  },
  stratosphere: {
    // High silver-cyan wispy cirrus near atmospheric rim (11.500m - 22.000m)
    shadow: [58, 96, 156],
    mid: [148, 198, 238],
    light: [232, 246, 255],
    gamma: 0.88,
  },
  mist: {
    // Soft luminous sunlit valley mist
    shadow: [218, 186, 152],
    mid: [250, 234, 206],
    light: [255, 252, 242],
    gamma: 0.92,
  },
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (edge0, edge1, x) => {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
};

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
    this.isMobile =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth <= 820);
    this.time = 0;
    this.lastTs = performance.now();
    this.paused = false;
    this._avgRenderMs = 6;
    this._lastFrameTime = 0;

    // Offscreen caches for zero-visual-loss 60 FPS mobile rendering
    this._bgBaseCache = document.createElement('canvas');
    this._bgBaseCtx = this._bgBaseCache.getContext('2d', { alpha: false });
    this._bgBaseReady = false;

    this._overlayStaticCache = document.createElement('canvas');
    this._overlayStaticCtx = this._overlayStaticCache.getContext('2d');
    this._overlayStaticReady = false;

    this._auroraCanvas = document.createElement('canvas');
    this._auroraCtx = this._auroraCanvas.getContext('2d');
    this._auroraLastUpdate = -1;

    this._starHaloCache = new Map();
    this._glowSprites = this._buildGlowSprites();

    this.room = getRoomFromUrl();
    this.watcher = new BoardPresenceWatcher();
    this.realPlayers = [];
    this.kickedIds = new Map();
    this.kickEpoch = 0;
    this._loadKickState(this.room);
    this.moreUnlocked = false;
    this.demoActive = false;
    this.demoPlayers = [];
    this.demoTickTimer = null;

    // Visual assets
    this.bgImage = null;
    this.bgReady = false;
    this.bgFade = 0;
    this.cloudSprites = null; // { golden: [...], twilight: [...], stratosphere: [...], mist: [...] }

    // Smooth animated actors & majestic atmospheric particles
    this.actors = new Map();
    this.bursts = [];
    this.shockwaves = [];
    this.clouds = [];
    this.starsBg = [];
    this.shootingStars = [];
    this.nextMeteorIn = 3.2;
    this.motes = [];
    this.lanterns = [];
    this.birds = [];
    this.godRays = [];
    this.auroraCurtains = [];

    // Subtle interactive pointer parallax (zero-cost when idle)
    this.ptrX = 0;
    this.ptrY = 0;
    this.curPtrX = 0;
    this.curPtrY = 0;

    // Current rendered background rect (pixel-locked anchor for sun/moon/cafe effects)
    this.bgRect = { x: 0, y: 0, w: 1, h: 1 };

    // Desktop-only 5-act cosmic finale director
    this.finale = new CosmicFinaleController();
    this.summitReached = false;

    this._initScenery();
    this._loadVisualAssets();
    this._bindUi();
    this.resize();
    this._refreshQr();
    this._connectRoom(this.room);
    this._startLoop();
  }

  _loadVisualAssets() {
    // 1. Primary 16:9 Majestic Ground-to-Sky Panorama
    const bg = new Image();
    bg.decoding = 'async';
    bg.onload = () => {
      this.bgImage = bg;
      this.bgReady = true;
      this._bgBaseReady = false;
      this._bakeStaticBgIfNeeded();
    };
    bg.src = './assets/tahta-bg-16x9.jpg?v=7';

    // 2. Volumetric Painterly Cloud Sprite Sheet (2x2 grid on pure black)
    const sheet = new Image();
    sheet.decoding = 'async';
    sheet.onload = () => {
      try {
        this.cloudSprites = this._extractTintedCloudSprites(sheet);
      } catch (err) {
        console.warn('Cloud sprite extraction skipped:', err);
      }
    };
    sheet.src = './assets/cloud-sprites.jpg?v=7';
  }

  _buildGlowSprites() {
    const makeRadial = (size, stops) => {
      const c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      const g = c.getContext('2d');
      const half = size / 2;
      const grad = g.createRadialGradient(half, half, 1, half, half, half - 1);
      for (const [off, col] of stops) grad.addColorStop(off, col);
      g.fillStyle = grad;
      g.fillRect(0, 0, size, size);
      return c;
    };
    return {
      moon: makeRadial(96, [
        [0, 'rgba(224, 244, 255, 0.30)'],
        [0.45, 'rgba(148, 206, 255, 0.12)'],
        [1, 'rgba(120, 180, 255, 0)'],
      ]),
      sun: makeRadial(128, [
        [0, 'rgba(255, 250, 224, 0.36)'],
        [0.32, 'rgba(255, 216, 146, 0.17)'],
        [0.70, 'rgba(255, 186, 120, 0.04)'],
        [1, 'rgba(255, 180, 110, 0)'],
      ]),
      hearth: makeRadial(64, [
        [0, 'rgba(255, 224, 150, 0.46)'],
        [0.5, 'rgba(255, 162, 74, 0.18)'],
        [1, 'rgba(255, 140, 60, 0)'],
      ]),
      lantern: makeRadial(64, [
        [0, 'rgba(255, 245, 200, 0.92)'],
        [0.35, 'rgba(255, 186, 92, 0.44)'],
        [1, 'rgba(255, 120, 60, 0)'],
      ]),
    };
  }

  _getStarHaloSprite(col) {
    let sprite = this._starHaloCache.get(col);
    if (sprite) return sprite;
    const size = 128;
    const half = size / 2;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const g = c.getContext('2d');
    const halo = g.createRadialGradient(half, half, 2, half, half, half - 2);
    halo.addColorStop(0.0, '#ffffff');
    halo.addColorStop(0.22, col);
    halo.addColorStop(0.54, col + '66');
    halo.addColorStop(1.0, col + '00');
    g.fillStyle = halo;
    g.beginPath();
    g.arc(half, half, half - 2, 0, Math.PI * 2);
    g.fill();

    // Horizontal cinema anamorphic lens flare streak baked into the same sprite!
    const fg = g.createLinearGradient(0, half, size, half);
    fg.addColorStop(0, col + '00');
    fg.addColorStop(0.34, col + '55');
    fg.addColorStop(0.5, 'rgba(255, 255, 255, 0.88)');
    fg.addColorStop(0.66, col + '55');
    fg.addColorStop(1, col + '00');
    g.fillStyle = fg;
    g.beginPath();
    g.ellipse(half, half, half, 4.5, 0, 0, Math.PI * 2);
    g.fill();

    this._starHaloCache.set(col, c);
    return c;
  }

  _bakeStaticBgIfNeeded() {
    if (!this.isMobile || !this.bgReady || !this.bgImage || this.w < 2 || this.h < 2) return;
    const bw = Math.max(1, Math.floor(this.w * this.dpr));
    const bh = Math.max(1, Math.floor(this.h * this.dpr));
    this._bgBaseCache.width = bw;
    this._bgBaseCache.height = bh;
    this._bgBaseCtx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    const imgW = this.bgImage.naturalWidth || 16;
    const imgH = this.bgImage.naturalHeight || 9;
    const scale = Math.max(this.w / imgW, this.h / imgH);
    const drawW = imgW * scale;
    const drawH = imgH * scale;
    const x = (this.w - drawW) / 2;
    const y = (this.h - drawH) / 2;
    this.bgRect = { x, y, w: drawW, h: drawH };

    this._bgBaseCtx.drawImage(this.bgImage, x, y, drawW, drawH);

    // Pre-bake subtle atmospheric horizon limb luminescence directly onto mobile static bg
    const limbCenter = this._bgPoint(0.5, 0.215);
    const limbGrad = this._bgBaseCtx.createRadialGradient(
      limbCenter.x,
      limbCenter.y + this.bgRect.h * 0.68,
      this.bgRect.h * 0.62,
      limbCenter.x,
      limbCenter.y + this.bgRect.h * 0.68,
      this.bgRect.h * 0.74
    );
    limbGrad.addColorStop(0.0, 'rgba(120, 210, 255, 0)');
    limbGrad.addColorStop(0.52, 'rgba(135, 218, 255, 0.12)');
    limbGrad.addColorStop(0.72, 'rgba(190, 238, 255, 0.07)');
    limbGrad.addColorStop(1.0, 'rgba(120, 210, 255, 0)');
    this._bgBaseCtx.save();
    this._bgBaseCtx.globalCompositeOperation = 'screen';
    this._bgBaseCtx.fillStyle = limbGrad;
    this._bgBaseCtx.fillRect(0, 0, this.w, this.h * 0.44);
    this._bgBaseCtx.restore();

    this._bgBaseReady = true;
  }

  _bakeStaticOverlay() {
    if (this.w < 2 || this.h < 2) return;
    const ow = Math.max(1, Math.floor(this.w * this.dpr));
    const oh = Math.max(1, Math.floor(this.h * this.dpr));
    this._overlayStaticCache.width = ow;
    this._overlayStaticCache.height = oh;
    this._overlayStaticCtx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this._overlayStaticCtx.clearRect(0, 0, this.w, this.h);
    this._drawCinematicVignette(this._overlayStaticCtx, this.w, this.h);
    this._drawAltitudeScale(this._overlayStaticCtx, this.w, this.h);
    this._overlayStaticReady = true;
  }

  /**
   * Slices the 2x2 Nano Banana cloud sprite sheet and pre-bakes alpha-extracted,
   * altitude-tinted painterly sprites for ultra-smooth 60fps parallax rendering.
   */
  _extractTintedCloudSprites(sheet) {
    const halfW = Math.floor(sheet.naturalWidth / 2);
    const halfH = Math.floor(sheet.naturalHeight / 2);
    // Downscale sprites slightly for silky performance & crisp softness
    const targetW = this.isMobile ? Math.min(220, halfW) : Math.min(460, halfW);
    const targetH = Math.round((targetW / halfW) * halfH);

    const quadrants = [
      { sx: 0, sy: 0, sw: halfW, sh: halfH },          // 0: Majestic billowy cumulus
      { sx: halfW, sy: 0, sw: halfW, sh: halfH },      // 1: Feathery high cirrus wisps
      { sx: 0, sy: halfH, sw: halfW, sh: halfH },      // 2: Layered floating cumulus cluster
      { sx: halfW, sy: halfH, sw: halfW, sh: halfH },  // 3: Long sweeping mist ribbon
    ];

    // Read raw luminance maps once per quadrant
    const rawMaps = quadrants.map((q) => {
      const c = document.createElement('canvas');
      c.width = targetW;
      c.height = targetH;
      const g = c.getContext('2d');
      g.drawImage(sheet, q.sx, q.sy, q.sw, q.sh, 0, 0, targetW, targetH);
      const data = g.getImageData(0, 0, targetW, targetH).data;
      const lum = new Float32Array(targetW * targetH);
      const pad = 12;

      for (let y = 0; y < targetH; y++) {
        const edgeY = Math.min(
          smoothstep(0, pad, y),
          smoothstep(0, pad, targetH - 1 - y)
        );
        for (let x = 0; x < targetW; x++) {
          const edgeX = Math.min(
            smoothstep(0, pad, x),
            smoothstep(0, pad, targetW - 1 - x)
          );
          const idx = (y * targetW + x) * 4;
          const l = (data[idx] * 0.3 + data[idx + 1] * 0.59 + data[idx + 2] * 0.11) / 255;
          // Eliminate JPEG black-floor cleanly
          const clean = clamp((l - 0.042) / 0.958, 0, 1);
          lum[y * targetW + x] = clean * edgeX * edgeY;
        }
      }
      return lum;
    });

    const result = {};
    for (const [paletteName, pal] of Object.entries(CLOUD_PALETTES)) {
      result[paletteName] = rawMaps.map((lum) => {
        const c = document.createElement('canvas');
        c.width = targetW;
        c.height = targetH;
        const g = c.getContext('2d');
        const imgData = g.createImageData(targetW, targetH);
        const out = imgData.data;

        for (let i = 0; i < lum.length; i++) {
          const v = lum[i];
          if (v <= 0.002) continue;

          // Smooth volumetric alpha & 3-stop painterly color ramp
          const a = Math.pow(v, pal.gamma);
          let r, gr, b;
          if (v < 0.52) {
            const t = v / 0.52;
            r = lerp(pal.shadow[0], pal.mid[0], t);
            gr = lerp(pal.shadow[1], pal.mid[1], t);
            b = lerp(pal.shadow[2], pal.mid[2], t);
          } else {
            const t = (v - 0.52) / 0.48;
            r = lerp(pal.mid[0], pal.light[0], t);
            gr = lerp(pal.mid[1], pal.light[1], t);
            b = lerp(pal.mid[2], pal.light[2], t);
          }

          const o = i * 4;
          out[o] = r;
          out[o + 1] = gr;
          out[o + 2] = b;
          out[o + 3] = Math.round(clamp(a, 0, 1) * 255);
        }

        g.putImageData(imgData, 0, 0);
        return c;
      });
    }

    return result;
  }

  _initScenery() {
    // 1. Deep-space twinkling starfield strictly in the cosmic upper band
    for (let i = 0; i < 150; i++) {
      const x = Math.random();
      const limbY = this._getAtmosphereLimbY(x);
      const y = Math.random() * Math.max(0.06, limbY - 0.015);
      const tintPick = Math.random();
      const color =
        tintPick < 0.18 ? '#bfe8ff' :
        tintPick < 0.30 ? '#ffe7c2' :
        tintPick < 0.38 ? '#e5c6ff' : '#ffffff';
      this.starsBg.push({
        x,
        y,
        r: 0.55 + Math.pow(Math.random(), 2.4) * 1.9,
        tw: 1.1 + Math.random() * 2.8,
        ph: Math.random() * Math.PI * 2,
        flare: Math.random() < 0.14,
        color,
      });
    }

    // 2. Multi-depth volumetric parallax clouds (using Nano Banana cloud sprites!)
    // Carefully distributed by altitude so the central corridor stays luminous & clear
    const cloudConfigs = [
      // High stratosphere feathery cirrus wisps (indices 1 & 3)
      { x: 0.08, y: 0.27, kind: 1, palette: 'stratosphere', scale: 0.32, speed: 0.0052, alpha: 0.34, flip: false },
      { x: 0.54, y: 0.24, kind: 3, palette: 'stratosphere', scale: 0.38, speed: 0.0042, alpha: 0.28, flip: true },
      { x: 0.88, y: 0.31, kind: 1, palette: 'stratosphere', scale: 0.28, speed: 0.0061, alpha: 0.30, flip: true },

      // Mid twilight rose-lavender cloud sea (indices 2, 3, 1)
      { x: 0.18, y: 0.43, kind: 2, palette: 'twilight', scale: 0.34, speed: 0.0075, alpha: 0.46, flip: false },
      { x: 0.68, y: 0.40, kind: 3, palette: 'twilight', scale: 0.42, speed: 0.0064, alpha: 0.36, flip: false },
      { x: 0.42, y: 0.50, kind: 1, palette: 'twilight', scale: 0.36, speed: 0.0086, alpha: 0.30, flip: true },
      { x: 0.94, y: 0.48, kind: 2, palette: 'twilight', scale: 0.38, speed: 0.0070, alpha: 0.44, flip: true },

      // Lower golden-hour sunlit cumulus & drifting mist (indices 0, 2, 3)
      { x: 0.04, y: 0.62, kind: 2, palette: 'golden', scale: 0.36, speed: 0.0096, alpha: 0.42, flip: false },
      { x: 0.48, y: 0.67, kind: 3, palette: 'mist', scale: 0.48, speed: 0.0115, alpha: 0.28, flip: false },
      { x: 0.80, y: 0.61, kind: 0, palette: 'golden', scale: 0.30, speed: 0.0082, alpha: 0.38, flip: true },
      { x: 0.24, y: 0.77, kind: 3, palette: 'mist', scale: 0.44, speed: 0.0138, alpha: 0.24, flip: true },
      { x: 0.72, y: 0.79, kind: 2, palette: 'golden', scale: 0.26, speed: 0.0108, alpha: 0.34, flip: false },
      // Subtle foreground wide mist veil sweeping slowly across lower clouds
      { x: 0.35, y: 0.84, kind: 3, palette: 'mist', scale: 0.58, speed: 0.0165, alpha: 0.19, flip: false },
    ];
    this.clouds = cloudConfigs.map((c, idx) => ({
      ...c,
      bobPhase: idx * 1.37,
      bobAmp: 2.5 + (idx % 3) * 1.8,
    }));

    // 3. Volumetric Golden God-Rays emanating directly from the painted sunrise (0.27, 0.76)
    const rayAngles = [-1.22, -1.04, -0.88, -0.72, -0.54, -0.36, -0.18];
    this.godRays = rayAngles.map((ang, i) => ({
      angle: ang,
      spread: 0.065 + (i % 3) * 0.028,
      length: 0.42 + (i % 2) * 0.14,
      speed: 0.35 + i * 0.07,
      phase: i * 1.15,
      strength: 0.085 + (i % 3) * 0.028,
    }));

    // 4. Shimmering Aurora Borealis Ribbons synced with the upper sky painting
    this.auroraCurtains = [
      { xStart: 0.24, xEnd: 0.98, yBase: 0.145, height: 0.17, rgb1: [58, 245, 204], rgb2: [120, 214, 255], alpha: 0.16, spd: 0.44, freq: 5.8, ph: 0.4 },
      { xStart: 0.36, xEnd: 0.94, yBase: 0.120, height: 0.15, rgb1: [188, 114, 255], rgb2: [96, 240, 216], alpha: 0.13, spd: -0.32, freq: 4.8, ph: 2.1 },
      { xStart: 0.02, xEnd: 0.62, yBase: 0.160, height: 0.12, rgb1: [72, 224, 216], rgb2: [134, 172, 255], alpha: 0.08, spd: 0.26, freq: 4.2, ph: 4.3 },
    ];

    // 5. Floating luminous atmospheric motes (sunlit pollen below, stardust above)
    for (let i = 0; i < 62; i++) {
      this.motes.push({
        x: Math.random(),
        y: Math.random(),
        vx: (Math.random() - 0.35) * 0.008,
        vy: -(0.004 + Math.random() * 0.011),
        r: 1.0 + Math.random() * 2.2,
        ph: Math.random() * Math.PI * 2,
        tw: 1.6 + Math.random() * 2.6,
      });
    }

    // 6. Warm floating twilight sky lanterns gently ascending from the hilltop cafe & valley
    for (let i = 0; i < 11; i++) {
      this.lanterns.push({
        x: 0.14 + Math.random() * 0.72,
        y: 0.42 + Math.random() * 0.46,
        speed: 0.005 + Math.random() * 0.008,
        sway: Math.random() * Math.PI * 2,
        r: 2.8 + Math.random() * 2.6,
      });
    }

    // 7. Distant sunlit soaring birds gliding gracefully above the meadow valley
    for (let i = 0; i < 5; i++) {
      this.birds.push({
        x: Math.random(),
        y: 0.64 + Math.random() * 0.14,
        speed: 0.012 + Math.random() * 0.010,
        size: 3.5 + Math.random() * 2.5,
        flapPhase: Math.random() * Math.PI * 2,
        flapSpeed: 4.5 + Math.random() * 2.5,
      });
    }
  }

  /**
   * Approximate normalized Y of the curved atmospheric horizon limb in tahta-bg-16x9.jpg
   */
  _getAtmosphereLimbY(nx) {
    const dx = nx - 0.5;
    return 0.220 + dx * dx * 0.54;
  }

  _bindUi() {
    window.addEventListener('resize', () => this.resize(), { passive: true });
    window.addEventListener('message', (e) => {
      if (e.data && e.data.type === 'bulut-board-vis') {
        this.paused = !e.data.visible;
        if (!this.paused) this.lastTs = performance.now();
      }
    });
    if (!this.isMobile) {
      window.addEventListener('pointermove', (e) => {
        if (this.w > 0 && this.h > 0) {
          this.ptrX = (e.clientX / this.w - 0.5) * 2;
          this.ptrY = (e.clientY / this.h - 0.5) * 2;
        }
      }, { passive: true });
    }

    // In-page Room Switcher Modal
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
    const qrToggleBtn = document.getElementById('qrToggleBtn');
    const sideQrCard = document.getElementById('sideQrCard');
    const syncQrBtnState = () => {
      const open = Boolean(sideQrCard && !sideQrCard.classList.contains('hidden'));
      qrToggleBtn?.classList.toggle('active', open);
      qrToggleBtn?.setAttribute('aria-pressed', String(open));
    };
    const toggleSideQr = (forceOpen) => {
      if (!sideQrCard) return;
      const nextOpen = typeof forceOpen === 'boolean' ? forceOpen : sideQrCard.classList.contains('hidden');
      sideQrCard.classList.toggle('hidden', !nextOpen);
      syncQrBtnState();
      this._recomputeActorLayouts();
    };
    syncQrBtnState();

    qrToggleBtn?.addEventListener('click', () => toggleSideQr());
    document.getElementById('sideQrCloseBtn')?.addEventListener('click', () => toggleSideQr(false));
    document.getElementById('sideQrZoomBtn')?.addEventListener('click', () => modal.classList.remove('hidden'));
    document.getElementById('qrModalClose').addEventListener('click', () => modal.classList.add('hidden'));
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.classList.add('hidden');
    });

    const moreBtn = document.getElementById('moreBtn');
    const moreMenu = document.getElementById('moreMenu');
    const passModal = document.getElementById('passModal');
    const passInput = document.getElementById('adminPassInput');
    const passErr = document.getElementById('adminPassErr');

    const submitPass = () => {
      if (passInput.value === 'bulut123') {
        this.moreUnlocked = true;
        document.body.classList.add('admin-unlocked');
        passErr.textContent = '';
        passInput.value = '';
        passModal.classList.add('hidden');
        moreMenu.classList.remove('hidden');
        moreBtn.setAttribute('aria-expanded', 'true');
      } else {
        passErr.textContent = 'Hatalı şifre';
        passInput.value = '';
        passInput.focus();
      }
    };

    document.getElementById('passModalSubmit').addEventListener('click', submitPass);
    document.getElementById('passModalCancel').addEventListener('click', () => {
      passErr.textContent = '';
      passInput.value = '';
      passModal.classList.add('hidden');
    });
    passInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') submitPass();
      else if (e.key === 'Escape') passModal.classList.add('hidden');
    });
    passModal.addEventListener('click', (e) => {
      if (e.target === passModal) passModal.classList.add('hidden');
    });

    moreBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!this.moreUnlocked) {
        passErr.textContent = '';
        passInput.value = '';
        passModal.classList.remove('hidden');
        setTimeout(() => passInput.focus(), 30);
        return;
      }
      const willOpen = moreMenu.classList.contains('hidden');
      moreMenu.classList.toggle('hidden', !willOpen);
      moreBtn.setAttribute('aria-expanded', String(willOpen));
    });
    document.addEventListener('click', () => {
      moreMenu.classList.add('hidden');
      moreBtn.setAttribute('aria-expanded', 'false');
    });

    const podiumPanel = document.getElementById('podiumPanel');
    const mobileMq = window.matchMedia('(max-width: 768px)');
    if (mobileMq.matches) {
      podiumPanel.classList.add('hidden');
    }
    mobileMq.addEventListener?.('change', (ev) => {
      if (ev.matches) {
        podiumPanel.classList.add('hidden');
      } else {
        podiumPanel.classList.remove('hidden');
      }
      this._renderPodium(this._getVisiblePlayers());
      this._recomputeActorLayouts();
    });

    document.getElementById('podiumToggleBtn').addEventListener('click', () => {
      podiumPanel.classList.toggle('hidden');
      this._recomputeActorLayouts();
    });

    document.getElementById('podiumCloseBtn')?.addEventListener('click', () => {
      podiumPanel.classList.add('hidden');
      this._recomputeActorLayouts();
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && mobileMq.matches && !podiumPanel.classList.contains('hidden')) {
        podiumPanel.classList.add('hidden');
      }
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

    // Desktop-only Grand Finale Finisher controls
    document.getElementById('finaleBtn')?.addEventListener('click', () => {
      this._triggerFinale();
    });

    document.getElementById('finaleTestBtn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      moreMenu.classList.add('hidden');
      moreBtn.setAttribute('aria-expanded', 'false');
      this._triggerFinale();
    });

    document.getElementById('finaleReplayBtn')?.addEventListener('click', () => {
      this._triggerFinale();
    });

    document.getElementById('finaleExitBtn')?.addEventListener('click', () => {
      this._exitFinale();
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.finale.active) {
        this._exitFinale();
      }
    });
  }

  _hasAnySummitPlayer(players) {
    const topIdx = ALT_BANDS.length - 1;
    return players.some((p) => Boolean(p.done) || (Number(p.lvl) || 0) >= topIdx || (Number(p.alt) || 0) >= 0.96);
  }

  _updateFinaleButtonVisibility(players) {
    const btn = document.getElementById('finaleBtn');
    if (!btn) return;
    const eligible = !this._isMobile() && !this.finale.active && this._hasAnySummitPlayer(players);
    this.summitReached = eligible;
    btn.classList.toggle('hidden', !eligible);
  }

  _triggerFinale() {
    if (this._isMobile()) return;
    document.getElementById('qrModal')?.classList.add('hidden');
    document.getElementById('roomModal')?.classList.add('hidden');
    document.getElementById('passModal')?.classList.add('hidden');
    document.getElementById('finaleControls')?.classList.add('hidden');
    document.body.classList.add('finale-active');

    this.finale.start({
      actors: this.actors.values(),
      room: this.room,
      w: this.w,
      h: this.h,
      onRevealControls: () => {
        document.getElementById('finaleControls')?.classList.remove('hidden');
      },
    });
  }

  _exitFinale() {
    this.finale.stop();
    document.body.classList.remove('finale-active');
    document.getElementById('finaleControls')?.classList.add('hidden');
    this._updateFinaleButtonVisibility(this._getVisiblePlayers());
  }

  _refreshQr() {
    const url = getJoinUrl(this.room);
    const roomLabel = document.getElementById('roomCodeLabel');
    if (roomLabel) roomLabel.textContent = this.room;
    else document.getElementById('roomPillBtn').textContent = `Oda: ${this.room}`;
    document.getElementById('podiumRoomLabel').textContent = this.room;
    document.getElementById('inlineQrUrl').textContent = url;
    document.getElementById('modalQrUrl').textContent = url;
    const sideQrUrlEl = document.getElementById('sideQrUrl');
    if (sideQrUrlEl) sideQrUrlEl.textContent = url;
    renderQrToCanvas(document.getElementById('inlineQrCanvas'), url, 190);
    const sideQrCanvas = document.getElementById('sideQrCanvas');
    if (sideQrCanvas) renderQrToCanvas(sideQrCanvas, url, 190);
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
    // Map altitude 0.0 -> 86% (just above hilltop cafe meadow), 1.0 -> 12% (aurora space crown)
    return lerp(this.h * 0.86, this.h * 0.12, clamp(normAlt, 0, 1));
  }

  _isMobile() {
    return this.w <= 768;
  }

  _getSafeStarBounds() {
    if (this._isMobile()) {
      const leftMin = Math.min(this.w * 0.24, 92);
      const rightMax = Math.max(leftMin + 40, this.w - 44);
      return { leftMin, rightMax };
    }
    const leftMin = Math.min(this.w * 0.20, 148);
    let rightMax = this.w - 86;
    for (const id of ['podiumPanel', 'sideQrCard']) {
      const panel = document.getElementById(id);
      if (panel && !panel.classList.contains('hidden')) {
        const rect = panel.getBoundingClientRect();
        if (rect.width > 0) {
          rightMax = Math.min(rightMax, rect.left - 88);
        }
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

    const countNumEl = document.getElementById('playerCountNum');
    if (countNumEl) countNumEl.textContent = String(players.length);
    else document.getElementById('playerCountPill').textContent = `${players.length} Kurye`;
    document.getElementById('emptyBanner').classList.toggle('hidden', players.length > 0);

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
          hashVal: h,
          layoutSlotFrac: slotFrac,
          layoutYOff: 0,
          curYOff: 0,
          bandCount: 1,
          drawX: x0,
          drawY: y0,
          curAlt: p.alt,
          targetAlt: p.alt,
          phase: (h % 628) / 100,
          trail: [],
          pulse: 1.1,
        });
        this._spawnCelestialBurst(x0, y0, p.color, 22, false);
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
          existing.pulse = justFinished ? 1.8 : 1.35;
          const sx = existing.drawX ?? this._slotToSafeX(existing.layoutSlotFrac ?? existing.slotFrac);
          const sy = this._altToY(existing.curAlt) + (existing.curYOff || 0);
          this._spawnCelestialBurst(sx, sy, p.color, justFinished ? 44 : 20, justFinished);
        }
      }
    });

    for (const id of Array.from(this.actors.keys())) {
      if (!seen.has(id)) this.actors.delete(id);
    }

    this._renderPodium(players);
    this._recomputeActorLayouts();
    this._updateFinaleButtonVisibility(players);
  }

  /**
   * Crowded-classroom anti-overlap layout (supports 20-40+ students on same altitude band!).
   * Groups stars by altitude band, sorts deterministically by player hash, and arranges
   * them in honeycomb-staggered rows within safe bounds so name pills never overlap or clip.
   */
  _recomputeActorLayouts() {
    if (this.actors.size === 0) return;
    const isMob = this._isMobile();
    const { leftMin, rightMax } = this._getSafeStarBounds();
    const availW = Math.max(80, rightMax - leftMin);
    const minColW = isMob ? 94 : 124;
    const maxCols = Math.max(1, Math.floor(availW / minColW));
    const baseRowStep = isMob ? 42 : 48;
    const yMinSafe = isMob ? 64 : 78;
    const yMaxSafe = Math.max(yMinSafe + 60, this.h - (isMob ? 46 : 54));

    const groups = new Map();
    for (const actor of this.actors.values()) {
      const bandKey = Math.round((actor.targetAlt || 0) * 100);
      if (!groups.has(bandKey)) groups.set(bandKey, []);
      groups.get(bandKey).push(actor);
    }

    for (const list of groups.values()) {
      list.sort((a, b) => (a.hashVal || 0) - (b.hashVal || 0) || String(a.id).localeCompare(String(b.id)));
      const n = list.length;
      const baseY = this._altToY(list[0].targetAlt || 0);

      if (n === 1) {
        const a = list[0];
        a.layoutSlotFrac = a.slotFrac;
        a.layoutYOff = 0;
        a.bandCount = 1;
        continue;
      }

      const numRows = Math.ceil(n / maxCols);
      const colsPerRow = Math.ceil(n / numRows);
      // Compress row spacing gracefully only when an extreme crowd packs one band
      const rowStep = numRows <= 3 ? baseRowStep : Math.max(isMob ? 34 : 38, Math.min(baseRowStep, (this.h * 0.42) / numRows));
      const totalSpanH = (numRows - 1) * rowStep;

      // Center vertically around altitude line, then shift away from top HUD / bottom edge if needed
      let topRowY = baseY - totalSpanH * 0.5;
      if (topRowY + totalSpanH > yMaxSafe) topRowY = yMaxSafe - totalSpanH;
      if (topRowY < yMinSafe) topRowY = yMinSafe;

      for (let i = 0; i < n; i++) {
        const a = list[i];
        const row = Math.floor(i / colsPerRow);
        const col = i % colsPerRow;
        const rowStart = row * colsPerRow;
        const rowCount = Math.min(colsPerRow, n - rowStart);

        // Spread cleanly across [0..1]; alternate rows get a gentle honeycomb offset
        let frac;
        if (rowCount === 1) {
          frac = 0.5;
        } else {
          const pad = numRows > 1 && row % 2 === 1 ? 0.5 / rowCount : 0;
          frac = ((col + 0.5) / rowCount) * (1 - pad * 0.5) + pad * 0.25;
        }
        // Subtle organic vertical shimmer when on a single row so stars feel alive, not stiff
        const organicWave = numRows === 1 ? (i % 2 === 0 ? -5 : 5) : 0;
        const targetY = clamp(topRowY + row * rowStep + organicWave, yMinSafe, yMaxSafe);

        a.layoutSlotFrac = clamp(frac, 0.02, 0.98);
        a.layoutYOff = targetY - baseY;
        a.bandCount = n;
      }
    }
  }

  _renderPodium(players) {
    const listEl = document.getElementById('podiumList');
    if (!players.length) {
      listEl.innerHTML = '<div class="podium-empty">QR kodu okutup oyuna katılanlar burada canlı parlayacak ✨</div>';
      return;
    }
    const sorted = players
      .slice()
      .sort((a, b) => Number(b.done) - Number(a.done) || b.stars - a.stars || b.alt - a.alt);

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

  _spawnCelestialBurst(x, y, color, count = 20, grand = false) {
    // Expanding celestial light ring
    this.shockwaves.push({
      x,
      y,
      color,
      r: 8,
      maxR: grand ? 120 : 68,
      life: 1,
      speed: grand ? 1.05 : 1.45,
    });
    if (grand) {
      this.shockwaves.push({
        x,
        y,
        color: '#fff6d6',
        r: 4,
        maxR: 165,
        life: 1,
        speed: 0.78,
      });
    }

    // Sparkling radial stardust shards
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.28;
      const spd = (grand ? 75 : 48) + Math.random() * (grand ? 155 : 110);
      this.bursts.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - (grand ? 18 : 6),
        r: 1.6 + Math.random() * 3.0,
        color: i % 3 === 0 ? '#ffffff' : i % 5 === 0 ? '#ffe7a3' : color,
        life: 0.75 + Math.random() * 0.65,
        maxLife: 1.4,
        spark: i % 2 === 0,
      });
    }
  }

  _spawnShootingStar() {
    const startX = 0.08 + Math.random() * 0.68;
    const startY = 0.02 + Math.random() * 0.13;
    const ang = 0.26 + Math.random() * 0.26; // graceful downward-right streak
    const spd = 0.34 + Math.random() * 0.22;
    this.shootingStars.push({
      x: startX,
      y: startY,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd * 0.58,
      len: 0.08 + Math.random() * 0.07,
      life: 1.0,
      decay: 1.15 + Math.random() * 0.5,
      color: Math.random() < 0.35 ? '#a5f3fc' : '#ffffff',
    });
  }

  resize() {
    this.isMobile = window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth <= 820;
    this.dpr = this.isMobile ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = Math.floor(this.w * this.dpr);
    this.canvas.height = Math.floor(this.h * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // Size offscreen low-res aurora buffer (smooth soft upscaling -> 95% less GPU fill!)
    this._auroraCanvas.width = this.isMobile ? 220 : 340;
    this._auroraCanvas.height = this.isMobile ? 76 : 112;
    this._auroraLastUpdate = -1;

    this._bgBaseReady = false;
    this._bakeStaticBgIfNeeded();
    this._bakeStaticOverlay();
    this._recomputeActorLayouts();
  }

  _startLoop() {
    const tick = (ts) => {
      requestAnimationFrame(tick);
      if (document.hidden || this.paused) {
        this.lastTs = ts;
        return;
      }
      if (this.isMobile) {
        const minInterval = this._avgRenderMs > 13 ? 33 : 24;
        if (ts - this._lastFrameTime < minInterval) return;
      }
      this._lastFrameTime = ts;
      const dt = Math.min(0.05, (ts - this.lastTs) / 1000);
      this.lastTs = ts;
      const t0 = performance.now();
      this._update(dt);
      this._render();
      const elapsed = performance.now() - t0;
      this._avgRenderMs = this._avgRenderMs * 0.9 + elapsed * 0.1;
    };
    requestAnimationFrame(tick);
  }

  _update(dt) {
    this.time += dt;
    if (this.finale.active) {
      this.finale.update(dt, this.w, this.h);
    }
    if (this.bgReady && this.bgFade < 1) {
      this.bgFade = Math.min(1, this.bgFade + dt * 2.2);
    }

    // Silky smooth pointer drift damping
    this.curPtrX = lerp(this.curPtrX, this.ptrX, Math.min(1, dt * 2.2));
    this.curPtrY = lerp(this.curPtrY, this.ptrY, Math.min(1, dt * 2.2));

    // Drift volumetric clouds across the 16:9 sky
    for (const c of this.clouds) {
      c.x += c.speed * dt;
      if (c.x > 1.32) c.x = -0.32;
    }

    // Periodic majestic shooting stars in the upper cosmos
    this.nextMeteorIn -= dt;
    if (this.nextMeteorIn <= 0) {
      this._spawnShootingStar();
      this.nextMeteorIn = 4.2 + Math.random() * 6.5;
    }
    for (let i = this.shootingStars.length - 1; i >= 0; i--) {
      const m = this.shootingStars[i];
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.life -= m.decay * dt;
      if (m.life <= 0) this.shootingStars.splice(i, 1);
    }

    // Floating atmospheric motes
    for (const m of this.motes) {
      m.x += (m.vx + Math.sin(this.time * 0.6 + m.ph) * 0.0025) * dt;
      m.y += m.vy * dt;
      if (m.y < -0.02) {
        m.y = 1.02;
        m.x = Math.random();
      }
      if (m.x > 1.03) m.x = -0.03;
      if (m.x < -0.03) m.x = 1.03;
    }

    // Rising twilight lanterns
    for (const l of this.lanterns) {
      l.y -= l.speed * dt;
      if (l.y < 0.34) {
        l.y = 0.90 + Math.random() * 0.06;
        l.x = 0.16 + Math.random() * 0.68;
      }
    }

    // Distant soaring valley birds
    for (const b of this.birds) {
      b.x += b.speed * dt;
      if (b.x > 1.12) {
        b.x = -0.12;
        b.y = 0.62 + Math.random() * 0.16;
      }
    }

    // Live student star actors
    const { leftMin, rightMax } = this._getSafeStarBounds();
    for (const actor of this.actors.values()) {
      const diff = actor.targetAlt - actor.curAlt;
      actor.curAlt += diff * Math.min(1, dt * 2.6);
      actor.curYOff = lerp(actor.curYOff ?? 0, actor.layoutYOff ?? 0, Math.min(1, dt * 4.2));
      actor.pulse = Math.max(0, actor.pulse - dt * 1.25);

      const crowded = (actor.bandCount || 1) >= 6;
      const swayX = crowded ? 3.5 : 10;
      const swayY = crowded ? 2.2 : 4.5;
      const baseTargetX = lerp(leftMin, rightMax, clamp(actor.layoutSlotFrac ?? actor.slotFrac ?? 0.5, 0, 1));
      const desiredX = clamp(baseTargetX + Math.sin(this.time * 0.85 + actor.phase) * swayX, leftMin, rightMax);
      const x = actor.drawX === undefined ? desiredX : lerp(actor.drawX, desiredX, Math.min(1, dt * 5));
      const y = this._altToY(actor.curAlt) + (actor.curYOff || 0) + Math.cos(this.time * 1.25 + actor.phase) * swayY;
      actor.drawX = x;
      actor.drawY = y;

      if (Math.abs(diff) > 0.004 || actor.trail.length > 0) {
        if (Math.abs(diff) > 0.004) {
          actor.trail.push({ x, y, life: 1 });
          if (actor.trail.length > 28) actor.trail.shift();
        }
        for (let i = actor.trail.length - 1; i >= 0; i--) {
          actor.trail[i].life -= dt * 1.9;
          if (actor.trail[i].life <= 0) actor.trail.splice(i, 1);
        }
      }
    }

    // Shockwave rings
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt * sw.speed;
      if (sw.life <= 0) {
        this.shockwaves.splice(i, 1);
        continue;
      }
      sw.r = lerp(sw.maxR, 8, sw.life * sw.life);
    }

    // Burst sparks
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.bursts.splice(i, 1);
        continue;
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vx *= Math.pow(0.24, dt);
      b.vy *= Math.pow(0.24, dt);
    }
  }

  /**
   * Computes exact 16:9 cover rectangle with silky subtle cinematic breathing
   */
  _computeBgRect() {
    const w = this.w;
    const h = this.h;
    const imgW = this.bgImage ? this.bgImage.naturalWidth : 16;
    const imgH = this.bgImage ? this.bgImage.naturalHeight : 9;

    // Gentle cinematic camera breathing (1.022 .. 1.036) so edges never expose gaps
    const breath = 1.026 + Math.sin(this.time * 0.16) * 0.008;
    const baseScale = Math.max(w / imgW, h / imgH) * breath;
    const drawW = imgW * baseScale;
    const drawH = imgH * baseScale;

    const maxOffX = Math.max(0, (drawW - w) * 0.42);
    const maxOffY = Math.max(0, (drawH - h) * 0.42);
    const driftX = Math.sin(this.time * 0.11) * Math.min(6, maxOffX * 0.4) - this.curPtrX * Math.min(10, maxOffX);
    const driftY = Math.cos(this.time * 0.09) * Math.min(4, maxOffY * 0.4) - this.curPtrY * Math.min(6, maxOffY);

    const x = (w - drawW) / 2 + driftX;
    const y = (h - drawH) / 2 + driftY;
    this.bgRect = { x, y, w: drawW, h: drawH };
    return this.bgRect;
  }

  _bgPoint(nx, ny) {
    return {
      x: this.bgRect.x + nx * this.bgRect.w,
      y: this.bgRect.y + ny * this.bgRect.h,
    };
  }

  _render() {
    const ctx = this.ctx;
    const w = this.w;
    const h = this.h;
    const inFinale = this.finale.active;
    const earthBlend = inFinale ? this.finale.getEarthBlend() : 1;
    const earthLiftY = inFinale ? this.finale.getEarthLiftOffset(h) : 0;

    if (earthBlend > 0.005) {
      ctx.save();
      if (earthLiftY !== 0) {
        ctx.translate(0, earthLiftY);
      }

      // 0. Deep fallback sky gradient (shown briefly while 16:9 painting loads)
      if (!this.bgReady || this.bgFade < 1) {
        const sky = ctx.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0.00, '#050b1f');
        sky.addColorStop(0.24, '#132856');
        sky.addColorStop(0.50, '#72527c');
        sky.addColorStop(0.75, '#6cb4db');
        sky.addColorStop(1.00, '#5a8e4c');
        ctx.fillStyle = sky;
        ctx.fillRect(0, -earthLiftY, w, h + earthLiftY);
      }

      // 1. Majestic 16:9 Ground-to-Sky Panoramic Matte Painting
      if (this.isMobile && this._bgBaseReady) {
        ctx.save();
        ctx.globalAlpha = this.bgFade;
        ctx.drawImage(this._bgBaseCache, 0, 0, w, h);
        ctx.restore();
      } else {
        const rect = this._computeBgRect();
        if (this.bgReady && this.bgImage) {
          ctx.save();
          ctx.globalAlpha = this.bgFade;
          ctx.drawImage(this.bgImage, rect.x, rect.y, rect.w, rect.h);
          ctx.restore();
        }
      }

      // 2. Cosmic Deep-Space Twinkling Stars, Lunar Halo & Shooting Meteors (Upper Band)
      this._drawCosmicLayer(ctx);

      // 3. Living Shimmering Aurora Borealis Curtains (Top Stratosphere Crown — offscreen soft buffer!)
      this._drawAuroraCurtains(ctx);

      // 4. Atmospheric Limb Luminescence + Dynamic Volumetric Golden God-Rays (Sunrise Anchor)
      this._drawSunbeamsAndAtmosphere(ctx);

      // 5. Multi-Depth Moving Volumetric Painterly Clouds (Nano Banana Sprites!)
      this._drawVolumetricClouds(ctx);

      // 6. Living World Details: Hilltop Cafe Hearth Glow, Distant Birds, Twilight Lanterns & Luminous Motes
      this._drawLivingDetails(ctx);

      if (!inFinale) {
        // 7 & 8. Pre-baked Cinematic Vignette + Left-Margin Altitude Scale (1 single drawImage!)
        if (!this._overlayStaticReady) this._bakeStaticOverlay();
        ctx.drawImage(this._overlayStaticCache, 0, 0, w, h);
      }

      ctx.restore();
    }

    if (inFinale) {
      // 5-Act PC Grand Space Finale Cinema Layer!
      this.finale.render(ctx, w, h);
      return;
    }

    // 9. ALL LIVE STUDENTS AS RADIANT CELESTIAL BEACON STARS!
    this._drawPlayerStars(ctx);

    // 10. Celestial Shockwaves & Sparkle Bursts
    this._drawShockwavesAndBursts(ctx);
  }

  _drawCosmicLayer(ctx) {
    ctx.save();

    // Subtle breathing halo anchored right on the painted crescent moon (0.616, 0.100) via cached sprite!
    const moon = this._bgPoint(0.616, 0.100);
    const moonPulse = 0.85 + 0.15 * Math.sin(this.time * 0.9);
    const moonR = Math.min(this.bgRect.w, this.bgRect.h) * 0.11;
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = moonPulse;
    ctx.drawImage(this._glowSprites.moon, moon.x - moonR, moon.y - moonR, moonR * 2, moonR * 2);

    // Twinkling pinpoint cosmic stars
    const starStep = this.isMobile ? 2 : 1;
    for (let i = 0; i < this.starsBg.length; i += starStep) {
      const s = this.starsBg[i];
      const p = this._bgPoint(s.x, s.y);
      const a = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(this.time * s.tw + s.ph), 1.6);
      ctx.globalAlpha = a * 0.92;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, s.r, 0, Math.PI * 2);
      ctx.fill();

      // Occasional delicate 4-point sparkle cross on brighter stars
      if (s.flare && a > 0.72) {
        const fl = s.r * 4.4 * a;
        ctx.strokeStyle = s.color;
        ctx.lineWidth = 0.75;
        ctx.beginPath();
        ctx.moveTo(p.x - fl, p.y);
        ctx.lineTo(p.x + fl, p.y);
        ctx.moveTo(p.x, p.y - fl);
        ctx.lineTo(p.x, p.y + fl);
        ctx.stroke();
      }
    }

    // Graceful shooting stars / meteors streaking through the stratosphere
    for (const m of this.shootingStars) {
      const head = this._bgPoint(m.x, m.y);
      const tail = this._bgPoint(m.x - m.vx * m.len * 2.2, m.y - m.vy * m.len * 2.2);
      const alpha = Math.sin(clamp(m.life, 0, 1) * Math.PI);
      const grad = ctx.createLinearGradient(head.x, head.y, tail.x, tail.y);
      grad.addColorStop(0, `rgba(255, 255, 255, ${0.95 * alpha})`);
      grad.addColorStop(0.28, m.color === '#a5f3fc' ? `rgba(165, 243, 252, ${0.55 * alpha})` : `rgba(220, 238, 255, ${0.55 * alpha})`);
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.globalAlpha = 1;
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2.1;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(head.x, head.y);
      ctx.lineTo(tail.x, tail.y);
      ctx.stroke();

      // Tiny blazing meteor head
      ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
      ctx.beginPath();
      ctx.arc(head.x, head.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  _drawAuroraCurtains(ctx) {
    // Render aurora into a low-res offscreen buffer at ~18 FPS and softly upscale -> 95% faster & silkier!
    const aw = this._auroraCanvas.width;
    const ah = this._auroraCanvas.height;
    if (aw > 1 && ah > 1 && (this._auroraLastUpdate < 0 || this.time - this._auroraLastUpdate >= 0.055)) {
      this._auroraLastUpdate = this.time;
      const actx = this._auroraCtx;
      actx.clearRect(0, 0, aw, ah);
      actx.save();
      actx.globalCompositeOperation = 'screen';

      const regionH = 0.28; // top 28% of bgRect height
      const steps = this.isMobile ? 12 : 18;

      for (let idx = 0; idx < this.auroraCurtains.length; idx++) {
        const c = this.auroraCurtains[idx];
        const x0 = c.xStart * aw;
        const x1 = c.xEnd * aw;
        const spanW = x1 - x0;
        const colW = (spanW / steps) * 2.5;
        const baseY = (c.yBase / regionH) * ah;
        const curH = (c.height / regionH) * ah;

        for (let i = 1; i < steps; i++) {
          const f = i / steps;
          const env = Math.pow(Math.sin(f * Math.PI), 1.85);
          if (env < 0.02) continue;

          const x = lerp(x0, x1, f);
          const wave =
            Math.sin(f * c.freq + this.time * c.spd + c.ph) * (ah * 0.08) +
            Math.cos(f * (c.freq * 1.65) - this.time * (c.spd * 0.72) + idx) * (ah * 0.04);
          const shimmer = 0.62 + 0.38 * Math.sin(this.time * 1.25 + i * 0.75 + idx * 2.1);
          const yBot = baseY + wave * env;
          const pillarH = curH * (0.45 + 0.55 * env) * (0.82 + 0.18 * shimmer);
          const a1 = c.alpha * env * shimmer * 1.35;
          const a2 = a1 * 0.48;

          const grad = actx.createLinearGradient(x, yBot + 4, x, yBot - pillarH);
          grad.addColorStop(0.0, `rgba(${c.rgb1[0]}, ${c.rgb1[1]}, ${c.rgb1[2]}, 0)`);
          grad.addColorStop(0.24, `rgba(${c.rgb1[0]}, ${c.rgb1[1]}, ${c.rgb1[2]}, ${a1})`);
          grad.addColorStop(0.64, `rgba(${c.rgb2[0]}, ${c.rgb2[1]}, ${c.rgb2[2]}, ${a2})`);
          grad.addColorStop(1.0, `rgba(${c.rgb2[0]}, ${c.rgb2[1]}, ${c.rgb2[2]}, 0)`);

          actx.fillStyle = grad;
          actx.beginPath();
          actx.ellipse(x, yBot - pillarH * 0.45, colW * 0.58, pillarH * 0.58, 0, 0, Math.PI * 2);
          actx.fill();
        }
      }
      actx.restore();
    }

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.drawImage(this._auroraCanvas, this.bgRect.x, this.bgRect.y, this.bgRect.w, this.bgRect.h * 0.28);
    ctx.restore();
  }

  _drawSunbeamsAndAtmosphere(ctx) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    // 1. Subtle luminous pulse along Earth's curved blue atmospheric horizon limb (pre-baked on mobile!)
    if (!this.isMobile) {
      const limbCenter = this._bgPoint(0.5, 0.215);
      const limbPulse = 0.78 + 0.22 * Math.sin(this.time * 0.55);
      const limbGrad = ctx.createRadialGradient(
        limbCenter.x,
        limbCenter.y + this.bgRect.h * 0.68,
        this.bgRect.h * 0.62,
        limbCenter.x,
        limbCenter.y + this.bgRect.h * 0.68,
        this.bgRect.h * 0.74
      );
      limbGrad.addColorStop(0.0, 'rgba(120, 210, 255, 0)');
      limbGrad.addColorStop(0.52, `rgba(135, 218, 255, ${0.13 * limbPulse})`);
      limbGrad.addColorStop(0.72, `rgba(190, 238, 255, ${0.08 * limbPulse})`);
      limbGrad.addColorStop(1.0, 'rgba(120, 210, 255, 0)');
      ctx.fillStyle = limbGrad;
      ctx.fillRect(0, 0, this.w, this.h * 0.44);
    }

    // 2. Dynamic Golden Crepuscular God-Rays radiating from painted sun at (0.326, 0.755)
    const sun = this._bgPoint(0.326, 0.755);
    const diag = Math.hypot(this.bgRect.w, this.bgRect.h);

    // Warm breathing solar core halo via cached sprite!
    const sunPulse = 0.88 + 0.12 * Math.sin(this.time * 0.75);
    const sunR = diag * 0.24;
    ctx.globalAlpha = sunPulse;
    ctx.drawImage(this._glowSprites.sun, sun.x - sunR, sun.y - sunR, sunR * 2, sunR * 2);
    ctx.globalAlpha = 1;

    // Sweeping crepuscular light shafts
    const rayStep = this.isMobile ? 2 : 1;
    for (let i = 0; i < this.godRays.length; i += rayStep) {
      const ray = this.godRays[i];
      const shimmer = 0.55 + 0.45 * Math.sin(this.time * ray.speed + ray.phase);
      const aCenter = ray.angle + Math.sin(this.time * 0.18 + ray.phase) * 0.025;
      const a1 = aCenter - ray.spread;
      const a2 = aCenter + ray.spread;
      const len = diag * ray.length;

      const gx = sun.x + Math.cos(aCenter) * len;
      const gy = sun.y + Math.sin(aCenter) * len;
      const rg = ctx.createLinearGradient(sun.x, sun.y, gx, gy);
      rg.addColorStop(0.0, `rgba(255, 244, 206, ${ray.strength * shimmer})`);
      rg.addColorStop(0.45, `rgba(255, 220, 158, ${ray.strength * 0.52 * shimmer})`);
      rg.addColorStop(1.0, 'rgba(255, 210, 140, 0)');

      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.moveTo(sun.x, sun.y);
      ctx.lineTo(sun.x + Math.cos(a1) * len, sun.y + Math.sin(a1) * len);
      ctx.lineTo(sun.x + Math.cos(a2) * len, sun.y + Math.sin(a2) * len);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  _drawVolumetricClouds(ctx) {
    if (!this.cloudSprites) return;
    ctx.save();

    for (let i = 0; i < this.clouds.length; i++) {
      if (this.isMobile && i % 3 === 2) continue;
      const c = this.clouds[i];
      const set = this.cloudSprites[c.palette];
      if (!set) continue;
      const sprite = set[c.kind % set.length];
      if (!sprite) continue;

      const px = this.bgRect.x + c.x * this.bgRect.w;
      const bob = Math.sin(this.time * 0.42 + c.bobPhase) * c.bobAmp;
      const py = this.bgRect.y + c.y * this.bgRect.h + bob;

      const drawW = this.bgRect.w * c.scale;
      const drawH = drawW * (sprite.height / sprite.width);

      // Gentle edge fade so clouds never pop harshly at extreme margins
      const edgeFade = smoothstep(-0.28, -0.02, c.x) * (1 - smoothstep(1.02, 1.28, c.x));
      const finalAlpha = c.alpha * edgeFade;
      if (finalAlpha <= 0.01) continue;

      ctx.save();
      ctx.globalAlpha = finalAlpha;
      // Soft screen blend for airy cirrus & valley mist on desktop; clean painterly alpha on mobile for speed
      if (!this.isMobile && (c.palette === 'mist' || c.palette === 'stratosphere')) {
        ctx.globalCompositeOperation = 'screen';
      }
      ctx.translate(px, py);
      if (c.flip) ctx.scale(-1, 1);
      ctx.drawImage(sprite, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();
    }

    ctx.restore();
  }

  _drawLivingDetails(ctx) {
    ctx.save();

    // 1. Warm pulsing hearth glow at the hilltop stone Bulut Kafesi (0.605, 0.845) via cached sprite!
    const cafe = this._bgPoint(0.605, 0.845);
    const hearthPulse = 0.8 + 0.2 * Math.sin(this.time * 2.4) + 0.08 * Math.sin(this.time * 5.7);
    const hearthR = this.bgRect.w * 0.045;
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = hearthPulse;
    ctx.drawImage(this._glowSprites.hearth, cafe.x - hearthR, cafe.y - hearthR, hearthR * 2, hearthR * 2);

    // 2. Warm floating twilight sky lanterns (cached glow sprite!)
    for (const l of this.lanterns) {
      const p = this._bgPoint(l.x, l.y);
      const x = p.x + Math.sin(this.time * 0.85 + l.sway) * 10;
      const y = p.y;
      const fade = smoothstep(0.34, 0.48, l.y) * (1 - smoothstep(0.84, 0.94, l.y));
      if (fade <= 0.02) continue;

      const glowR = l.r * 4.5;
      ctx.globalAlpha = fade;
      ctx.drawImage(this._glowSprites.lantern, x - glowR, y - glowR, glowR * 2, glowR * 2);

      // Tiny bright lantern core
      ctx.globalAlpha = 1;
      ctx.fillStyle = `rgba(255, 250, 228, ${0.9 * fade})`;
      ctx.beginPath();
      ctx.ellipse(x, y, l.r * 0.55, l.r * 0.78, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Altitude-colored floating luminous motes (sunlit pollen -> rose embers -> cosmic stardust)
    ctx.globalAlpha = 1;
    const moteStep = this.isMobile ? 2 : 1;
    for (let i = 0; i < this.motes.length; i += moteStep) {
      const m = this.motes[i];
      const p = this._bgPoint(m.x, m.y);
      const pulse = 0.3 + 0.7 * Math.pow(0.5 + 0.5 * Math.sin(this.time * m.tw + m.ph), 2);
      let col;
      if (m.y < 0.32) {
        col = `rgba(190, 242, 255, ${0.52 * pulse})`;
      } else if (m.y < 0.58) {
        col = `rgba(255, 214, 196, ${0.46 * pulse})`;
      } else {
        col = `rgba(255, 242, 186, ${0.56 * pulse})`;
      }
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(p.x, p.y, m.r * (0.7 + 0.4 * pulse), 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Tiny distant soaring birds gliding across the sunlit lower valley
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = 'rgba(42, 58, 86, 0.44)';
    ctx.lineWidth = 1.25;
    ctx.lineCap = 'round';
    for (const b of this.birds) {
      const p = this._bgPoint(b.x, b.y);
      const wing = Math.sin(this.time * b.flapSpeed + b.flapPhase) * b.size * 0.65;
      ctx.beginPath();
      ctx.moveTo(p.x - b.size, p.y - wing);
      ctx.quadraticCurveTo(p.x - b.size * 0.4, p.y - Math.abs(wing) * 0.6 - 1.2, p.x, p.y);
      ctx.quadraticCurveTo(p.x + b.size * 0.4, p.y - Math.abs(wing) * 0.6 - 1.2, p.x + b.size, p.y - wing);
      ctx.stroke();
    }

    ctx.restore();
  }

  _drawCinematicVignette(ctx, w, h) {
    ctx.save();
    // Ultra-subtle top & side cinematic framing so HUD & stars feel theater-grade
    const topShade = ctx.createLinearGradient(0, 0, 0, h * 0.14);
    topShade.addColorStop(0, 'rgba(4, 10, 28, 0.42)');
    topShade.addColorStop(1, 'rgba(4, 10, 28, 0)');
    ctx.fillStyle = topShade;
    ctx.fillRect(0, 0, w, h * 0.14);

    const radial = ctx.createRadialGradient(w * 0.5, h * 0.52, Math.min(w, h) * 0.36, w * 0.5, h * 0.52, Math.hypot(w, h) * 0.62);
    radial.addColorStop(0, 'rgba(0, 0, 0, 0)');
    radial.addColorStop(1, 'rgba(5, 12, 32, 0.34)');
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  _drawAltitudeScale(ctx, w, h) {
    ctx.save();
    const isMobile = this._isMobile();
    const compactLabels = w <= 480;
    ctx.font = isMobile
      ? '700 9.5px "JetBrains Mono", monospace'
      : '700 11px "JetBrains Mono", monospace';
    ctx.textBaseline = 'middle';

    const spineX = isMobile ? 10 : 16;
    const pillX = isMobile ? 17 : 25;
    const pillH = isMobile ? 18 : 20;
    const padX = isMobile ? 6 : 8;
    const lineStart = isMobile ? 62 : 96;

    // Subtle vertical spine connecting 0m -> 28.000m on left margin
    const yBottom = this._altToY(0);
    const yTop = this._altToY(1);
    const spineGrad = ctx.createLinearGradient(0, yTop, 0, yBottom);
    spineGrad.addColorStop(0, 'rgba(120, 245, 212, 0.48)');
    spineGrad.addColorStop(0.5, 'rgba(255, 232, 214, 0.35)');
    spineGrad.addColorStop(1, 'rgba(255, 244, 196, 0.48)');
    ctx.strokeStyle = spineGrad;
    ctx.lineWidth = isMobile ? 1.2 : 1.4;
    ctx.beginPath();
    ctx.moveTo(spineX, yTop);
    ctx.lineTo(spineX, yBottom);
    ctx.stroke();

    for (const band of ALT_BANDS) {
      const y = this._altToY(band.alt);

      // Luminous node dot on vertical spine
      ctx.fillStyle = band.alt >= 0.64 ? '#78f5d4' : '#ffe8b6';
      ctx.beginPath();
      ctx.arc(spineX, y, isMobile ? 2.5 : 3.1, 0, Math.PI * 2);
      ctx.fill();

      // Whisper-thin dotted altitude guide line across the sky
      const lineGrad = ctx.createLinearGradient(lineStart, y, w - (isMobile ? 12 : 24), y);
      lineGrad.addColorStop(0, 'rgba(255, 255, 255, 0.20)');
      lineGrad.addColorStop(0.25, 'rgba(255, 255, 255, 0.11)');
      lineGrad.addColorStop(1, 'rgba(255, 255, 255, 0.03)');
      ctx.strokeStyle = lineGrad;
      ctx.setLineDash([3, 9]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(lineStart, y);
      ctx.lineTo(w - (isMobile ? 12 : 24), y);
      ctx.stroke();
      ctx.setLineDash([]);

      const displayLabel = compactLabels
        ? band.label.replace('.000 m', 'k').replace('00 m', 'k').replace(' m', 'm')
        : band.label;

      // Frosted obsidian micro-pill so altitude numbers are 100% legible over sunlit clouds & night sky
      const textW = ctx.measureText(displayLabel).width;
      const pillW = textW + padX * 2;
      const pillY = y - pillH / 2;

      ctx.fillStyle = 'rgba(7, 16, 40, 0.56)';
      ctx.strokeStyle = band.alt >= 0.64 ? 'rgba(120, 245, 212, 0.34)' : 'rgba(255, 238, 206, 0.32)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(pillX, pillY, pillW, pillH, pillH / 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f8fbff';
      ctx.fillText(displayLabel, pillX + padX, y + 0.5);
    }
    ctx.restore();
  }

  _drawPlayerStars(ctx) {
    ctx.save();
    const isMobile = this._isMobile();
    const mobScale = isMobile ? (this.w <= 480 ? 0.80 : 0.88) : 1;
    const { leftMin, rightMax } = this._getSafeStarBounds();
    for (const a of this.actors.values()) {
      const x = a.drawX ?? this._slotToSafeX(a.slotFrac ?? 0.5);
      const y = a.drawY ?? this._altToY(a.curAlt);
      const col = a.color || '#ffd166';
      const twinkle = 0.90 + 0.16 * Math.sin(this.time * 3.4 + a.phase);
      const boost = 1 + a.pulse * 0.45;
      const r = (a.done ? 18 : 13.5) * twinkle * boost * mobScale;

      // 1. Shimmering stardust comet ribbon when ascending
      if (a.trail.length > 1) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.lineCap = 'round';
        for (let i = 1; i < a.trail.length; i++) {
          const p0 = a.trail[i - 1];
          const p1 = a.trail[i];
          ctx.strokeStyle = col;
          ctx.globalAlpha = clamp(p1.life * 0.72, 0, 0.72);
          ctx.lineWidth = Math.max(1.8, p1.life * 8.5);
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();

          ctx.strokeStyle = '#ffffff';
          ctx.globalAlpha = clamp(p1.life * 0.45, 0, 0.45);
          ctx.lineWidth = Math.max(0.8, p1.life * 3.2);
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 2. Wide celestial nebula aura halo + lens flare via per-color cached sprite (ZERO per-frame gradients!)
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const haloSprite = this._getStarHaloSprite(col);
      const haloR = r * (a.done ? 4.2 : 3.6);
      ctx.drawImage(haloSprite, x - haloR, y - haloR, haloR * 2, haloR * 2);
      ctx.restore();

      // 3. Handcrafted Multi-Layer 4-Point Celestial Star + Diagonal Micro-Spikes
      ctx.save();
      ctx.translate(x, y);
      const rot = Math.sin(this.time * 1.25 + a.phase) * 0.14;
      ctx.rotate(rot);

      // Secondary 45-degree diagonal spikes
      ctx.save();
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = col + 'aa';
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const ang = (Math.PI / 4) * i;
        const rad = i % 2 === 0 ? r * 0.96 : r * 0.26;
        const px = Math.cos(ang) * rad;
        const py = Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Primary 4-point star flare
      ctx.fillStyle = col;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const ang = (Math.PI / 4) * i;
        const rad = i % 2 === 0 ? r * 1.52 : r * 0.34;
        const px = Math.cos(ang) * rad;
        const py = Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();

      // Incandescent pure white star core
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const ang = (Math.PI / 4) * i;
        const rad = i % 2 === 0 ? r * 0.82 : r * 0.22;
        const px = Math.cos(ang) * rad;
        const py = Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // 4. Crisp High-Contrast Obsidian-Glass Name & Star Score Badge (cached measureText + fast drop shadow!)
      const label = `${a.done ? '👑 ' : ''}${a.name}  ★${a.stars}`;
      ctx.font = isMobile
        ? '700 11px "Plus Jakarta Sans", sans-serif'
        : '700 12.5px "Plus Jakarta Sans", sans-serif';
      if (a._labelStr !== label || a._labelMob !== isMobile) {
        a._labelStr = label;
        a._labelMob = isMobile;
        a._labelTw = ctx.measureText(label).width + (isMobile ? 15 : 20);
      }
      const tw = a._labelTw;
      const pillH = isMobile ? 22 : 25;
      const pillX = clamp(x - tw / 2, Math.max(8, leftMin - 26), Math.max(8, rightMax + 26 - tw));
      const pillY = y + r * 1.25 + (isMobile ? 4 : 6);
      const pillCenterX = pillX + tw / 2;

      // Fast layered shadow pill instead of expensive ctx.shadowBlur!
      ctx.fillStyle = 'rgba(4, 10, 28, 0.44)';
      ctx.beginPath();
      ctx.roundRect(pillX, pillY + 3, tw, pillH, pillH / 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(6, 14, 34, 0.84)';
      ctx.strokeStyle = col + 'cc';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(pillX, pillY, tw, pillH, pillH / 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, pillCenterX, pillY + pillH / 2 + 0.5);
      ctx.textAlign = 'left';
    }
    ctx.restore();
  }

  _drawShockwavesAndBursts(ctx) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    for (const sw of this.shockwaves) {
      const a = clamp(sw.life, 0, 1);
      ctx.strokeStyle = sw.color;
      ctx.globalAlpha = a * 0.65;
      ctx.lineWidth = 2.6 * a + 0.6;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx.stroke();
    }

    for (const b of this.bursts) {
      const a = clamp(b.life / b.maxLife, 0, 1);
      ctx.globalAlpha = a;
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r * (0.5 + 0.5 * a), 0, Math.PI * 2);
      ctx.fill();

      if (b.spark && a > 0.35) {
        const s = b.r * 2.4 * a;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(b.x - s, b.y);
        ctx.lineTo(b.x + s, b.y);
        ctx.moveTo(b.x, b.y - s);
        ctx.lineTo(b.x, b.y + s);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new LiveSkyBoard();
});
