/**
 * Bulut Kafesi — 2.5D Gökyüzü, İrtifa & Atmosferik Sanat Motoru (Saf HTML5 Canvas, 3D Motoru Yok)
 *
 * 5 İrtifa Biyomu (Sürekli dikey yükseliş):
 *   0.00 ->   0 m   : Kafe Tepesi (Zemin, yemyeşil vadiler, güneş hüzmeleri, uçan kuşlar)
 *   0.25 -> 2.400 m : Alçak Bulutlar & Altın Saat (kayısı ışık, katmanlı 2.5D kümülüs, fenerler)
 *   0.50 -> 7.200 m : Bulut Denizi Üstü (alacakaranlık mercan-indigo, ufuk bulut okyanusu, canlı akış)
 *   0.75 ->15.500 m : Fırtına Stratosferi (örs bulutlar, yumuşak şimşek parıltısı, buz kristalleri)
 *   1.00 ->28.000 m : Stratosferin Eşiği (neredeyse uzay! kavisli Dünya ufku, turkuaz hale, aurora & yıldızlar)
 */

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

function lerpRGB(c1, c2, t) {
  return [
    Math.round(lerp(c1[0], c2[0], t)),
    Math.round(lerp(c1[1], c2[1], t)),
    Math.round(lerp(c1[2], c2[2], t)),
  ];
}

function rgbStr(c, a = 1) {
  return a >= 1 ? `rgb(${c[0]},${c[1]},${c[2]})` : `rgba(${c[0]},${c[1]},${c[2]},${a})`;
}

// 5 handcrafted Studio Ghibli / Monument Valley altitude sky palettes
const BIOMES = [
  {
    // 0: 0m — Warm Mediterranean Sunlit Meadow
    alt: 0.0,
    sky: [
      [34, 128, 214],   // zenith
      [82, 174, 238],   // upper mid
      [158, 218, 248],  // lower mid
      [252, 235, 206],  // warm horizon glow
      [255, 212, 170],  // ground haze
    ],
    cloudTop: [255, 253, 247],
    cloudMid: [242, 235, 232],
    cloudBot: [176, 198, 224],
    sunColor: [255, 246, 210],
    rayColor: [255, 244, 204],
    windColor: [255, 255, 255],
    accent: [255, 118, 82],
    darkText: true,
  },
  {
    // 1: 2.400m — Golden Hour Cumulus
    alt: 0.25,
    sky: [
      [38, 102, 168],
      [96, 146, 196],
      [234, 168, 128],
      [255, 204, 142],
      [255, 176, 122],
    ],
    cloudTop: [255, 242, 214],
    cloudMid: [246, 198, 168],
    cloudBot: [148, 134, 172],
    sunColor: [255, 228, 152],
    rayColor: [255, 216, 142],
    windColor: [255, 242, 214],
    accent: [245, 158, 66],
    darkText: true,
  },
  {
    // 2: 7.200m — Above the Cloud Sea (Coral Twilight)
    alt: 0.5,
    sky: [
      [24, 34, 88],
      [68, 56, 128],
      [164, 88, 138],
      [246, 136, 122],
      [255, 186, 138],
    ],
    cloudTop: [255, 204, 182],
    cloudMid: [198, 126, 158],
    cloudBot: [78, 64, 124],
    sunColor: [255, 188, 142],
    rayColor: [255, 164, 148],
    windColor: [255, 220, 210],
    accent: [64, 214, 186],
    darkText: false,
  },
  {
    // 3: 15.500m — Storm Stratosphere (Cobalt & Amber Lightning)
    alt: 0.75,
    sky: [
      [14, 22, 54],
      [26, 44, 88],
      [48, 78, 124],
      [78, 112, 144],
      [56, 76, 108],
    ],
    cloudTop: [164, 196, 224],
    cloudMid: [86, 114, 152],
    cloudBot: [32, 46, 78],
    sunColor: [188, 228, 255],
    rayColor: [148, 214, 245],
    windColor: [188, 242, 246],
    accent: [255, 196, 72],
    darkText: false,
  },
  {
    // 4: 28.000m — Edge of Space (Curved Earth Limb + Aurora, NOT pitch black)
    alt: 1.0,
    sky: [
      [7, 13, 38],
      [14, 26, 68],
      [24, 52, 112],
      [44, 128, 198],
      [108, 214, 248],
    ],
    cloudTop: [204, 240, 255],
    cloudMid: [110, 172, 224],
    cloudBot: [32, 62, 118],
    sunColor: [224, 248, 255],
    rayColor: [120, 232, 244],
    windColor: [170, 248, 240],
    accent: [120, 245, 212],
    darkText: false,
  },
];

function sampleBiome(alt) {
  const a = clamp(alt, 0, 1);
  const scaled = a * (BIOMES.length - 1);
  const i = Math.min(BIOMES.length - 2, Math.floor(scaled));
  const t = scaled - i;
  const b0 = BIOMES[i];
  const b1 = BIOMES[i + 1];
  return {
    sky: b0.sky.map((c, idx) => lerpRGB(c, b1.sky[idx], t)),
    cloudTop: lerpRGB(b0.cloudTop, b1.cloudTop, t),
    cloudMid: lerpRGB(b0.cloudMid, b1.cloudMid, t),
    cloudBot: lerpRGB(b0.cloudBot, b1.cloudBot, t),
    sunColor: lerpRGB(b0.sunColor, b1.sunColor, t),
    rayColor: lerpRGB(b0.rayColor, b1.rayColor, t),
    windColor: lerpRGB(b0.windColor, b1.windColor, t),
  };
}

export class SkyWorldEngine {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.fxCanvas = document.getElementById('fxCanvas');
    this.fxCtx = this.fxCanvas ? this.fxCanvas.getContext('2d') : null;
    this.w = 1;
    this.h = 1;
    this.dpr = 1;
    this.isMobile =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth <= 820);

    // Altitude physics (0 = 0m ground, 1 = 28,000m edge of space)
    this.altitude = 0;
    this.targetAltitude = 0;
    this.climbVelocity = 0;
    this.ascendBoost = 0; // visual speed-lines & upward rush burst

    // 2.5D interactive parallax tilt (-1 .. 1)
    this.tiltX = 0;
    this.tiltY = 0;
    this.targetTiltX = 0;
    this.targetTiltY = 0;
    this._lastCssTiltX = 99;
    this._lastCssTiltY = 99;
    this._tiltTargets = null;
    this._fxDirty = false;
    this._fxVisible = false;
    this._cloudSprites = [];
    this._cloudSpriteAlt = -1;

    // Offscreen static backdrop & meadow caches (zero visual loss, eliminates ~75% per-frame overdraw!)
    this._backdropCanvas = document.createElement('canvas');
    this._backdropCtx = this._backdropCanvas.getContext('2d', { alpha: false });
    this._backdropAlt = -1;
    this._backdropTiltX = 99;
    this._backdropTiltY = 99;

    this._meadowCanvas = document.createElement('canvas');
    this._meadowCtx = this._meadowCanvas.getContext('2d');
    this._meadowAlt = -1;
    this._meadowTiltX = 99;
    this._meadowTiltY = 99;

    this._lanternGlow = null;
    this._avgRenderMs = 6;
    this._lastFrameTime = 0;

    if (this.fxCanvas) {
      this.fxCanvas.style.visibility = 'hidden';
    }

    // Storm & ambient state
    this.lightningFlash = 0;
    this.nextLightningAt = 3.5;
    this.time = 0;
    this.lastTs = 0;
    this.rafId = null;

    // Interactive gameplay VFX overlays (rendered seamlessly in the 2.5D world!)
    this.flights = [];     // Active 2.5D paper-plane / sky-courier arcs
    this.bursts = [];      // Sparkle / petal / shield / coffee-steam particle bursts
    this.dragTrail = [];   // Live silk wind-ribbon behind dragged puzzle piece
    this.streamMode = 0;   // 0..1 intensity of glowing Stream light-river (Level 3)
    this.streamPulses = [];
    this.shieldWave = 0;   // 0..1 crystalline pulse ring (Level 4)
    this.cameraShake = 0;

    // Procedural offscreen painterly grain tile
    this.grainPattern = null;

    // World entities
    this.clouds = [];
    this.windRibbons = [];
    this.birds = [];
    this.motes = [];
    this.lanterns = [];
    this.stars = [];
    this.shootingStar = null;
    this.nextShootingStarAt = 5;

    this._buildGrainTile();
    this._buildLanternGlow();
    this._seedEntities();
    this._rebakeCloudSprites(0);
    this.resize();
    this._bindInputs();
  }

  _buildLanternGlow() {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const g = c.getContext('2d');
    const glow = g.createRadialGradient(32, 32, 2, 32, 32, 31);
    glow.addColorStop(0, 'rgba(255, 224, 150, 0.85)');
    glow.addColorStop(0.5, 'rgba(255, 146, 92, 0.32)');
    glow.addColorStop(1, 'rgba(255, 120, 80, 0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, 64, 64);
    this._lanternGlow = c;
  }

  _buildGrainTile() {
    if (this.isMobile) {
      this.grainPattern = null;
      return;
    }
    const c = document.createElement('canvas');
    c.width = 160;
    c.height = 160;
    const g = c.getContext('2d');
    const img = g.createImageData(160, 160);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const v = 115 + Math.floor((Math.random() - 0.5) * 62);
      d[i] = v + 6;
      d[i + 1] = v + 3;
      d[i + 2] = v - 4;
      d[i + 3] = 17;
    }
    g.putImageData(img, 0, 0);
    this.grainPattern = this.ctx.createPattern(c, 'repeat');
  }

  _rebakeCloudSprites(alt) {
    this._cloudSpriteAlt = alt;
    const biome = sampleBiome(alt);
    const shapes = [
      [
        { ox: -0.62, oy: 0.04, r: 0.36 },
        { ox: -0.22, oy: -0.22, r: 0.54 },
        { ox: 0.24, oy: -0.18, r: 0.50 },
        { ox: 0.62, oy: 0.05, r: 0.35 },
      ],
      [
        { ox: -0.58, oy: 0.06, r: 0.34 },
        { ox: -0.18, oy: -0.16, r: 0.48 },
        { ox: 0.16, oy: -0.26, r: 0.56 },
        { ox: 0.56, oy: 0.02, r: 0.38 },
      ],
      [
        { ox: -0.66, oy: 0.05, r: 0.32 },
        { ox: -0.32, oy: -0.18, r: 0.46 },
        { ox: 0.02, oy: -0.28, r: 0.54 },
        { ox: 0.36, oy: -0.14, r: 0.44 },
        { ox: 0.66, oy: 0.06, r: 0.30 },
      ],
      [
        { ox: -0.48, oy: 0.02, r: 0.42 },
        { ox: 0.0, oy: -0.24, r: 0.56 },
        { ox: 0.48, oy: 0.03, r: 0.40 },
      ],
    ];

    const W = 220;
    const H = 136;
    const cx = W / 2;
    const cy = H * 0.62;
    const baseR = 64;

    if (this._cloudSprites.length === 0) {
      for (let i = 0; i < shapes.length; i++) {
        const sc = document.createElement('canvas');
        sc.width = W;
        sc.height = H;
        this._cloudSprites.push(sc);
      }
    }

    shapes.forEach((lobes, idx) => {
      const sc = this._cloudSprites[idx];
      const g = sc.getContext('2d');
      g.clearRect(0, 0, W, H);
      g.save();
      g.translate(cx, cy);

      g.fillStyle = rgbStr(biome.cloudBot, 0.62);
      g.beginPath();
      for (const l of lobes) {
        g.moveTo(l.ox * baseR + l.r * baseR, l.oy * baseR + baseR * 0.16);
        g.arc(l.ox * baseR - baseR * 0.05, l.oy * baseR + baseR * 0.16, l.r * baseR * 0.96, 0, Math.PI * 2);
      }
      g.fill();

      const bodyGrad = g.createLinearGradient(0, -baseR * 0.75, 0, baseR * 0.55);
      bodyGrad.addColorStop(0, rgbStr(biome.cloudTop, 1));
      bodyGrad.addColorStop(0.62, rgbStr(biome.cloudMid, 0.95));
      bodyGrad.addColorStop(1, rgbStr(biome.cloudBot, 0.82));
      g.fillStyle = bodyGrad;
      g.beginPath();
      for (const l of lobes) {
        g.moveTo(l.ox * baseR + l.r * baseR, l.oy * baseR);
        g.arc(l.ox * baseR, l.oy * baseR, l.r * baseR, 0, Math.PI * 2);
      }
      g.fill();

      g.fillStyle = rgbStr(biome.cloudTop, 0.72);
      g.beginPath();
      for (const l of lobes) {
        g.moveTo(l.ox * baseR + l.r * baseR * 0.75, l.oy * baseR - baseR * 0.09);
        g.arc(l.ox * baseR + baseR * 0.05, l.oy * baseR - baseR * 0.09, l.r * baseR * 0.74, 0, Math.PI * 2);
      }
      g.fill();
      g.restore();
    });
  }

  _seedEntities() {
    const cloudCount = this.isMobile ? 16 : 24;
    this.clouds = [];
    for (let i = 0; i < cloudCount; i++) {
      const z = i < cloudCount * 0.35 ? 0.22 + Math.random() * 0.18 : i < cloudCount * 0.78 ? 0.45 + Math.random() * 0.25 : 0.78 + Math.random() * 0.2;
      this.clouds.push({
        x: Math.random() * 1.4 - 0.2,
        y: Math.random() * 1.05 - 0.05,
        z,
        scale: (0.55 + z * 0.95) * (0.8 + Math.random() * 0.48),
        speed: (0.006 + z * 0.016) * (0.7 + Math.random() * 0.6),
        spriteIdx: i % 4,
      });
    }
    this.clouds.sort((a, b) => a.z - b.z);

    const ribbonCount = this.isMobile ? 9 : 11;
    this.windRibbons = [];
    for (let i = 0; i < ribbonCount; i++) {
      this.windRibbons.push({
        x: Math.random(),
        y: 0.12 + Math.random() * 0.76,
        len: 0.12 + Math.random() * 0.18,
        amp: 6 + Math.random() * 16,
        speed: 0.07 + Math.random() * 0.09,
        curl: Math.random() > 0.35,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.16 + Math.random() * 0.26,
        width: 1.2 + Math.random() * 1.6,
      });
    }

    const birdCount = this.isMobile ? 6 : 9;
    this.birds = [];
    for (let i = 0; i < birdCount; i++) {
      this.birds.push({
        x: Math.random(),
        y: 0.22 + Math.random() * 0.34,
        z: 0.3 + Math.random() * 0.45,
        speed: 0.025 + Math.random() * 0.022,
        flapSpeed: 4.2 + Math.random() * 2.4,
        phase: Math.random() * Math.PI * 2,
        size: 5 + Math.random() * 5,
      });
    }

    const moteCount = this.isMobile ? 20 : 40;
    this.motes = [];
    for (let i = 0; i < moteCount; i++) {
      this.motes.push({
        x: Math.random(),
        y: Math.random(),
        z: 0.2 + Math.random() * 0.8,
        r: 1.2 + Math.random() * 2.6,
        vx: 0.008 + Math.random() * 0.024,
        vy: -0.004 - Math.random() * 0.014,
        phase: Math.random() * Math.PI * 2,
      });
    }

    const lanternCount = this.isMobile ? 7 : 10;
    this.lanterns = [];
    for (let i = 0; i < lanternCount; i++) {
      this.lanterns.push({
        x: 0.06 + Math.random() * 0.88,
        y: 0.15 + Math.random() * 0.72,
        z: 0.25 + Math.random() * 0.55,
        speed: 0.008 + Math.random() * 0.012,
        sway: Math.random() * Math.PI * 2,
        size: 4.5 + Math.random() * 5.5,
      });
    }

    const starCount = this.isMobile ? 65 : 115;
    this.stars = [];
    for (let i = 0; i < starCount; i++) {
      this.stars.push({
        x: Math.random(),
        y: Math.random() * 0.68,
        r: 0.65 + Math.pow(Math.random(), 2.4) * 2.1,
        twinkle: 1.2 + Math.random() * 3.4,
        phase: Math.random() * Math.PI * 2,
        tint: Math.random() > 0.75 ? [255, 224, 190] : Math.random() > 0.5 ? [190, 238, 255] : [255, 255, 255],
      });
    }
  }

  _bindInputs() {
    window.addEventListener('resize', () => this.resize(), { passive: true });
    if (!this.isMobile) {
      window.addEventListener(
        'pointermove',
        (e) => {
          if (e.pointerType === 'mouse') {
            this.targetTiltX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
            this.targetTiltY = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
          }
        },
        { passive: true }
      );
    }
  }

  resize() {
    this.isMobile = window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth <= 820;
    this.dpr = this.isMobile ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = Math.floor(this.w * this.dpr);
    this.canvas.height = Math.floor(this.h * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (this.fxCanvas && this.fxCtx) {
      this.fxCanvas.width = Math.floor(this.w * this.dpr);
      this.fxCanvas.height = Math.floor(this.h * this.dpr);
      this.fxCtx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }
    this._backdropCanvas.width = Math.max(1, Math.floor(this.w * this.dpr));
    this._backdropCanvas.height = Math.max(1, Math.floor(this.h * this.dpr));
    this._backdropCtx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this._backdropAlt = -1;

    this._meadowCanvas.width = Math.max(1, Math.floor(this.w * this.dpr));
    this._meadowCanvas.height = Math.max(1, Math.floor(this.h * this.dpr));
    this._meadowCtx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this._meadowAlt = -1;
  }

  setAltitude(normAlt, instant = false) {
    const next = clamp(normAlt, 0, 1);
    if (instant) {
      this.altitude = next;
      this.targetAltitude = next;
      this.climbVelocity = 0;
      this.ascendBoost = 0;
    } else {
      const delta = next - this.altitude;
      this.targetAltitude = next;
      if (Math.abs(delta) > 0.05) {
        this.ascendBoost = Math.min(1, Math.abs(delta) * 3.8);
      }
    }
  }

  setTiltImpulse(nx, ny) {
    this.targetTiltX = clamp(nx, -1, 1);
    this.targetTiltY = clamp(ny, -1, 1);
  }

  addDragTrailPoint(x, y, color = '#fff7e6') {
    this.dragTrail.push({ x, y, life: 1, color });
    if (this.dragTrail.length > 26) this.dragTrail.shift();
    if (Math.random() < 0.45) {
      this.bursts.push({
        x: x + (Math.random() - 0.5) * 14,
        y: y + (Math.random() - 0.5) * 14,
        vx: (Math.random() - 0.5) * 36,
        vy: -14 - Math.random() * 28,
        r: 2 + Math.random() * 3,
        color,
        life: 0.7 + Math.random() * 0.4,
        maxLife: 1.1,
        shape: 'spark',
      });
    }
  }

  clearDragTrail() {
    this.dragTrail = [];
  }

  /**
   * Launch an animated 2.5D origami sky-courier flight between two screen coordinates
   */
  launchFlight({
    fromX,
    fromY,
    toX,
    toY,
    duration = 1.05,
    arcHeight = 90,
    color = '#ff7248',
    label = '',
    kind = 'plane', // 'plane' | 'parcel' | 'pulse' | 'lightning'
    onArrive = null,
  }) {
    this.flights.push({
      fromX,
      fromY,
      toX,
      toY,
      duration,
      arcHeight,
      color,
      label,
      kind,
      t: 0,
      trail: [],
      onArrive,
    });
  }

  /**
   * Spawn painterly burst particles (petals, sparks, steam, shards, stars)
   */
  spawnBurst(x, y, { count = 20, color = '#ffd27d', colors = null, speed = 130, shape = 'spark' } = {}) {
    const palette = colors || [color, '#ffffff', '#ffe5b4'];
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = speed * (0.4 + Math.random() * 0.85);
      this.bursts.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (shape === 'petal' ? 40 : 20),
        r: shape === 'ring' ? 8 : 2.5 + Math.random() * 4.2,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 7,
        color: palette[i % palette.length],
        life: 0.75 + Math.random() * 0.55,
        maxLife: 1.3,
        shape,
      });
    }
  }

  triggerShieldWave(x, y, color = '#6ef2d6') {
    this.shieldWave = 1;
    this.bursts.push({
      x,
      y,
      vx: 0,
      vy: 0,
      r: 22,
      maxR: 170,
      color,
      life: 0.85,
      maxLife: 0.85,
      shape: 'ring',
    });
  }

  triggerShake(intensity = 6) {
    this.cameraShake = Math.max(this.cameraShake, intensity);
  }

  triggerLightning() {
    this.lightningFlash = 0.85;
  }

  start() {
    if (this.rafId) return;
    this.lastTs = performance.now();
    this._lastFrameTime = 0;
    const loop = (ts) => {
      this.rafId = requestAnimationFrame(loop);
      if (document.hidden) {
        this.lastTs = ts;
        return;
      }
      if (this.isMobile) {
        const active =
          this.dragTrail.length > 0 ||
          this.flights.length > 0 ||
          this.bursts.length > 0 ||
          Math.abs(this.targetAltitude - this.altitude) > 0.002;
        const minInterval = active ? 15.5 : this._avgRenderMs > 13 ? 32 : 21.5;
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
    this.rafId = requestAnimationFrame(loop);
  }

  stop() {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  _update(dt) {
    this.time += dt;

    // Smooth spring-like altitude ascent physics
    const diff = this.targetAltitude - this.altitude;
    const prevAlt = this.altitude;
    this.altitude += diff * Math.min(1, dt * 2.4);
    if (Math.abs(diff) < 0.0004) this.altitude = this.targetAltitude;
    this.climbVelocity = (this.altitude - prevAlt) / Math.max(0.001, dt);
    this.ascendBoost = Math.max(0, this.ascendBoost - dt * 0.65);

    // Smooth 2.5D tilt (never mutate :root every frame — only update target elements on desktop when tilt changes!)
    this.tiltX += (this.targetTiltX - this.tiltX) * Math.min(1, dt * 4.5);
    this.tiltY += (this.targetTiltY - this.tiltY) * Math.min(1, dt * 4.5);

    if (
      !this.isMobile &&
      (Math.abs(this.tiltX - this._lastCssTiltX) > 0.006 || Math.abs(this.tiltY - this._lastCssTiltY) > 0.006)
    ) {
      this._lastCssTiltX = this.tiltX;
      this._lastCssTiltY = this.tiltY;
      if (!this._tiltTargets) {
        this._tiltTargets = [
          document.getElementById('stageScene'),
          document.getElementById('introIslandPreview'),
        ].filter(Boolean);
      }
      const tx = this.tiltX.toFixed(3);
      const ty = this.tiltY.toFixed(3);
      for (const el of this._tiltTargets) {
        el.style.setProperty('--tilt-x', tx);
        el.style.setProperty('--tilt-y', ty);
      }
    }

    if (Math.abs(this.altitude - this._cloudSpriteAlt) > 0.03) {
      this._rebakeCloudSprites(this.altitude);
    }

    if (this.cameraShake > 0.05) {
      this.cameraShake *= Math.pow(0.02, dt);
    } else {
      this.cameraShake = 0;
    }

    // Storm altitude lightning scheduler (around altitude 0.62 - 0.86)
    const stormFactor = smoothstep(0.58, 0.72, this.altitude) * (1 - smoothstep(0.84, 0.94, this.altitude));
    if (stormFactor > 0.2) {
      this.nextLightningAt -= dt;
      if (this.nextLightningAt <= 0) {
        this.lightningFlash = 0.45 + Math.random() * 0.45;
        this.nextLightningAt = 3.2 + Math.random() * 4.8;
      }
    }
    this.lightningFlash = Math.max(0, this.lightningFlash - dt * 2.6);

    // Shooting star near space edge
    if (this.altitude > 0.82) {
      this.nextShootingStarAt -= dt;
      if (this.nextShootingStarAt <= 0 && !this.shootingStar) {
        this.shootingStar = {
          x: 0.15 + Math.random() * 0.7,
          y: 0.05 + Math.random() * 0.25,
          vx: 0.35 + Math.random() * 0.25,
          vy: 0.12 + Math.random() * 0.1,
          life: 1,
        };
        this.nextShootingStarAt = 7 + Math.random() * 8;
      }
    }
    if (this.shootingStar) {
      this.shootingStar.x += this.shootingStar.vx * dt;
      this.shootingStar.y += this.shootingStar.vy * dt;
      this.shootingStar.life -= dt * 1.45;
      if (this.shootingStar.life <= 0) this.shootingStar = null;
    }

    // Vertical world drift during climb (clouds rush DOWN as we climb UP!)
    const climbShift = this.climbVelocity * 2.8;

    for (const c of this.clouds) {
      const windMult = 1 + smoothstep(0.55, 0.8, this.altitude) * 1.1;
      c.x += c.speed * windMult * dt;
      c.y += climbShift * c.z * dt;
      if (c.x > 1.32) c.x = -0.32;
      if (c.y > 1.25) {
        c.y = -0.22;
        c.x = Math.random() * 1.2 - 0.1;
      } else if (c.y < -0.28) {
        c.y = 1.2;
      }
    }

    // Wind ribbons
    for (const r of this.windRibbons) {
      const stormMult = 1 + smoothstep(0.58, 0.78, this.altitude) * 1.4;
      r.x += r.speed * stormMult * dt;
      r.y += climbShift * 0.8 * dt;
      if (r.x > 1.25) {
        r.x = -0.28;
        r.y = 0.1 + Math.random() * 0.78;
      }
      if (r.y > 1.15) r.y = -0.1;
      if (r.y < -0.15) r.y = 1.1;
    }

    // Birds
    for (const b of this.birds) {
      b.x += b.speed * dt;
      if (b.x > 1.15) {
        b.x = -0.12;
        b.y = 0.18 + Math.random() * 0.36;
      }
    }

    // Motes
    for (const m of this.motes) {
      const stormMult = 1 + smoothstep(0.58, 0.78, this.altitude) * 2.2;
      m.x += m.vx * stormMult * dt;
      m.y += (m.vy + climbShift * 0.65 * m.z) * dt;
      if (m.x > 1.05) m.x = -0.05;
      if (m.y < -0.05) m.y = 1.05;
      if (m.y > 1.05) m.y = -0.05;
    }

    // Lanterns
    for (const l of this.lanterns) {
      l.y -= l.speed * dt;
      l.y += climbShift * 0.55 * l.z * dt;
      if (l.y < -0.1) {
        l.y = 1.08;
        l.x = 0.06 + Math.random() * 0.88;
      }
    }

    // Active 2.5D courier flights
    for (let i = this.flights.length - 1; i >= 0; i--) {
      const f = this.flights[i];
      f.t += dt / f.duration;
      const p = clamp(f.t, 0, 1);
      // Eased cubic motion
      const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      const x = lerp(f.fromX, f.toX, e);
      const baseY = lerp(f.fromY, f.toY, e);
      const arc = Math.sin(e * Math.PI) * f.arcHeight;
      const y = baseY - arc;
      // 2.5D depth zoom (curves subtly closer to viewer at apex!)
      const scale = 1 + Math.sin(e * Math.PI) * 0.32;
      f.curX = x;
      f.curY = y;
      f.curScale = scale;
      f.trail.push({ x, y, life: 1 });
      if (f.trail.length > 22) f.trail.shift();
      for (const tr of f.trail) tr.life -= dt * 2.2;

      if (f.t >= 1) {
        this.spawnBurst(f.toX, f.toY, {
          count: 16,
          colors: [f.color, '#ffffff', '#ffe5a8'],
          speed: 115,
          shape: 'spark',
        });
        const cb = f.onArrive;
        this.flights.splice(i, 1);
        if (cb) cb();
      }
    }

    // Drag trail fade
    for (let i = this.dragTrail.length - 1; i >= 0; i--) {
      this.dragTrail[i].life -= dt * 3.5;
      if (this.dragTrail[i].life <= 0) this.dragTrail.splice(i, 1);
    }

    // Bursts
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const p = this.bursts[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.bursts.splice(i, 1);
        continue;
      }
      if (p.shape === 'ring') {
        p.r = lerp(p.maxR, 22, p.life / p.maxLife);
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= Math.pow(0.28, dt);
        p.vy += (p.shape === 'petal' ? 42 : 90) * dt;
        p.rot = (p.rot || 0) + (p.vrot || 0) * dt;
      }
    }

    this.shieldWave = Math.max(0, this.shieldWave - dt * 1.4);
  }

  _render() {
    const ctx = this.ctx;
    const w = this.w;
    const h = this.h;
    const alt = this.altitude;
    const biome = sampleBiome(alt);

    ctx.save();
    if (this.cameraShake > 0.1) {
      ctx.translate((Math.random() - 0.5) * this.cameraShake * 2, (Math.random() - 0.5) * this.cameraShake * 2);
    }

    // 1. Cached Static Backdrop (5-stop Sky Dome + Sun & God-Rays + Crescent Moon + Curved Earth Limb)
    const needBackdrop =
      this._backdropAlt < 0 ||
      Math.abs(alt - this._backdropAlt) > 0.004 ||
      Math.abs(this.tiltX - this._backdropTiltX) > 0.012 ||
      Math.abs(this.tiltY - this._backdropTiltY) > 0.012;
    if (needBackdrop) {
      this._bakeBackdrop(w, h, alt, biome);
    }
    ctx.drawImage(this._backdropCanvas, 0, 0, w, h);

    // 2. Stratospheric Stars & Aurora Curtains (appear progressively from 5,000m -> 28,000m)
    const starVis = smoothstep(0.42, 0.92, alt);
    if (starVis > 0.01) this._drawStars(ctx, w, h, starVis);

    const auroraVis = smoothstep(0.78, 0.98, alt);
    if (auroraVis > 0.01) this._drawAurora(ctx, w, h, auroraVis);

    // 5. Far Clouds (z < 0.45)
    this._drawCloudLayer(ctx, w, h, alt, biome, 0, 0.46);

    // 6. Ground Rolling Meadow & Alpine Ridges (cached static hills + live windmill sails & swaying grass!)
    const groundVis = 1 - smoothstep(0.02, 0.34, alt);
    if (groundVis > 0.01) this._drawMeadowLandscape(ctx, w, h, alt, groundVis);

    // 7. Endless Billowing 2.5D Cloud Sea (Levels 2–4 horizon floor)
    const seaVis = smoothstep(0.14, 0.38, alt) * (1 - smoothstep(0.76, 0.96, alt));
    if (seaVis > 0.01) this._drawCloudSeaFloor(ctx, w, h, alt, biome, seaVis);

    // 8. Distant Storm Anvil Thunderheads + Internal Sheet Lightning (Level 4)
    const stormVis = smoothstep(0.56, 0.72, alt) * (1 - smoothstep(0.84, 0.97, alt));
    if (stormVis > 0.01) this._drawStormAnvils(ctx, w, h, stormVis);

    // 9. Mid Clouds (0.46 <= z < 0.75)
    this._drawCloudLayer(ctx, w, h, alt, biome, 0.46, 0.76);

    // 10. Living Scenic Details: Birds (low), Distant Hot-Air Balloons (golden hour), Twilight Lanterns, Wind Ribbons, Motes
    const birdVis = 1 - smoothstep(0.12, 0.36, alt);
    if (birdVis > 0.01) this._drawBirds(ctx, w, h, birdVis);

    const balloonVis = smoothstep(0.12, 0.24, alt) * (1 - smoothstep(0.42, 0.58, alt));
    if (balloonVis > 0.01) this._drawDistantBalloons(ctx, w, h, balloonVis);

    const lanternVis = smoothstep(0.24, 0.42, alt) * (1 - smoothstep(0.58, 0.76, alt));
    if (lanternVis > 0.01) this._drawLanterns(ctx, w, h, lanternVis);

    this._drawWindRibbons(ctx, w, h, alt, biome);
    this._drawMotes(ctx, w, h, alt, biome);

    // 11. Ascent Speed Streaks when climbing between altitude biomes!
    if (this.ascendBoost > 0.02 || Math.abs(this.climbVelocity) > 0.03) {
      this._drawAscentStreaks(ctx, w, h, Math.max(this.ascendBoost, Math.abs(this.climbVelocity) * 2.2));
    }

    // 12. Foreground Translucent Edge Clouds (z >= 0.76 — strong 2.5D parallax!)
    this._drawCloudLayer(ctx, w, h, alt, biome, 0.76, 1.1);

    // 13. Subtle Watercolor Paper Grain Overlay (artistic handmade warmth)
    if (this.grainPattern) {
      ctx.save();
      ctx.globalAlpha = lerp(0.55, 0.25, alt);
      ctx.fillStyle = this.grainPattern;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    // 14. Interactive Drag Silk Ribbon + Active 2.5D Paper-Plane Flights + Particle Bursts
    if (this.fxCtx) {
      const hasFx = this.dragTrail.length > 0 || this.flights.length > 0 || this.bursts.length > 0;
      if (hasFx) {
        if (!this._fxVisible) {
          this.fxCanvas.style.visibility = 'visible';
          this._fxVisible = true;
        }
        this.fxCtx.clearRect(0, 0, w, h);
        this._drawDragTrail(this.fxCtx);
        this._drawFlights(this.fxCtx);
        this._drawBursts(this.fxCtx);
        this._fxDirty = true;
      } else if (this._fxDirty || this._fxVisible) {
        this.fxCtx.clearRect(0, 0, w, h);
        this.fxCanvas.style.visibility = 'hidden';
        this._fxDirty = false;
        this._fxVisible = false;
      }
    } else {
      this._drawDragTrail(ctx);
      this._drawFlights(ctx);
      this._drawBursts(ctx);
    }

    // 15. Subtle Atmospheric Lightning Sheet Glow
    if (this.lightningFlash > 0.02) {
      ctx.fillStyle = `rgba(210, 234, 255, ${this.lightningFlash * 0.16})`;
      ctx.fillRect(0, 0, w, h);
    }

    ctx.restore();
  }

  _bakeBackdrop(w, h, alt, biome) {
    this._backdropAlt = alt;
    this._backdropTiltX = this.tiltX;
    this._backdropTiltY = this.tiltY;
    const bctx = this._backdropCtx;

    const skyGrad = bctx.createLinearGradient(0, 0, 0, h);
    skyGrad.addColorStop(0.0, rgbStr(biome.sky[0]));
    skyGrad.addColorStop(0.28, rgbStr(biome.sky[1]));
    skyGrad.addColorStop(0.58, rgbStr(biome.sky[2]));
    skyGrad.addColorStop(0.84, rgbStr(biome.sky[3]));
    skyGrad.addColorStop(1.0, rgbStr(biome.sky[4]));
    bctx.fillStyle = skyGrad;
    bctx.fillRect(0, 0, w, h);

    this._drawCelestialAndRays(bctx, w, h, alt, biome);

    const earthVis = smoothstep(0.76, 0.98, alt);
    if (earthVis > 0.01) this._drawCurvedEarthHorizon(bctx, w, h, earthVis);
  }

  _drawStars(ctx, w, h, vis) {
    ctx.save();
    for (const s of this.stars) {
      const px = s.x * w - this.tiltX * 10;
      const py = s.y * h - this.tiltY * 8;
      // Fade stars gently near lower horizon
      const horizFade = 1 - smoothstep(0.42, 0.72, s.y);
      const tw = 0.55 + 0.45 * Math.sin(this.time * s.twinkle + s.phase);
      const alpha = vis * horizFade * tw * 0.92;
      if (alpha < 0.03) continue;
      ctx.fillStyle = rgbStr(s.tint, alpha);
      ctx.beginPath();
      ctx.arc(px, py, s.r, 0, Math.PI * 2);
      ctx.fill();
      if (s.r > 1.7) {
        // Subtle 4-point starlight cross glint
        ctx.strokeStyle = rgbStr(s.tint, alpha * 0.55);
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(px - s.r * 2.8, py);
        ctx.lineTo(px + s.r * 2.8, py);
        ctx.moveTo(px, py - s.r * 2.8);
        ctx.lineTo(px, py + s.r * 2.8);
        ctx.stroke();
      }
    }

    if (this.shootingStar) {
      const st = this.shootingStar;
      const sx = st.x * w;
      const sy = st.y * h;
      const grad = ctx.createLinearGradient(sx, sy, sx - st.vx * 180, sy - st.vy * 180);
      grad.addColorStop(0, `rgba(255, 252, 236, ${st.life * 0.9})`);
      grad.addColorStop(1, 'rgba(160, 230, 255, 0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - st.vx * 180, sy - st.vy * 180);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawAurora(ctx, w, h, vis) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const bands = [
      { y: h * 0.22, amp: 28, c1: 'rgba(94, 245, 212, 0.22)', c2: 'rgba(128, 178, 255, 0.0)', speed: 0.45, hBand: 115 },
      { y: h * 0.30, amp: 34, c1: 'rgba(196, 142, 255, 0.17)', c2: 'rgba(255, 162, 206, 0.0)', speed: -0.34, hBand: 95 },
      { y: h * 0.16, amp: 20, c1: 'rgba(134, 242, 255, 0.16)', c2: 'rgba(94, 245, 212, 0.0)', speed: 0.28, hBand: 85 },
    ];
    for (let b = 0; b < bands.length; b++) {
      const band = bands[b];
      ctx.beginPath();
      const steps = this.isMobile ? 16 : 28;
      for (let i = 0; i <= steps; i++) {
        const fx = i / steps;
        const x = fx * w - this.tiltX * (18 + b * 8);
        const wave =
          Math.sin(fx * 5.2 + this.time * band.speed + b * 2) * band.amp +
          Math.cos(fx * 9.0 - this.time * band.speed * 0.7) * (band.amp * 0.35);
        const y = band.y + wave - this.tiltY * 12;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.lineTo(w + 40, band.y - band.hBand);
      ctx.lineTo(-40, band.y - band.hBand);
      ctx.closePath();

      const grad = ctx.createLinearGradient(0, band.y + band.amp, 0, band.y - band.hBand);
      grad.addColorStop(0, band.c1);
      grad.addColorStop(0.55, band.c1.replace(/0\.\d+\)/, `${(0.11 * vis).toFixed(3)})`));
      grad.addColorStop(1, band.c2);
      ctx.globalAlpha = vis;
      ctx.fillStyle = grad;
      ctx.fill();
    }
    ctx.restore();
  }

  _drawCelestialAndRays(ctx, w, h, alt, biome) {
    ctx.save();
    // Sun descends toward horizon from 0m -> 7.2km, then transforms into a serene crescent moon at stratosphere
    const sunVis = 1 - smoothstep(0.62, 0.85, alt);
    const sx = w * lerp(0.78, 0.72, alt) - this.tiltX * 14;
    const sy = h * lerp(0.17, 0.42, clamp(alt * 1.4, 0, 1)) - this.tiltY * 10;

    if (sunVis > 0.02) {
      // Soft atmospheric sun bloom
      const rGlow = Math.min(w, h) * 0.32;
      const glow = ctx.createRadialGradient(sx, sy, 6, sx, sy, rGlow);
      glow.addColorStop(0, rgbStr(biome.sunColor, 0.72 * sunVis));
      glow.addColorStop(0.28, rgbStr(biome.sunColor, 0.25 * sunVis));
      glow.addColorStop(1, rgbStr(biome.sunColor, 0));
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(sx, sy, rGlow, 0, Math.PI * 2);
      ctx.fill();

      // Sun disk
      ctx.fillStyle = rgbStr([255, 253, 242], 0.92 * sunVis);
      ctx.beginPath();
      ctx.arc(sx, sy, Math.min(w, h) * 0.042, 0, Math.PI * 2);
      ctx.fill();

      // Volumetric diagonal sunbeams (god-rays) — strongest on sunny & golden hour levels
      const rayVis = sunVis * (1 - smoothstep(0.42, 0.65, alt));
      if (rayVis > 0.02) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        for (let i = 0; i < 5; i++) {
          const ang = 0.55 + i * 0.26 + Math.sin(this.time * 0.25 + i) * 0.03;
          const len = Math.max(w, h) * 1.15;
          const spread = 0.065 + (i % 2) * 0.03;
          const rg = ctx.createLinearGradient(sx, sy, sx - Math.cos(ang) * len, sy + Math.sin(ang) * len);
          rg.addColorStop(0, rgbStr(biome.rayColor, 0.14 * rayVis));
          rg.addColorStop(0.65, rgbStr(biome.rayColor, 0.04 * rayVis));
          rg.addColorStop(1, rgbStr(biome.rayColor, 0));
          ctx.fillStyle = rg;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx - Math.cos(ang - spread) * len, sy + Math.sin(ang - spread) * len);
          ctx.lineTo(sx - Math.cos(ang + spread) * len, sy + Math.sin(ang + spread) * len);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // Crescent moon in stratosphere / edge of space (true transparent cutout — never masks aurora!)
    const moonVis = smoothstep(0.65, 0.92, alt);
    if (moonVis > 0.02) {
      const mx = w * 0.82 - this.tiltX * 12;
      const my = h * 0.16 - this.tiltY * 8;
      const mr = Math.min(w, h) * 0.036;
      const mglow = ctx.createRadialGradient(mx, my, mr * 0.4, mx, my, mr * 4.4);
      mglow.addColorStop(0, `rgba(216, 244, 255, ${0.38 * moonVis})`);
      mglow.addColorStop(1, 'rgba(216, 244, 255, 0)');
      ctx.fillStyle = mglow;
      ctx.beginPath();
      ctx.arc(mx, my, mr * 4.4, 0, Math.PI * 2);
      ctx.fill();

      // Render crisp transparent-cutout crescent via tiny cached offscreen canvas
      if (!this._moonCanvas) {
        const mc = document.createElement('canvas');
        mc.width = 96;
        mc.height = 96;
        const mg = mc.getContext('2d');
        mg.fillStyle = '#f8fcff';
        mg.beginPath();
        mg.arc(48, 48, 36, 0, Math.PI * 2);
        mg.fill();
        mg.globalCompositeOperation = 'destination-out';
        mg.beginPath();
        mg.arc(34, 41, 32, 0, Math.PI * 2);
        mg.fill();
        this._moonCanvas = mc;
      }
      ctx.save();
      ctx.globalAlpha = moonVis * 0.96;
      const size = mr * 2.65;
      ctx.drawImage(this._moonCanvas, mx - size / 2, my - size / 2, size, size);
      ctx.restore();
    }
    ctx.restore();
  }

  _drawCurvedEarthHorizon(ctx, w, h, vis) {
    ctx.save();
    // Large gentle planetary arc across bottom — prominently framed on both mobile & desktop
    const isPortrait = h > w;
    const radius = isPortrait ? Math.max(w * 2.1, h * 1.15) : Math.max(w * 1.45, h * 1.65);
    const cx = w * 0.5 - this.tiltX * 22;
    const targetFrac = isPortrait ? 0.77 : 0.80;
    const cy = h * lerp(1.16, targetFrac, vis) + radius - this.tiltY * 14;

    // Outer turquoise-cyan atmospheric scattering halo (Rayleigh limb)
    const halo = ctx.createRadialGradient(cx, cy, radius * 0.975, cx, cy, radius * 1.065);
    halo.addColorStop(0.0, `rgba(110, 232, 255, ${0.0})`);
    halo.addColorStop(0.32, `rgba(130, 238, 255, ${0.78 * vis})`);
    halo.addColorStop(0.55, `rgba(54, 152, 242, ${0.42 * vis})`);
    halo.addColorStop(1.0, 'rgba(20, 62, 158, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 1.065, Math.PI * 1.25, Math.PI * 1.75);
    ctx.lineTo(cx, cy);
    ctx.closePath();
    ctx.fill();

    // Planet body (rich deep ocean sapphire with soft sunlit cloud wisps on globe!)
    const planetGrad = ctx.createRadialGradient(cx, cy - radius * 0.04, radius * 0.82, cx, cy, radius);
    planetGrad.addColorStop(0, `rgba(10, 28, 72, ${vis})`);
    planetGrad.addColorStop(0.84, `rgba(20, 74, 148, ${vis})`);
    planetGrad.addColorStop(0.96, `rgba(62, 174, 236, ${vis})`);
    planetGrad.addColorStop(1, `rgba(196, 246, 255, ${vis})`);

    ctx.fillStyle = planetGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();

    // Subtle sunlit planetary cloud wisps curving along the limb
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius - 1, 0, Math.PI * 2);
    ctx.clip();
    ctx.strokeStyle = `rgba(232, 250, 255, ${0.28 * vis})`;
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const a0 = Math.PI * (1.36 + i * 0.045) + Math.sin(this.time * 0.08 + i) * 0.01;
      const rBand = radius - 10 - i * 16;
      ctx.lineWidth = 4 + (i % 3) * 3.5;
      ctx.beginPath();
      ctx.arc(cx, cy, rBand, a0, a0 + 0.09);
      ctx.stroke();
    }
    ctx.restore();
    ctx.restore();
  }

  _bakeMeadowStatic(w, h, alt, vis) {
    this._meadowAlt = alt;
    this._meadowTiltX = this.tiltX;
    this._meadowTiltY = this.tiltY;
    const mctx = this._meadowCtx;
    mctx.clearRect(0, 0, w, h);
    mctx.save();

    const sink = smoothstep(0.0, 0.34, alt) * h * 0.56;
    const baseY = h * 0.78 + sink;

    // Far misty alpine silhouettes (z = 0.2)
    mctx.fillStyle = `rgba(118, 166, 206, ${0.62 * vis})`;
    mctx.beginPath();
    mctx.moveTo(-40, h + 40);
    for (let x = -40; x <= w + 60; x += 28) {
      const nx = x / Math.max(420, w);
      const ridge =
        Math.sin(nx * 5.2 + 0.5) * 34 +
        Math.sin(nx * 11.4 + 2.1) * 14 +
        Math.cos(nx * 2.8) * 24;
      mctx.lineTo(x - this.tiltX * 14, baseY - 78 + ridge - this.tiltY * 6);
    }
    mctx.lineTo(w + 60, h + 40);
    mctx.closePath();
    mctx.fill();

    // Mid emerald-sage hills (z = 0.45)
    const hill1Grad = mctx.createLinearGradient(0, baseY - 45, 0, h);
    hill1Grad.addColorStop(0, `rgba(118, 190, 134, ${0.92 * vis})`);
    hill1Grad.addColorStop(1, `rgba(68, 138, 102, ${0.96 * vis})`);
    mctx.fillStyle = hill1Grad;
    mctx.beginPath();
    mctx.moveTo(-40, h + 40);
    for (let x = -40; x <= w + 60; x += 24) {
      const nx = x / Math.max(380, w);
      const ridge = Math.sin(nx * 3.6 + 1.4) * 26 + Math.cos(nx * 7.2) * 10;
      mctx.lineTo(x - this.tiltX * 26, baseY - 14 + ridge - this.tiltY * 10);
    }
    mctx.lineTo(w + 60, h + 40);
    mctx.closePath();
    mctx.fill();

    // Cute distant Mediterranean cypress silhouettes along the left hillside
    mctx.save();
    mctx.globalAlpha = vis * 0.78;
    mctx.fillStyle = '#478b63';
    const cypressXs = [0.09, 0.13, 0.16, 0.24, 0.71, 0.74];
    cypressXs.forEach((fx, i) => {
      const tx = w * fx - this.tiltX * 26;
      const nx = (w * fx) / Math.max(380, w);
      const ridge = Math.sin(nx * 3.6 + 1.4) * 26 + Math.cos(nx * 7.2) * 10;
      const ty = baseY - 10 + ridge - this.tiltY * 10;
      const th = 16 + (i % 3) * 6;
      mctx.beginPath();
      mctx.ellipse(tx, ty - th * 0.45, 3.8, th * 0.55, 0, 0, Math.PI * 2);
      mctx.fill();
    });
    mctx.restore();

    // Windmill tower body (sails rotate live on top)
    const millX = w * 0.84 - this.tiltX * 26;
    const millY = baseY - 20 - this.tiltY * 10;
    mctx.save();
    mctx.globalAlpha = vis * 0.88;
    mctx.fillStyle = '#fff3df';
    mctx.beginPath();
    mctx.moveTo(millX - 7, millY + 12);
    mctx.lineTo(millX - 4, millY - 14);
    mctx.lineTo(millX + 4, millY - 14);
    mctx.lineTo(millX + 7, millY + 12);
    mctx.closePath();
    mctx.fill();
    mctx.fillStyle = '#d96244';
    mctx.beginPath();
    mctx.arc(millX, millY - 14, 5, Math.PI, 0);
    mctx.fill();
    mctx.restore();

    // Foreground warm sunlit meadow slope (z = 0.72)
    const hill2Grad = mctx.createLinearGradient(0, baseY + 18, 0, h + 30);
    hill2Grad.addColorStop(0, `rgba(146, 208, 108, ${0.98 * vis})`);
    hill2Grad.addColorStop(0.55, `rgba(88, 162, 88, ${vis})`);
    hill2Grad.addColorStop(1, `rgba(48, 112, 74, ${vis})`);
    mctx.fillStyle = hill2Grad;
    mctx.beginPath();
    mctx.moveTo(-40, h + 40);
    for (let x = -40; x <= w + 60; x += 22) {
      const nx = x / Math.max(360, w);
      const ridge = Math.sin(nx * 2.8 - 0.8) * 20 + Math.sin(nx * 6.5) * 6;
      mctx.lineTo(x - this.tiltX * 42, baseY + 42 + ridge - this.tiltY * 14);
    }
    mctx.lineTo(w + 60, h + 40);
    mctx.closePath();
    mctx.fill();
    mctx.restore();
  }

  _drawMeadowLandscape(ctx, w, h, alt, vis) {
    const needMeadow =
      this._meadowAlt < 0 ||
      Math.abs(alt - this._meadowAlt) > 0.004 ||
      Math.abs(this.tiltX - this._meadowTiltX) > 0.012 ||
      Math.abs(this.tiltY - this._meadowTiltY) > 0.012;
    if (needMeadow) {
      this._bakeMeadowStatic(w, h, alt, vis);
    }

    ctx.drawImage(this._meadowCanvas, 0, 0, w, h);

    const sink = smoothstep(0.0, 0.34, alt) * h * 0.56;
    const baseY = h * 0.78 + sink;

    // Live rotating windmill sails
    const millX = w * 0.84 - this.tiltX * 26;
    const millY = baseY - 20 - this.tiltY * 10;
    ctx.save();
    ctx.globalAlpha = vis * 0.88;
    ctx.translate(millX, millY - 12);
    ctx.rotate(this.time * 0.85);
    ctx.strokeStyle = '#fff7e8';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -16);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 245, 224, 0.82)';
      ctx.fillRect(1, -15, 4.5, 11);
    }
    ctx.restore();

    // Live painted wildflowers & wind-swaying grass tufts along foreground crest
    ctx.save();
    ctx.globalAlpha = vis * 0.85;
    const step = Math.max(24, w / 22);
    for (let x = 14; x < w - 10; x += step) {
      const nx = x / Math.max(360, w);
      const ridge = Math.sin(nx * 2.8 - 0.8) * 20 + Math.sin(nx * 6.5) * 6;
      const gx = x - this.tiltX * 42;
      const gy = baseY + 44 + ridge - this.tiltY * 14;
      const sway = Math.sin(this.time * 2.4 + x * 0.05) * 5;
      ctx.strokeStyle = '#5da65e';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(gx, gy + 5);
      ctx.quadraticCurveTo(gx + sway * 0.5, gy - 4, gx + sway, gy - 11);
      ctx.stroke();
      if (Math.floor(x) % 2 === 0) {
        ctx.fillStyle = Math.floor(x) % 4 === 0 ? '#fff5cc' : '#ff9f80';
        ctx.beginPath();
        ctx.arc(gx + sway, gy - 11, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  _drawCloudSeaFloor(ctx, w, h, alt, biome, vis) {
    ctx.save();
    // 3 perspective bands creating a true 2.5D endless ocean of clouds beneath you
    const bands = [
      { yFrac: 0.72, z: 0.25, col: biome.cloudTop, alpha: 0.52, rBase: 42 },
      { yFrac: 0.81, z: 0.48, col: biome.cloudMid, alpha: 0.78, rBase: 58 },
      { yFrac: 0.92, z: 0.75, col: biome.cloudBot, alpha: 0.92, rBase: 76 },
    ];
    // Sea slowly drops as you climb even higher toward space
    const drop = smoothstep(0.58, 0.94, alt) * h * 0.24;

    for (let b = 0; b < bands.length; b++) {
      const band = bands[b];
      const yBase = h * band.yFrac + drop - this.tiltY * (band.z * 22);
      const scroll = (this.time * (8 + b * 7)) % (band.rBase * 2.1);

      const grad = ctx.createLinearGradient(0, yBase - band.rBase, 0, h + 30);
      grad.addColorStop(0, rgbStr(b === 0 ? biome.cloudTop : biome.cloudMid, band.alpha * vis));
      grad.addColorStop(0.5, rgbStr(band.col, band.alpha * vis));
      grad.addColorStop(1, rgbStr(biome.cloudBot, band.alpha * vis));
      ctx.fillStyle = grad;

      ctx.beginPath();
      ctx.moveTo(-120, h + 40);
      for (let x = -120; x <= w + 160; x += band.rBase * 1.15) {
        const px = x + scroll - this.tiltX * (band.z * 36);
        const bob = Math.sin(x * 0.015 + b * 2 + this.time * 0.4) * 10;
        ctx.arc(px, yBase + bob, band.rBase * (0.85 + 0.22 * Math.sin(x * 0.02 + b)), Math.PI, 0, false);
      }
      ctx.lineTo(w + 180, h + 40);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  _drawStormAnvils(ctx, w, h, vis) {
    ctx.save();
    const cx1 = w * 0.22 - this.tiltX * 22;
    const cx2 = w * 0.78 - this.tiltX * 28;
    const cy = h * 0.68 - this.tiltY * 14;

    // Internal warm amber & electric cyan lightning glow inside distant thunderheads
    if (this.lightningFlash > 0.04) {
      const gx = this.time % 2 > 1 ? cx1 : cx2;
      const g = ctx.createRadialGradient(gx, cy - 20, 8, gx, cy - 20, 175);
      g.addColorStop(0, `rgba(255, 224, 140, ${0.72 * this.lightningFlash * vis})`);
      g.addColorStop(0.45, `rgba(120, 210, 255, ${0.32 * this.lightningFlash * vis})`);
      g.addColorStop(1, 'rgba(80, 140, 220, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(gx, cy - 20, 175, 0, Math.PI * 2);
      ctx.fill();

      // Delicate artistic forked lightning silhouette inside the distant cloud
      if (this.lightningFlash > 0.42) {
        ctx.strokeStyle = `rgba(255, 246, 206, ${this.lightningFlash * vis * 0.85})`;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(gx, cy - 55);
        ctx.lineTo(gx - 12, cy - 20);
        ctx.lineTo(gx + 8, cy - 12);
        ctx.lineTo(gx - 6, cy + 32);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  _drawCloudLayer(ctx, w, h, alt, biome, zMin, zMax) {
    const spaceThin = 1 - smoothstep(0.80, 0.99, alt) * 0.86;
    if (spaceThin <= 0.04 || this._cloudSprites.length === 0) return;

    ctx.save();
    const ySpan = lerp(0.56, 1.0, smoothstep(0.0, 0.22, alt));
    const unitScale = (Math.min(w, h) * 0.085) / 64;
    for (const c of this.clouds) {
      if (c.z < zMin || c.z >= zMax) continue;
      const sprite = this._cloudSprites[c.spriteIdx || 0];
      const px = c.x * w - this.tiltX * (c.z * 58);
      const py = c.y * h * ySpan - this.tiltY * (c.z * 32);
      const drawW = sprite.width * unitScale * c.scale;
      const drawH = sprite.height * unitScale * c.scale;
      const alpha = (c.z > 0.75 ? 0.34 : 0.45 + c.z * 0.42) * spaceThin;

      ctx.globalAlpha = alpha;
      ctx.drawImage(sprite, px - drawW * 0.5, py - drawH * 0.62, drawW, drawH);
    }
    ctx.restore();
  }

  _drawBirds(ctx, w, h, vis) {
    ctx.save();
    ctx.strokeStyle = `rgba(38, 62, 92, ${0.58 * vis})`;
    ctx.lineCap = 'round';
    for (const b of this.birds) {
      const x = b.x * w - this.tiltX * (b.z * 30);
      const y = b.y * h + Math.sin(this.time * 1.6 + b.phase) * 9 - this.tiltY * (b.z * 16);
      const flap = Math.sin(this.time * b.flapSpeed + b.phase) * b.size * 0.65;
      ctx.lineWidth = 1.4 + b.z * 0.7;
      ctx.beginPath();
      ctx.moveTo(x - b.size, y - flap);
      ctx.quadraticCurveTo(x - b.size * 0.35, y - b.size * 0.45, x, y);
      ctx.quadraticCurveTo(x + b.size * 0.35, y - b.size * 0.45, x + b.size, y - flap);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawDistantBalloons(ctx, w, h, vis) {
    ctx.save();
    const specs = [
      { fx: 0.16, fy: 0.34, s: 1.0, col: '#ff7b54', stripe: '#fff1d6', z: 0.32, ph: 0.4 },
      { fx: 0.85, fy: 0.29, s: 0.72, col: '#4ecdc4', stripe: '#fff9eb', z: 0.22, ph: 2.1 },
      { fx: 0.26, fy: 0.52, s: 0.56, col: '#f59e0b', stripe: '#fff4d2', z: 0.18, ph: 4.3 },
    ];
    for (const b of specs) {
      const bx = b.fx * w + Math.sin(this.time * 0.35 + b.ph) * 14 - this.tiltX * (b.z * 34);
      const by = b.fy * h + Math.cos(this.time * 0.55 + b.ph) * 9 - this.tiltY * (b.z * 20);
      const r = 15 * b.s;
      ctx.globalAlpha = vis * 0.86;
      // Balloon envelope
      ctx.fillStyle = b.col;
      ctx.beginPath();
      ctx.ellipse(bx, by, r * 0.86, r, 0, 0, Math.PI * 2);
      ctx.fill();
      // Sunlit cream highlight stripe
      ctx.fillStyle = b.stripe;
      ctx.globalAlpha = vis * 0.42;
      ctx.beginPath();
      ctx.ellipse(bx - r * 0.18, by - r * 0.04, r * 0.34, r * 0.92, 0, 0, Math.PI * 2);
      ctx.fill();
      // Basket & ropes
      ctx.globalAlpha = vis * 0.78;
      ctx.strokeStyle = '#7c4a32';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(bx - r * 0.3, by + r * 0.92);
      ctx.lineTo(bx - r * 0.18, by + r * 1.42);
      ctx.moveTo(bx + r * 0.3, by + r * 0.92);
      ctx.lineTo(bx + r * 0.18, by + r * 1.42);
      ctx.stroke();
      ctx.fillStyle = '#8b5a3c';
      ctx.fillRect(bx - r * 0.28, by + r * 1.4, r * 0.56, r * 0.42);
    }
    ctx.restore();
  }

  _drawLanterns(ctx, w, h, vis) {
    ctx.save();
    for (const l of this.lanterns) {
      const x = l.x * w + Math.sin(this.time * 0.9 + l.sway) * 10 - this.tiltX * (l.z * 28);
      const y = l.y * h - this.tiltY * (l.z * 18);
      if (this._lanternGlow) {
        const gSize = l.size * 6.8;
        ctx.globalAlpha = vis;
        ctx.drawImage(this._lanternGlow, x - gSize * 0.5, y - gSize * 0.5, gSize, gSize);
      }

      // Tiny 2.5D glowing paper lantern cylinder
      ctx.globalAlpha = 1;
      ctx.fillStyle = `rgba(255, 232, 174, ${0.9 * vis})`;
      ctx.beginPath();
      ctx.roundRect(x - l.size * 0.55, y - l.size * 0.75, l.size * 1.1, l.size * 1.45, 3);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawWindRibbons(ctx, w, h, alt, biome) {
    ctx.save();
    ctx.lineCap = 'round';
    const stormAngle = smoothstep(0.56, 0.78, alt) * (1 - smoothstep(0.84, 0.96, alt)) * 0.24;

    for (const r of this.windRibbons) {
      const startX = r.x * w - this.tiltX * 26;
      const startY = r.y * h - this.tiltY * 14;
      const len = r.len * w;
      const grad = ctx.createLinearGradient(startX - len, startY, startX, startY);
      grad.addColorStop(0, rgbStr(biome.windColor, 0));
      grad.addColorStop(0.55, rgbStr(biome.windColor, r.alpha));
      grad.addColorStop(1, rgbStr(biome.windColor, 0));

      ctx.strokeStyle = grad;
      ctx.lineWidth = r.width;
      ctx.beginPath();
      const segs = 14;
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const x = startX - len * (1 - t);
        const y =
          startY +
          Math.sin(t * Math.PI * 2.2 + this.time * 2.1 + r.phase) * r.amp * Math.sin(t * Math.PI) +
          (t - 0.5) * len * stormAngle;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      // Graceful Ghibli wind spiral curl at the tip!
      if (r.curl) {
        const cx = startX + 2;
        const cy = startY - 7 + len * 0.5 * stormAngle;
        ctx.arc(cx, cy, 7.5, Math.PI * 0.5, -Math.PI * 0.85, true);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawMotes(ctx, w, h, alt, biome) {
    ctx.save();
    const isStorm = smoothstep(0.58, 0.74, alt) * (1 - smoothstep(0.84, 0.96, alt));
    for (const m of this.motes) {
      const px = m.x * w - this.tiltX * (m.z * 38);
      const py = m.y * h - this.tiltY * (m.z * 20);
      const pulse = 0.45 + 0.55 * Math.sin(this.time * 2.4 + m.phase);
      if (isStorm > 0.35) {
        // Slanted high-altitude ice/wind glints
        ctx.strokeStyle = `rgba(210, 245, 255, ${0.42 * isStorm * pulse})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + 14 * m.z, py + 5 * m.z);
        ctx.stroke();
      } else {
        ctx.fillStyle = rgbStr(biome.sunColor, 0.42 * pulse);
        ctx.beginPath();
        ctx.arc(px, py, m.r * m.z, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  _drawAscentStreaks(ctx, w, h, intensity) {
    ctx.save();
    const alpha = clamp(intensity * 0.36, 0, 0.42);
    ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
    ctx.lineCap = 'round';
    for (let i = 0; i < 16; i++) {
      const x = ((i * 97 + Math.sin(i * 3) * 40) % w + w) % w;
      const y = ((this.time * 900 + i * 173) % (h + 240)) - 120;
      const len = 48 + (i % 4) * 28;
      ctx.lineWidth = 1.2 + (i % 2) * 0.8;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + len);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawDragTrail(ctx) {
    if (this.dragTrail.length < 2) return;
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 1; i < this.dragTrail.length; i++) {
      const a = this.dragTrail[i - 1];
      const b = this.dragTrail[i];
      ctx.strokeStyle = b.color;
      ctx.globalAlpha = clamp(b.life * 0.65, 0, 0.65);
      ctx.lineWidth = Math.max(1.5, b.life * 9);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawFlights(ctx) {
    if (this.flights.length === 0) return;
    ctx.save();
    for (const f of this.flights) {
      // Glowing curved contrail ribbon
      if (f.trail.length > 1) {
        ctx.lineCap = 'round';
        for (let i = 1; i < f.trail.length; i++) {
          const p0 = f.trail[i - 1];
          const p1 = f.trail[i];
          ctx.strokeStyle = f.color;
          ctx.globalAlpha = clamp(p1.life * 0.68, 0, 0.68);
          ctx.lineWidth = Math.max(1.5, p1.life * 7);
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }
      }

      // Compute banking angle from last trail segment
      const n = f.trail.length;
      let ang = 0;
      if (n >= 2) {
        ang = Math.atan2(f.trail[n - 1].y - f.trail[n - 2].y, f.trail[n - 1].x - f.trail[n - 2].x);
      }
      const x = f.curX ?? f.fromX;
      const y = f.curY ?? f.fromY;
      const s = f.curScale ?? 1;

      ctx.save();
      ctx.globalAlpha = 1;
      // Soft ground/cloud drop shadow beneath flying courier for 2.5D height cue!
      ctx.fillStyle = 'rgba(18, 32, 62, 0.16)';
      ctx.beginPath();
      ctx.ellipse(x, y + 32 * s, 14 * s, 5 * s, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.translate(x, y);
      ctx.scale(s, s);

      // Luminous aura behind courier
      const aura = ctx.createRadialGradient(0, 0, 2, 0, 0, 26);
      aura.addColorStop(0, 'rgba(255,255,255,0.85)');
      aura.addColorStop(0.5, f.color + '66');
      aura.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate(ang);
      // Handcrafted 2.5D Origami Paper-Plane Courier
      ctx.fillStyle = '#fffdf8';
      ctx.beginPath();
      ctx.moveTo(18, 0);
      ctx.lineTo(-14, -12);
      ctx.lineTo(-7, 0);
      ctx.closePath();
      ctx.fill();

      // Shaded underside wing fold (2.5D depth!)
      ctx.fillStyle = f.color;
      ctx.beginPath();
      ctx.moveTo(18, 0);
      ctx.lineTo(-7, 0);
      ctx.lineTo(-14, 12);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#d9d3c9';
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(-9, 3);
      ctx.lineTo(-13, 8);
      ctx.closePath();
      ctx.fill();

      ctx.restore();

      // Crisp floating micro-tag under courier if labeled
      if (f.label) {
        ctx.save();
        ctx.font = '700 11px "JetBrains Mono", monospace';
        const tw = ctx.measureText(f.label).width + 14;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
        ctx.beginPath();
        ctx.roundRect(x - tw / 2, y - 34, tw, 20, 10);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(f.label, x, y - 24);
        ctx.restore();
      }
    }
    ctx.restore();
  }

  _drawBursts(ctx) {
    if (this.bursts.length === 0) return;
    ctx.save();
    for (const p of this.bursts) {
      const a = clamp(p.life / p.maxLife, 0, 1);
      ctx.globalAlpha = a;
      if (p.shape === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 3.5 * a;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.shape === 'petal') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot || 0);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.r * 1.4, p.r * 0.75, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * a + 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}
