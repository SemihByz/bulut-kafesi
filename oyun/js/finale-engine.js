/**
 * Bulut Kafesi — 5 Perdelik Sinematik Uzay Finali & Müzik Senkronlu Ses Yönetmeni (PC / Akıllı Tahta)
 *
 * Müzik (finale-music.m4a) ile birebir ritim senkronu:
 * Perde 1 (0.0s – 2.4s) : Arpej girişi — çağrı, enerji bağları ve dünyadan açık derin uzaya yükseliş
 * Perde 2 (2.4s – 6.45s): Yükselen arpej — tüm sınıfın organik 3D yıldız sürüsüyle birleşmesi
 * Perde 3 (6.45s – 13.0s): İlk davul & build-up — süpernova birleşimi ve drop'a kadar şarj olan enerji çekirdeği
 * Perde 4 (13.0s – 17.5s): ANA DROP! — ekran sınırlarından çıkmadan sarmal galaksinin kalbine 3D hiper-hızlı fırlatma & uzak yıldız parıltısı (✦)
 * Perde 5 (18.0s – ∞)   : Devasa 3D "TEŞEKKÜRLER" ekranı, ritimle nefes alan ışık halesi & sınıf imzası
 */

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const easeInOutCubic = (t) => {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
const easeOutExpo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * clamp(t, 0, 1)));

function hexToRgb(hex) {
  const clean = String(hex || '#ffd166').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return [255, 209, 102];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const FINALE_MUSIC_URL = './audio/finale/finale-music.m4a?v=1';

const FINALE_SFX_URLS = {
  lift: './audio/finale/lift.mp3',
  impact: './audio/finale/impact.mp3',
  launch: './audio/finale/launch.mp3',
  sparkle: './audio/finale/sparkle.mp3',
  shimmer: './audio/finale/shimmer.mp3',
};

/**
 * Stüdyo düzeyinde Web Audio mikseri:
 * Kullanıcının final müziğini (finale-music.m4a) ana yıldız olarak çalar,
 * müziğin üzerine uyumsuz akor/orkestra bindirmeden sadece seçili whoosh/darbe efektlerini
 * hafifçe miksler ve gerçek zamanlı bas/ritim enerjisini görsellere aktarır!
 */
class FinaleAudioDirector {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.reverb = null;
    this.buffers = new Map();
    this.loadingPromise = null;
    this.activeNodes = [];
    this.timers = [];

    // Dedicated streaming music element + real-time beat analyser
    this.musicEl = null;
    this.musicSource = null;
    this.musicGain = null;
    this.analyser = null;
    this.freqData = null;
    this.beatEnergy = 0;
  }

  _ensureMusicElement() {
    if (this.musicEl) return;
    const el = document.createElement('audio');
    el.src = FINALE_MUSIC_URL;
    el.preload = 'auto';
    el.playsInline = true;
    el.loop = false;
    el.crossOrigin = 'anonymous';
    this.musicEl = el;
  }

  async prepare() {
    this._ensureMusicElement();

    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();

      // Mastering chain: gentle cinema compressor -> destination
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -9;
      comp.knee.value = 18;
      comp.ratio.value = 3.8;
      comp.attack.value = 0.004;
      comp.release.value = 0.22;

      this.master = this.ctx.createGain();
      this.master.gain.value = 0.96;
      this.master.connect(comp);
      comp.connect(this.ctx.destination);

      // Connect music element once to Web Audio graph + real-time beat analyser
      try {
        this.musicSource = this.ctx.createMediaElementSource(this.musicEl);
        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.value = 0.92;
        this.analyser = this.ctx.createAnalyser();
        this.analyser.fftSize = 128;
        this.analyser.smoothingTimeConstant = 0.72;
        this.freqData = new Uint8Array(this.analyser.frequencyBinCount);

        this.musicSource.connect(this.musicGain);
        this.musicGain.connect(this.analyser);
        this.analyser.connect(this.master);
      } catch (_) {}

      // Synthetic lush cosmic cathedral stereo reverb impulse for subtle SFX tails
      this.reverb = this._createSpaceReverb(2.6, 2.5);
      const revGain = this.ctx.createGain();
      revGain.gain.value = 0.26;
      this.reverb.connect(revGain);
      revGain.connect(this.master);
    }

    if (this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch (_) {}
    }

    if (!this.loadingPromise) {
      this.loadingPromise = Promise.allSettled(
        Object.entries(FINALE_SFX_URLS).map(async ([key, url]) => {
          try {
            const res = await fetch(url);
            if (!res.ok) return;
            const arr = await res.arrayBuffer();
            const decoded = await this.ctx.decodeAudioData(arr);
            this.buffers.set(key, decoded);
          } catch (_) {}
        })
      );
    }

    return this.loadingPromise;
  }

  /** Returns normalized [0..1] live low-end beat intensity for visual reactivity */
  sampleBeatEnergy() {
    if (!this.analyser || !this.freqData || !this.musicEl || this.musicEl.paused) {
      this.beatEnergy *= 0.88;
      return this.beatEnergy;
    }
    this.analyser.getByteFrequencyData(this.freqData);
    let sum = 0;
    const bins = 8; // sub-bass & kick punch range
    for (let i = 0; i < bins; i++) sum += this.freqData[i];
    const raw = clamp(sum / (bins * 255), 0, 1);
    // Punchy fast attack, smooth release
    this.beatEnergy = raw > this.beatEnergy ? lerp(this.beatEnergy, raw, 0.55) : lerp(this.beatEnergy, raw, 0.14);
    return this.beatEnergy;
  }

  /** Current playback position in seconds when music is actively running */
  getMusicTime() {
    if (!this.musicEl || this.musicEl.paused || this.musicEl.ended) return null;
    return this.musicEl.currentTime;
  }

  _createSpaceReverb(duration = 3.0, decay = 2.4) {
    const sr = this.ctx.sampleRate;
    const len = Math.floor(sr * duration);
    const impulse = this.ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const env = Math.pow(1 - i / len, decay);
        data[i] = (Math.random() * 2 - 1) * env * 0.45;
      }
    }
    const conv = this.ctx.createConvolver();
    conv.buffer = impulse;
    return conv;
  }

  _trackNode(node) {
    this.activeNodes.push(node);
    return node;
  }

  _schedule(delaySec, fn) {
    const id = setTimeout(() => {
      try {
        fn();
      } catch (_) {}
    }, Math.max(0, delaySec * 1000));
    this.timers.push(id);
  }

  _playClip(name, { gain = 0.85, rate = 1.0, wet = 0.25, pan = 0, fadeOutAt = null, fadeDur = 1.0 } = {}) {
    if (!this.ctx || !this.master) return;
    const buf = this.buffers.get(name);
    if (!buf) return;
    const now = this.ctx.currentTime;
    const src = this._trackNode(this.ctx.createBufferSource());
    src.buffer = buf;
    src.playbackRate.value = rate;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, now);
    if (fadeOutAt !== null) {
      g.gain.setValueAtTime(gain, now + fadeOutAt);
      g.gain.exponentialRampToValueAtTime(0.001, now + fadeOutAt + fadeDur);
    }

    let out = g;
    if (typeof this.ctx.createStereoPanner === 'function' && pan !== 0) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = clamp(pan, -1, 1);
      g.connect(p);
      out = p;
    }

    src.connect(g);
    out.connect(this.master);
    if (wet > 0 && this.reverb) {
      const wg = this.ctx.createGain();
      wg.gain.value = wet;
      out.connect(wg);
      wg.connect(this.reverb);
    }
    src.start(now);
  }

  /** Deep cinematic sub-bass riser + chest-thump impact drop */
  _playSubEnergySwell(durationSec = 6.8) {
    if (!this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    const osc1 = this._trackNode(this.ctx.createOscillator());
    const osc2 = this._trackNode(this.ctx.createOscillator());
    const filt = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();

    osc1.type = 'sawtooth';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(38, now);
    osc1.frequency.exponentialRampToValueAtTime(76, now + durationSec);
    osc2.frequency.setValueAtTime(55, now);
    osc2.frequency.exponentialRampToValueAtTime(110, now + durationSec);

    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(110, now);
    filt.frequency.exponentialRampToValueAtTime(540, now + durationSec);
    filt.Q.value = 3.2;

    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(0.24, now + 1.8);
    g.gain.linearRampToValueAtTime(0.36, now + durationSec - 0.15);
    g.gain.exponentialRampToValueAtTime(0.001, now + durationSec + 0.12);

    osc1.connect(filt);
    osc2.connect(filt);
    filt.connect(g);
    g.connect(this.master);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + durationSec + 0.2);
    osc2.stop(now + durationSec + 0.2);
  }

  _playSubImpactDrop() {
    if (!this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    const osc = this._trackNode(this.ctx.createOscillator());
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.exponentialRampToValueAtTime(30, now + 1.35);

    g.gain.setValueAtTime(0.55, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.7);

    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 1.8);
  }

  /** Crystalline distant anime/cinema star-glint ping (✦) */
  _playDistantStarGlint() {
    if (!this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    const freqs = [1174.66, 1760.0, 2349.32, 3520.0]; // D6, A6, D7, A7
    freqs.forEach((f, idx) => {
      const osc = this._trackNode(this.ctx.createOscillator());
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.03);
      g.gain.setValueAtTime(0.0001, now + idx * 0.03);
      g.gain.exponentialRampToValueAtTime(0.11 / (idx + 1), now + idx * 0.03 + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 2.4 + idx * 0.12);
      osc.connect(g);
      g.connect(this.master);
      if (this.reverb) g.connect(this.reverb);
      osc.start(now + idx * 0.03);
      osc.stop(now + 2.8);
    });
  }

  /** Lush ethereal D-major-9th cosmic choir pad underneath the 3D TEŞEKKÜRLER reveal */
  _playMajesticThanksChord() {
    if (!this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    const notes = [73.42, 146.83, 220.0, 293.66, 369.99, 440.0, 659.25]; // D2 D3 A3 D4 F#4 A4 E5
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, now);
    filter.frequency.exponentialRampToValueAtTime(1950, now + 3.2);
    filter.frequency.exponentialRampToValueAtTime(780, now + 11.5);

    const bus = this.ctx.createGain();
    bus.gain.setValueAtTime(0.0001, now);
    bus.gain.exponentialRampToValueAtTime(0.24, now + 2.8);
    bus.gain.setValueAtTime(0.22, now + 7.5);
    bus.gain.exponentialRampToValueAtTime(0.0001, now + 14.5);

    filter.connect(bus);
    bus.connect(this.master);
    if (this.reverb) bus.connect(this.reverb);

    notes.forEach((freq, i) => {
      const osc = this._trackNode(this.ctx.createOscillator());
      const g = this.ctx.createGain();
      osc.type = i < 2 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.setValueAtTime((i % 2 === 0 ? 1 : -1) * 4.5, now);
      g.gain.value = i < 2 ? 0.34 : 0.16;
      osc.connect(g);
      g.connect(filter);
      osc.start(now);
      osc.stop(now + 15.0);
    });
  }

  async playSequence() {
    this.stop();
    await this.prepare();

    // Start the user's hero finale music track immediately from 0:00!
    if (this.musicEl) {
      try {
        this.musicEl.currentTime = 0;
        if (this.musicGain && this.ctx) {
          this.musicGain.gain.cancelScheduledValues(this.ctx.currentTime);
          this.musicGain.gain.setValueAtTime(0.92, this.ctx.currentTime);
        }
        const p = this.musicEl.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch (_) {}
    }

    // Tasteful, non-clashing atmospheric SFX layered softly UNDER the music:
    // (No competing chords, orchestra, or tonal risers!)
    this._schedule(0.15, () => {
      this._playClip('sparkle', { gain: 0.24, rate: 1.0, wet: 0.35 });
    });

    // ACT 1 -> 2: Subtle atmospheric lift whoosh leaving Earth
    this._schedule(1.05, () => {
      this._playClip('lift', { gain: 0.34, rate: 0.94, wet: 0.30 });
    });

    // ACT 3: First drum beat kicks in (6.45s) -> Supernova fusion charge-up!
    this._schedule(6.42, () => {
      this._playClip('impact', { gain: 0.44, rate: 0.96, wet: 0.32 });
      this._playSubImpactDrop();
    });

    // ACT 4: MAIN BEAT DROP (13.0s) -> Hyper-velocity 3D launch into the galaxy core!
    this._schedule(12.98, () => {
      this._playClip('impact', { gain: 0.50, rate: 1.0, wet: 0.35 });
      this._playClip('launch', { gain: 0.44, rate: 0.98, wet: 0.34 });
      this._playSubImpactDrop();
    });

    // ACT 4 END: Far-distant pinpoint final star-glint (✦)
    this._schedule(17.48, () => {
      this._playClip('sparkle', { gain: 0.34, rate: 1.15, wet: 0.42 });
    });

    // ACT 5: Colossal 3D "TEŞEKKÜRLER" shimmer reveal
    this._schedule(18.0, () => {
      this._playClip('shimmer', { gain: 0.42, rate: 0.98, wet: 0.48 });
    });
  }

  stop() {
    for (const id of this.timers) clearTimeout(id);
    this.timers = [];
    for (const n of this.activeNodes) {
      try {
        n.stop?.();
        n.disconnect?.();
      } catch (_) {}
    }
    this.activeNodes = [];
    this.beatEnergy = 0;
    if (this.musicEl) {
      try {
        this.musicEl.pause();
        this.musicEl.currentTime = 0;
      } catch (_) {}
    }
  }
}

/**
 * 5 Perdelik Sinematik Uzay Finali Görsel Motoru
 */
export class CosmicFinaleController {
  constructor() {
    this.active = false;
    this.t = 0;
    this.room = 'SINIF1';

    this.audio = new FinaleAudioDirector();

    // Assets (preload silently on desktop so first click is instant!)
    this.spaceBg = null;
    this.spaceReady = false;
    this.thanksImg = null;
    this.thanksCanvas = null; // Clean alpha-verified 3D title + shimmer buffer
    this.thanksShimmerCanvas = null;
    this.thanksReady = false;

    // Scene state per run
    this.stars = [];          // Every real student + harmonic spirit companions
    this.realParticipants = [];
    this.champions = [];
    this.warpStars = [];      // 950+ 3D perspective stars
    this.burstSparks = [];    // Supernova & wake 2D/3D particles
    this.shockwaves = [];
    this.wakeRings = [];      // 3D sonic light rings left behind during launch
    this.wakePath = [];       // 3D trajectory history for shimmering beam contrail
    this.wakeGlitters = [];   // 3D floating glittering stardust wake behind the receding beam
    this.dissolvingPills = [];
    this.thanksMotes = [];
    this.nebulaRibbons = [];  // Organic swirling vortex plasma tendrils

    this.shake = 0;
    this.flash = 0;
    this.flashHue = 190;
    this.beat = 0;
    this.fusionTriggered = false;
    this.launchTriggered = false;
    this.glintTriggered = false;
    this.thanksShown = false;

    this._onRevealControls = null;
    this._preloadAssets();
  }

  _preloadAssets() {
    // 1. Open Deep Space 16:9 Cosmic Panorama (with majestic planets & elevated horizon!)
    const sp = new Image();
    sp.decoding = 'async';
    sp.onload = () => {
      this.spaceBg = sp;
      this.spaceReady = true;
    };
    sp.src = './assets/finale-space-16x9.jpg?v=2';

    // 2. Majestic 3D Transparent "TEŞEKKÜRLER" Emblem
    const th = new Image();
    th.decoding = 'async';
    th.onload = () => {
      this.thanksImg = th;
      this.thanksCanvas = this._prepareThanksCanvas(th);
      this.thanksShimmerCanvas = document.createElement('canvas');
      this.thanksShimmerCanvas.width = this.thanksCanvas.width;
      this.thanksShimmerCanvas.height = this.thanksCanvas.height;
      this.thanksReady = true;
    };
    th.src = './assets/finale-thanks.png?v=1';
  }

  /**
   * Akıllı şeffaflık hazırlayıcı:
   * - Eğer kullanıcı gerçek şeffaf PNG koyduysa doğrudan kullanır.
   * - Eğer kullanıcı saf siyah arka planlı Nano Banana görseli koyduysa köşeleri algılayıp
   *   otomatik olarak kusursuz şeffaf alfa çıkarır (sıfır siyah kutu!).
   */
  _prepareThanksCanvas(img) {
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0, w, h);

    try {
      const id = g.getImageData(0, 0, w, h);
      const d = id.data;
      const samplePts = [
        0,
        (w - 1) * 4,
        (h - 1) * w * 4,
        ((h - 1) * w + (w - 1)) * 4,
      ];
      const alreadyTransparent = samplePts.every((o) => d[o + 3] < 24);
      if (alreadyTransparent) return c;

      const blackBg = samplePts.every((o) => Math.max(d[o], d[o + 1], d[o + 2]) < 26);
      if (blackBg) {
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i], gr = d[i + 1], b = d[i + 2];
          const mx = Math.max(r, gr, b);
          if (mx <= 18) {
            d[i + 3] = 0;
          } else if (mx < 88) {
            const a = clamp((mx - 18) / 70, 0, 1);
            d[i + 3] = Math.round(a * 255);
            d[i] = Math.min(255, Math.round(r / a));
            d[i + 1] = Math.min(255, Math.round(gr / a));
            d[i + 2] = Math.min(255, Math.round(b / a));
          }
        }
        g.putImageData(id, 0, 0);
      }
    } catch (_) {}
    return c;
  }

  /**
   * Starts the full 5-act PC cosmic finale!
   */
  start({ actors, room, w, h, onRevealControls }) {
    this.active = true;
    this.t = 0;
    this.room = room || 'SINIF1';
    this._onRevealControls = onRevealControls || null;

    this.shake = 0;
    this.flash = 0;
    this.fusionTriggered = false;
    this.launchTriggered = false;
    this.glintTriggered = false;
    this.thanksShown = false;
    this.burstSparks = [];
    this.shockwaves = [];
    this.wakeRings = [];
    this.wakePath = [];
    this.wakeGlitters = [];
    this.dissolvingPills = [];

    // 1. Capture EVERY SINGLE student currently on screen (including unfinished ones!)
    const actorList = Array.from(actors || []);
    this.realParticipants = actorList
      .slice()
      .sort((a, b) => Number(b.done) - Number(a.done) || (b.stars || 0) - (a.stars || 0) || (b.curAlt || 0) - (a.curAlt || 0));

    const paletteFallback = ['#ffd166', '#5ef2d6', '#38bdf8', '#c084fc', '#ff6b6b', '#f472b6', '#4ade80'];

    this.stars = actorList.map((a, idx) => {
      const x0 = a.drawX ?? w * (0.2 + 0.6 * ((idx * 0.618) % 1));
      const y0 = a.drawY ?? h * (0.85 - 0.72 * clamp(a.curAlt ?? a.alt ?? 0, 0, 1));
      const col = a.color || paletteFallback[idx % paletteFallback.length];
      const isChamp = Boolean(a.done || (a.lvl ?? 0) >= 6 || (a.curAlt ?? a.alt ?? 0) >= 0.96);

      // Dissolving name ember bursts
      this.dissolvingPills.push({
        x: x0,
        y: y0 + 24,
        label: `${a.done ? '👑 ' : ''}${a.name}  ★${a.stars || 0}`,
        color: col,
        life: 1.0,
      });

      // Organic randomized 3D orbital plane & turbulence per star (NO rigid neat circles!)
      const dir = Math.random() < 0.72 ? 1 : -1;
      return {
        id: a.id,
        name: a.name,
        color: col,
        rgb: hexToRgb(col),
        isReal: true,
        isChampion: isChamp,
        x0,
        y0,
        x: x0,
        y: y0,
        orbitAngle: Math.random() * Math.PI * 2,
        orbitRadius: Math.min(w, h) * (0.20 + Math.random() * 0.34),
        orbitSpeed: dir * (1.55 + Math.random() * 1.95),
        planeTilt: (Math.random() - 0.5) * 1.35,        // Each star orbits on its own angled 3D plane!
        eccX: 0.95 + Math.random() * 0.65,
        eccY: 0.45 + Math.random() * 0.52,
        wobbleFreq1: 1.8 + Math.random() * 2.8,
        wobbleFreq2: 3.1 + Math.random() * 3.5,
        wobbleAmp: 16 + Math.random() * 44,
        wobblePh: Math.random() * Math.PI * 2,
        pullPower: 1.15 + Math.random() * 0.85,         // Staggered organic arrival timing
        pullDelay: Math.random() * 0.14,
        helixPhase: Math.random() * Math.PI * 2,
        helixRadius: 24 + Math.random() * 24,
        size: isChamp ? 20 : 15,
        trail: [],
      };
    });

    // If few students are present, add pure luminous companion stardust spirits in class colors
    // with wildly varied organic orbits so the swarm feels alive and monumental!
    const desiredTotal = Math.max(22, this.stars.length);
    for (let i = this.stars.length; i < desiredTotal; i++) {
      const col = this.realParticipants.length > 0
        ? this.realParticipants[i % this.realParticipants.length].color || paletteFallback[i % paletteFallback.length]
        : paletteFallback[i % paletteFallback.length];
      const x0 = w * (0.08 + 0.84 * Math.random());
      const y0 = h * (0.14 + 0.76 * Math.random());
      const dir = Math.random() < 0.68 ? 1 : -1;
      this.stars.push({
        id: `spirit_${i}`,
        name: '',
        color: col,
        rgb: hexToRgb(col),
        isReal: false,
        isChampion: false,
        x0,
        y0,
        x: x0,
        y: y0,
        orbitAngle: Math.random() * Math.PI * 2,
        orbitRadius: Math.min(w, h) * (0.16 + Math.random() * 0.40),
        orbitSpeed: dir * (1.35 + Math.random() * 2.3),
        planeTilt: (Math.random() - 0.5) * 1.65,
        eccX: 0.85 + Math.random() * 0.75,
        eccY: 0.38 + Math.random() * 0.58,
        wobbleFreq1: 1.5 + Math.random() * 3.2,
        wobbleFreq2: 2.8 + Math.random() * 4.0,
        wobbleAmp: 20 + Math.random() * 52,
        wobblePh: Math.random() * Math.PI * 2,
        pullPower: 1.05 + Math.random() * 1.05,
        pullDelay: Math.random() * 0.18,
        helixPhase: Math.random() * Math.PI * 2,
        helixRadius: 18 + Math.random() * 36,
        size: 8.5 + Math.random() * 5.5,
        trail: [],
      });
    }

    // Organic asymmetric swirling plasma filaments around the singularity (replaces rigid circles!)
    this.nebulaRibbons = [];
    for (let i = 0; i < 9; i++) {
      this.nebulaRibbons.push({
        angle0: (Math.PI * 2 * i) / 9 + (Math.random() - 0.5) * 0.4,
        speed: (i % 2 === 0 ? 1 : -1) * (0.7 + Math.random() * 1.1),
        tilt: (Math.random() - 0.5) * 1.2,
        radiusScale: 0.55 + Math.random() * 0.95,
        arcLen: 0.9 + Math.random() * 1.4,
        hueOffset: i * 38,
        wobblePh: Math.random() * Math.PI * 2,
      });
    }

    // Champions anchor the Act 1 summoning lightning tethers
    this.champions = this.stars.filter((s) => s.isChampion);
    if (this.champions.length === 0 && this.stars.length > 0) {
      // Fallback: pick highest star
      const highest = this.stars.reduce((best, cur) => (cur.y0 < best.y0 ? cur : best), this.stars[0]);
      this.champions = [highest];
    }

    // 2. Initialize 950-star 3D perspective warp field
    this.warpStars = [];
    for (let i = 0; i < 950; i++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 0.06 + Math.pow(Math.random(), 0.62) * 1.35;
      const tintPick = Math.random();
      const color =
        tintPick < 0.22 ? '#a5f3fc' :
        tintPick < 0.40 ? '#fde68a' :
        tintPick < 0.52 ? '#e9d5ff' : '#ffffff';
      this.warpStars.push({
        x: Math.cos(ang) * dist,
        y: Math.sin(ang) * dist * 0.72,
        z: 0.2 + Math.random() * 14.0,
        pz: 0,
        r: 0.6 + Math.pow(Math.random(), 2.2) * 2.0,
        color,
        tw: 1.5 + Math.random() * 3.5,
        ph: Math.random() * Math.PI * 2,
      });
    }

    // 3. Ethereal floating golden/aurora motes for the grand TEŞEKKÜRLER reveal
    this.thanksMotes = [];
    for (let i = 0; i < 110; i++) {
      this.thanksMotes.push({
        x: Math.random(),
        y: Math.random(),
        vx: (Math.random() - 0.5) * 0.012,
        vy: -(0.008 + Math.random() * 0.018),
        r: 1.1 + Math.random() * 2.8,
        color: i % 3 === 0 ? '#ffd166' : i % 3 === 1 ? '#78f5d4' : '#ffffff',
        ph: Math.random() * Math.PI * 2,
        tw: 1.6 + Math.random() * 3.0,
      });
    }

    // Fire studio multi-track soundscape immediately on click!
    this.audio.playSequence();
  }

  stop() {
    this.active = false;
    this.audio.stop();
  }

  /**
   * Returns how much of the Earth sky background should remain visible (1 -> 0 during Act 1 lift)
   */
  getEarthBlend() {
    if (!this.active) return 1;
    return 1 - smoothstep(1.05, 2.55, this.t);
  }

  /**
   * Vertical lift offset (px) applied to Earth sky during Act 1 ascent into space
   */
  getEarthLiftOffset(h) {
    if (!this.active) return 0;
    const p = smoothstep(0.65, 2.6, this.t);
    return p * p * h * 0.65;
  }

  update(dt, w, h) {
    if (!this.active) return;
    // Gently lock timeline to actual music playback time when streaming
    const musicT = this.audio.getMusicTime();
    if (musicT !== null && Math.abs(musicT - this.t) < 0.75) {
      this.t = lerp(this.t, musicT, 0.35);
    } else {
      this.t += dt;
    }
    this.beat = this.audio.sampleBeatEnergy();
    const t = this.t;
    // Pixel-locked to the elevated spiral galaxy core in finale-space-16x9.jpg (60% X, 29.5% Y)
    // while foreground convergence forms right in the open corridor between the ringed giant & nebula (49% X, 72% Y)!
    const vanishX = w * 0.60;
    const vanishY = h * 0.295;
    const convX = w * 0.49;
    const convY = h * 0.72;

    // Decay flash & camera shake smoothly
    this.flash = Math.max(0, this.flash - dt * 1.45);
    this.shake = Math.max(0, this.shake - dt * 2.6);

    // Continuous tension rumble during Act 2 convergence & Act 3 build-up to the 13.0s main drop
    if (t > 4.2 && t < 6.45) {
      const build = smoothstep(4.2, 6.42, t);
      this.shake = Math.max(this.shake, build * 0.42);
    } else if (t > 9.5 && t < 13.0) {
      const dropBuild = smoothstep(9.5, 12.96, t);
      this.shake = Math.max(this.shake, dropBuild * 0.62);
    }

    // Dissolve Act 1 name badges
    for (let i = this.dissolvingPills.length - 1; i >= 0; i--) {
      const dp = this.dissolvingPills[i];
      dp.life -= dt * 0.95;
      dp.y -= dt * 26;
      if (dp.life <= 0) this.dissolvingPills.splice(i, 1);
    }

    // Update 3D perspective warp starfield speed by act (synced to arpeggio -> drums -> build-up -> MAIN DROP!)
    let warpSpeed = 0.65;
    if (t < 2.4) warpSpeed = lerp(0.5, 3.2, smoothstep(0.9, 2.4, t));
    else if (t < 6.45) warpSpeed = lerp(3.2, 7.2, smoothstep(2.4, 6.45, t));
    else if (t < 13.0) warpSpeed = lerp(7.8, 15.5, smoothstep(6.45, 13.0, t)) + this.beat * 3.0;
    else if (t < 17.55) warpSpeed = lerp(28.0, 5.2, smoothstep(13.0, 17.55, t));
    else warpSpeed = 0.52 + this.beat * 1.45;

    for (const ws of this.warpStars) {
      ws.pz = ws.z;
      ws.z -= warpSpeed * dt;
      if (ws.z <= 0.16) {
        ws.z = 13.5 + Math.random() * 1.5;
        ws.pz = ws.z;
      }
    }

    // === ACT 1 & 2: Star Awakening -> Organic Chaotic 3D Swarm Convergence (0.0s -> 6.45s) ===
    if (t < 6.45) {
      for (const s of this.stars) {
        if (t < 2.2) {
          const lift = smoothstep(0.0, 2.2, t);
          const driftX = Math.sin(t * s.wobbleFreq1 + s.wobblePh) * 14 * lift;
          const driftY = Math.cos(t * s.wobbleFreq2 + s.wobblePh) * 10 * lift;
          s.x = lerp(s.x0, convX + (s.x0 - convX) * 0.85, lift * 0.30) + driftX;
          s.y = lerp(s.y0, Math.min(s.y0, h * 0.78) - 18 * lift, lift) + driftY;
        } else {
          // Organic, non-uniform 3D swooping swarm (each star has its own angled plane, speed & turbulence!)
          const rawP = clamp((t - 2.2) / 4.25, 0, 1);
          const p = clamp((rawP - s.pullDelay) / Math.max(0.2, 1 - s.pullDelay), 0, 1);
          const pull = Math.pow(p, s.pullPower);
          const spinAccel = 0.85 + p * 3.1 + 0.35 * Math.sin(t * 2.2 + s.wobblePh);
          s.orbitAngle += s.orbitSpeed * spinAccel * dt;

          const startX = lerp(s.x0, convX + (s.x0 - convX) * 0.85, 0.30);
          const startY = Math.min(s.y0, h * 0.78) - 18;

          // Wild organic breathing radius + dual harmonic radial wobble so NO neat circle ever forms!
          const wobble =
            Math.sin(t * s.wobbleFreq1 + s.wobblePh) * s.wobbleAmp +
            Math.cos(t * s.wobbleFreq2 - s.wobblePh * 1.4) * (s.wobbleAmp * 0.45);
          const rNow = Math.max(0, (s.orbitRadius + wobble) * (1 - pull));

          // Local angled 3D ellipse rotated by unique planeTilt per star!
          const lx = Math.cos(s.orbitAngle) * rNow * s.eccX;
          const ly = Math.sin(s.orbitAngle) * rNow * s.eccY;
          const cosT = Math.cos(s.planeTilt);
          const sinT = Math.sin(s.planeTilt);
          const rx = lx * cosT - ly * sinT;
          const ry = lx * sinT + ly * cosT;

          // Convergence center settles smoothly down to foreground launch corridor
          const targetCenterY = lerp(h * 0.54, convY, smoothstep(0.15, 0.95, rawP));
          const ox = convX + rx;
          const oy = targetCenterY + ry;

          const blendToOrbit = smoothstep(0, 0.28, rawP);
          s.x = lerp(startX, ox, blendToOrbit);
          s.y = lerp(startY, oy, blendToOrbit);

          // Silky comet ribbon trail
          s.trail.push({ x: s.x, y: s.y, life: 1 });
          if (s.trail.length > 36) s.trail.shift();

          if (Math.random() < (s.isReal ? 0.55 : 0.24)) {
            this.burstSparks.push({
              x: s.x + (Math.random() - 0.5) * 8,
              y: s.y + (Math.random() - 0.5) * 8,
              vx: (convX - s.x) * 0.35 + (Math.random() - 0.5) * 58,
              vy: (targetCenterY - s.y) * 0.35 + (Math.random() - 0.5) * 58,
              r: 1.3 + Math.random() * 2.5,
              color: s.color,
              life: 0.55 + Math.random() * 0.45,
              maxLife: 1.0,
              spark: Math.random() < 0.35,
            });
          }
        }
        for (let i = s.trail.length - 1; i >= 0; i--) {
          s.trail[i].life -= dt * 1.65;
          if (s.trail[i].life <= 0) s.trail.splice(i, 1);
        }
      }
    }

    // === ACT 3 TRIGGER: FIRST BEAT KICKS IN -> SUPERNOVA FUSION AT t = 6.45s ===
    if (t >= 6.45 && !this.fusionTriggered) {
      this.fusionTriggered = true;
      this.flash = 1.0;
      this.flashHue = 44; // Radiant golden-cyan supernova flash
      this.shake = 1.45;

      const swColors = ['#ffffff', '#ffd166', '#5ef2d6', '#f472b6', '#c084fc'];
      swColors.forEach((col, i) => {
        this.shockwaves.push({
          x: convX,
          y: convY,
          color: col,
          r: 10,
          maxR: Math.hypot(w, h) * (0.48 + i * 0.13),
          life: 1.0,
          speed: 1.08 - i * 0.13,
          width: 7 - i * 1.1,
        });
      });

      for (let i = 0; i < 440; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 85 + Math.pow(Math.random(), 0.65) * 780;
        const pick = this.stars[i % this.stars.length];
        this.burstSparks.push({
          x: convX,
          y: convY,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd * 0.80,
          r: 1.5 + Math.random() * 4.2,
          color: i % 4 === 0 ? '#ffffff' : pick ? pick.color : '#ffd166',
          life: 0.9 + Math.random() * 1.2,
          maxLife: 2.1,
          spark: i % 3 === 0,
        });
      }
    }

    // === ACT 4 TRIGGER: MAIN BEAT DROP (13.0s) -> HYPER-VELOCITY 3D LAUNCH INTO ELEVATED UPPER HORIZON! ===
    if (t >= 13.0 && !this.launchTriggered) {
      this.launchTriggered = true;
      this.flash = 0.95;
      this.flashHue = 178; // Electric aurora-cyan warp ignition flash
      this.shake = 1.50;

      this.shockwaves.push({
        x: convX,
        y: convY,
        color: '#ffffff',
        r: 12,
        maxR: Math.hypot(w, h) * 0.76,
        life: 1.0,
        speed: 1.32,
        width: 8,
      });
      this.shockwaves.push({
        x: convX,
        y: convY,
        color: '#78f5d4',
        r: 12,
        maxR: Math.hypot(w, h) * 0.60,
        life: 1.0,
        speed: 0.95,
        width: 5,
      });
    }

    // === ACT 4 UPDATE: Dramatic 3D Perspective Ascent from Foreground (0.49w, 0.72h) -> Spiral Galaxy Core (0.60w, 0.295h)! ===
    if (t >= 13.0 && t <= 18.3) {
      const lp = clamp((t - 13.0) / 4.5, 0, 1);
      if (lp < 1) {
        if (lp < 0.35) {
          this.shake = Math.max(this.shake, (1 - lp / 0.35) * 0.78);
        }

        // Exponential 3D depth rocket away from camera: z = 1.0 -> 130.0!
        const z = 1.0 + Math.pow(lp, 2.35) * 129.0;
        // Dramatic perspective trajectory: starts in foreground corridor (convX - vanishX, convY - vanishY),
        // sweeps gracefully past the Saturn rings & nebula pillars straight into the spiral galaxy core (0, 0)!
        const arcEnv = Math.sin(lp * Math.PI);
        const x3d = (convX - vanishX) * Math.pow(1 - lp, 0.65) - Math.sin(lp * Math.PI * 1.15) * w * 0.11 * arcEnv;
        const y3d = (convY - vanishY) * Math.pow(1 - lp, 0.62) - Math.sin(lp * Math.PI) * h * 0.03;

        this.wakePath.push({
          x3d,
          y3d,
          z,
          t,
          lp,
          life: 1.0,
        });
        if (this.wakePath.length > 170) this.wakePath.shift();

        // Spawn expanding 3D sonic rings along the receding upward-perspective beam
        if (Math.random() < (lp < 0.55 ? 0.38 : 0.20)) {
          const hue = (t * 75 + lp * 180) % 360;
          this.wakeRings.push({
            x3d,
            y3d,
            z,
            r3d: 22,
            grow: 160,
            color: Math.random() < 0.35 ? '#ffffff' : `hsl(${Math.round(hue)}, 95%, 72%)`,
            life: 1.0,
            decay: 0.80,
          });
        }

        // Spawn fine silky iridescent 3D stardust embers trailing behind!
        const spawnCount = lp < 0.65 ? 16 : 9;
        for (let k = 0; k < spawnCount; k++) {
          const pick = this.stars[Math.floor(Math.random() * this.stars.length)];
          const ang = Math.random() * Math.PI * 2;
          const spread = 8 + Math.pow(Math.random(), 0.7) * 56;
          this.wakeGlitters.push({
            x3d: x3d + Math.cos(ang) * spread * 0.58,
            y3d: y3d + Math.sin(ang) * spread * 0.52,
            z: Math.max(0.55, z - Math.random() * 0.85),
            vx: Math.cos(ang) * (14 + Math.random() * 64),
            vy: Math.sin(ang) * (14 + Math.random() * 64),
            vz: -(1.2 + Math.random() * 3.4),
            size: 1.2 + Math.pow(Math.random(), 1.8) * 3.4,
            color: k % 3 === 0 ? '#ffffff' : k % 5 === 0 ? '#ffd166' : pick ? pick.color : '#5ef2d6',
            life: 1.0,
            decay: 0.28 + Math.random() * 0.36,
            tw: 5 + Math.random() * 8,
            ph: Math.random() * Math.PI * 2,
            diamond: Math.random() < 0.16,
          });
        }
      } else if (!this.glintTriggered) {
        // Distant pinpoint final star-glint (✦) right inside the elevated spiral galaxy core (vanishX, vanishY)!
        this.glintTriggered = true;
        this.shockwaves.push({
          x: vanishX,
          y: vanishY,
          color: '#ffffff',
          r: 2,
          maxR: Math.min(w, h) * 0.17,
          life: 1.0,
          speed: 1.7,
          width: 2.5,
        });
      }
    }

    // Age wake path, wake rings, wake glitters, shockwaves, burst sparks
    for (let i = this.wakePath.length - 1; i >= 0; i--) {
      this.wakePath[i].life -= dt * (t > 17.5 ? 0.48 : 0.24);
      if (this.wakePath[i].life <= 0) this.wakePath.splice(i, 1);
    }

    for (let i = this.wakeRings.length - 1; i >= 0; i--) {
      const r = this.wakeRings[i];
      r.life -= dt * r.decay;
      r.r3d += r.grow * dt;
      if (r.life <= 0) this.wakeRings.splice(i, 1);
    }

    for (let i = this.wakeGlitters.length - 1; i >= 0; i--) {
      const g = this.wakeGlitters[i];
      g.life -= dt * g.decay;
      g.x3d += g.vx * dt;
      g.y3d += g.vy * dt;
      g.z = Math.max(0.35, g.z + g.vz * dt);
      g.vx *= Math.pow(0.45, dt);
      g.vy *= Math.pow(0.45, dt);
      if (g.life <= 0) this.wakeGlitters.splice(i, 1);
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt * sw.speed;
      if (sw.life <= 0) {
        this.shockwaves.splice(i, 1);
        continue;
      }
      sw.r = lerp(sw.maxR, 10, sw.life * sw.life);
    }

    for (let i = this.burstSparks.length - 1; i >= 0; i--) {
      const b = this.burstSparks[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.burstSparks.splice(i, 1);
        continue;
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vx *= Math.pow(0.18, dt);
      b.vy *= Math.pow(0.18, dt);
    }

    // Update Act 5 floating golden stardust motes
    if (t > 17.5) {
      for (const m of this.thanksMotes) {
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        if (m.y < -0.02) {
          m.y = 1.02;
          m.x = Math.random();
        }
        if (m.x < -0.02) m.x = 1.02;
        if (m.x > 1.02) m.x = -0.02;
      }
    }

    // Notify host UI to show discreet replay/return pill once TEŞEKKÜRLER has gracefully arrived
    if (t >= 20.8 && !this.thanksShown) {
      this.thanksShown = true;
      this._onRevealControls?.();
    }
  }

  /**
   * Renders the active finale layer over (and cross-fading out) the Earth canvas!
   */
  render(ctx, w, h) {
    if (!this.active) return;
    const t = this.t;
    const vanishX = w * 0.60;
    const vanishY = h * 0.295;
    const convX = w * 0.49;
    const convY = h * 0.72;

    ctx.save();

    // Dynamic cinematic camera shake offset
    if (this.shake > 0.005) {
      const amp = this.shake * 14;
      const sx = (Math.random() * 2 - 1) * amp;
      const sy = (Math.random() * 2 - 1) * amp;
      ctx.translate(sx, sy);
    }

    // 1. Cross-fade into the breathtaking 16:9 planetary deep-space panorama + living color shifts!
    const spaceAlpha = smoothstep(0.95, 2.55, t);
    if (spaceAlpha > 0.005) {
      this._drawSpaceBackdrop(ctx, w, h, spaceAlpha, vanishX, vanishY);
    }

    // 2. 3D Perspective Warp Starfield radiating from elevated spiral galaxy core (vanishX, vanishY)!
    if (spaceAlpha > 0.05) {
      this._drawWarpStarfield(ctx, w, h, spaceAlpha, vanishX, vanishY);
    }

    // 3. ACT 1: Summoning Energy Tethers connecting Champions -> Entire Class + Dissolving Pills
    if (t < 2.8) {
      this._drawSummoningTethers(ctx, w, h);
    }

    // 4. ACT 1 & 2: Organic Star Swarm + Swirling Turbulent Plasma Core (0.0s -> 6.45s)
    if (t < 6.50) {
      const curConvY = lerp(h * 0.54, convY, smoothstep(2.3, 6.3, t));
      this._drawConvergenceCore(ctx, convX, curConvY, w, h);
      this._drawSpiralingStars(ctx);
    }

    // 5. ACT 3: Blazing Unified Celestial Core charging up through the build-up (6.45s -> 13.0s)
    if (t >= 6.40 && t < 13.20) {
      this._drawFusionCore(ctx, convX, convY, w, h);
    }

    // 6. ACT 4: MAIN DROP! 3D Perspective Launch from Foreground (0.49w, 0.72h) -> Elevated Spiral Galaxy Core (0.60w, 0.295h)!
    if (t >= 12.95) {
      this._draw3DLaunchAndWake(ctx, w, h, vanishX, vanishY);
    }

    // 7. Supernova Shockwaves & Radial Sparks
    this._drawShockwavesAndSparks(ctx);

    // 8. ACT 5: MAJESTIC 3D "TEŞEKKÜRLER" REVEAL (after the beam vanishes into the galaxy!)
    if (t >= 17.95) {
      this._drawMajesticThanks(ctx, w, h);
    }

    // 9. Chromatic Color-Shifting Supernova Impact Flash
    if (this.flash > 0.005) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const fg = ctx.createRadialGradient(convX, convY, 10, convX, convY, Math.hypot(w, h) * 0.82);
      fg.addColorStop(0.0, `rgba(255, 255, 255, ${Math.min(1, this.flash * 1.1)})`);
      fg.addColorStop(0.38, `hsla(${this.flashHue}, 95%, 78%, ${this.flash * 0.68})`);
      fg.addColorStop(0.72, `hsla(${(this.flashHue + 70) % 360}, 90%, 66%, ${this.flash * 0.30})`);
      fg.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = fg;
      ctx.fillRect(-30, -30, w + 60, h + 60);
      ctx.restore();
    }

    // 10. Subtle IMAX Cinema Letterbox Framing (slides smoothly in at start)
    const barP = easeOutCubic(clamp(t / 1.4, 0, 1));
    const barH = Math.round(h * 0.042 * barP);
    if (barH > 0) {
      ctx.fillStyle = '#02050f';
      ctx.fillRect(-30, -30, w + 60, barH + 30);
      ctx.fillRect(-30, h - barH, w + 60, barH + 30);
    }

    ctx.restore();
  }

  _drawSpaceBackdrop(ctx, w, h, alpha, vanishX, vanishY) {
    ctx.save();
    ctx.globalAlpha = alpha;

    // Deep cosmic base
    ctx.fillStyle = '#030614';
    ctx.fillRect(-30, -30, w + 60, h + 60);

    if (this.spaceReady && this.spaceBg) {
      const imgW = this.spaceBg.naturalWidth;
      const imgH = this.spaceBg.naturalHeight;

      // Dynamic slow camera push forward toward the elevated spiral galaxy horizon!
      const zoomPush =
        1.03 +
        smoothstep(2.0, 8.5, this.t) * 0.06 +
        smoothstep(8.5, 13.8, this.t) * 0.09 +
        Math.sin(this.t * 0.22) * 0.008;

      const scale = Math.max(w / imgW, h / imgH) * zoomPush;
      const dw = imgW * scale;
      const dh = imgH * scale;
      const dx = (w - dw) / 2;
      const dy = (h - dh) / 2;
      ctx.drawImage(this.spaceBg, dx, dy, dw, dh);
    }

    // === LIVING COSMIC LIGHT EFFECTS & COLOR SHIFTS ===
    ctx.globalCompositeOperation = 'screen';

    // 1. Slow-evolving iridescent cosmic spectrum wash (cycles sapphire -> aurora teal -> rose-magenta -> molten gold -> violet!)
    const baseHue = (188 + this.t * 28) % 360;
    const compHue = (baseHue + 105) % 360;
    const pulse = 0.72 + 0.28 * Math.sin(this.t * 1.15);
    const boost = this.t >= 6.4 && this.t <= 17.6 ? 1.55 : 1.0;

    // Elevated spiral galaxy bloom locked right to (vanishX, vanishY)
    const cg = ctx.createRadialGradient(vanishX, vanishY, 6, vanishX, vanishY, Math.min(w, h) * 0.56);
    cg.addColorStop(0.0, `hsla(${baseHue}, 95%, 84%, ${0.26 * pulse * boost})`);
    cg.addColorStop(0.38, `hsla(${compHue}, 88%, 68%, ${0.14 * pulse * boost})`);
    cg.addColorStop(0.76, `hsla(${(baseHue + 180) % 360}, 82%, 58%, ${0.06 * pulse})`);
    cg.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = cg;
    ctx.fillRect(0, 0, w, h);

    // 2. Dynamic planetary rim-light glow dancing off the ringed gas giant (left) & exoplanet nebula (lower right)
    const leftGlow = ctx.createRadialGradient(w * 0.16, h * 0.52, 10, w * 0.16, h * 0.52, Math.min(w, h) * 0.55);
    leftGlow.addColorStop(0.0, `hsla(${(baseHue + 38) % 360}, 92%, 70%, ${0.18 * pulse * boost})`);
    leftGlow.addColorStop(0.55, `hsla(${(baseHue + 92) % 360}, 85%, 56%, ${0.07 * pulse})`);
    leftGlow.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = leftGlow;
    ctx.fillRect(0, 0, w, h);

    const rightGlow = ctx.createRadialGradient(w * 0.84, h * 0.72, 10, w * 0.84, h * 0.72, Math.min(w, h) * 0.56);
    rightGlow.addColorStop(0.0, `hsla(${(compHue + 52) % 360}, 92%, 70%, ${0.18 * pulse * boost})`);
    rightGlow.addColorStop(0.55, `hsla(${(compHue + 118) % 360}, 85%, 58%, ${0.07 * pulse})`);
    rightGlow.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = rightGlow;
    ctx.fillRect(0, 0, w, h);

    // 3. Soft diagonal volumetric cosmic light-curtain sweeping gently across the open horizon
    const curtainX = vanishX + Math.sin(this.t * 0.30) * w * 0.22;
    const curtainGrad = ctx.createLinearGradient(curtainX - w * 0.24, 0, curtainX + w * 0.24, h * 0.72);
    curtainGrad.addColorStop(0.0, 'rgba(0, 0, 0, 0)');
    curtainGrad.addColorStop(0.45, `hsla(${(baseHue + 140) % 360}, 90%, 72%, ${0.09 * pulse})`);
    curtainGrad.addColorStop(0.55, `hsla(${baseHue}, 95%, 78%, ${0.12 * pulse})`);
    curtainGrad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = curtainGrad;
    ctx.fillRect(0, 0, w, h);

    ctx.restore();
  }

  _drawWarpStarfield(ctx, w, h, alpha, vanishX, vanishY) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const cx = vanishX;
    const cy = vanishY;
    const fov = Math.min(w, h) * 0.96;
    const streakFactor =
      this.t >= 13.0 && this.t < 17.85
        ? lerp(1.0, 0.25, smoothstep(13.0, 17.85, this.t))
        : this.t >= 3.2 && this.t < 13.0
          ? smoothstep(3.2, 13.0, this.t) * 0.72
          : this.beat * 0.22;

    ctx.lineCap = 'round';
    for (const ws of this.warpStars) {
      const sx = cx + (ws.x / ws.z) * fov;
      const sy = cy + (ws.y / ws.z) * fov;
      if (sx < -40 || sx > w + 40 || sy < -40 || sy > h + 40) continue;

      const depthFade = smoothstep(14.0, 4.0, ws.z);
      const tw = 0.55 + 0.45 * Math.sin(this.t * ws.tw + ws.ph);
      const a = depthFade * tw * alpha * 0.85;
      if (a <= 0.02) continue;

      if (streakFactor > 0.04) {
        const zTail = ws.z + 0.28 + streakFactor * 1.15;
        const tx = cx + (ws.x / zTail) * fov;
        const ty = cy + (ws.y / zTail) * fov;
        // Silky tapered gradient hyperspace streak (invisible tail -> luminous pinpoint head)
        const sg = ctx.createLinearGradient(tx, ty, sx, sy);
        sg.addColorStop(0.0, 'rgba(255, 255, 255, 0)');
        sg.addColorStop(0.65, ws.color);
        sg.addColorStop(1.0, '#ffffff');
        ctx.strokeStyle = sg;
        ctx.globalAlpha = a * 0.72;
        ctx.lineWidth = clamp((ws.r * 1.25) / Math.max(0.95, ws.z * 0.42), 0.6, 2.6);
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(sx, sy);
        ctx.stroke();
      } else {
        ctx.fillStyle = ws.color;
        ctx.globalAlpha = a;
        const rad = Math.max(0.6, (ws.r * 2.2) / Math.max(1.2, ws.z * 0.45));
        ctx.beginPath();
        ctx.arc(sx, sy, rad, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  _drawSummoningTethers(ctx, w, h) {
    const t = this.t;
    const tetherAlpha = smoothstep(0.08, 0.55, t) * (1 - smoothstep(1.9, 2.75, t));

    ctx.save();
    if (tetherAlpha > 0.01 && this.champions.length > 0) {
      ctx.globalCompositeOperation = 'screen';
      const anchor = this.champions[0];

      for (const s of this.stars) {
        if (s === anchor || !s.isReal) continue;
        // Crackling curved plasma tether from summit champion to every classmate!
        const mx = (anchor.x + s.x) * 0.5 + Math.sin(t * 7 + s.orbitAngle) * 26;
        const my = (anchor.y + s.y) * 0.5 - 24 + Math.cos(t * 6 + s.orbitAngle) * 18;

        const g = ctx.createLinearGradient(anchor.x, anchor.y, s.x, s.y);
        g.addColorStop(0, anchor.color);
        g.addColorStop(0.5, '#ffffff');
        g.addColorStop(1, s.color);

        ctx.strokeStyle = g;
        ctx.globalAlpha = tetherAlpha * 0.72;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(anchor.x, anchor.y);
        ctx.quadraticCurveTo(mx, my, s.x, s.y);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.globalAlpha = tetherAlpha * 0.5;
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
    }

    // Dissolving name pills floating gently up into golden embers
    for (const dp of this.dissolvingPills) {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = clamp(dp.life, 0, 1);
      ctx.font = '700 12.5px "Plus Jakarta Sans", sans-serif';
      const tw = ctx.measureText(dp.label).width + 20;
      ctx.fillStyle = 'rgba(6, 14, 34, 0.78)';
      ctx.strokeStyle = dp.color + 'cc';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(dp.x - tw / 2, dp.y - 12, tw, 24, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(dp.label, dp.x, dp.y);
    }

    ctx.restore();
  }

  _drawConvergenceCore(ctx, cx, cy, w, h) {
    if (this.t < 2.2) return;
    const p = smoothstep(2.2, 6.8, this.t);
    const pulse = 0.86 + 0.14 * Math.sin(this.t * 14);
    const baseR = Math.min(w, h) * (0.04 + 0.15 * p) * pulse;
    const shiftHue = (176 + this.t * 46) % 360;

    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    // Color-shifting gravitational nebula vortex bloom at the convergence heart
    const bg = ctx.createRadialGradient(cx, cy, 2, cx, cy, baseR * 3.0);
    bg.addColorStop(0.0, `rgba(255, 255, 255, ${0.88 * p})`);
    bg.addColorStop(0.24, `hsla(${shiftHue}, 95%, 72%, ${0.56 * p})`);
    bg.addColorStop(0.56, `hsla(${(shiftHue + 95) % 360}, 88%, 62%, ${0.28 * p})`);
    bg.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(cx, cy, baseR * 3.0, 0, Math.PI * 2);
    ctx.fill();

    // Organic asymmetric swirling plasma filaments (NO stiff mechanical concentric circles!)
    ctx.lineCap = 'round';
    for (const rib of this.nebulaRibbons) {
      const r0 = Math.min(w, h) * 0.25 * rib.radiusScale * (1 - p * 0.72);
      const aStart = rib.angle0 + this.t * rib.speed * (1 + p * 2.2);
      const hue = (shiftHue + rib.hueOffset) % 360;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rib.tilt + Math.sin(this.t * 0.7 + rib.wobblePh) * 0.18);
      ctx.strokeStyle = `hsla(${hue}, 95%, 74%, ${p * 0.42})`;
      ctx.lineWidth = 1.6 + p * 2.4;
      ctx.beginPath();
      for (let k = 0; k <= 16; k++) {
        const f = k / 16;
        const a = aStart + f * rib.arcLen;
        const r = Math.max(6, r0 * (1 - f * 0.45) + Math.sin(f * 5 + this.t * 4 + rib.wobblePh) * 10 * (1 - p * 0.5));
        const px = Math.cos(a) * r * 1.18;
        const py = Math.sin(a) * r * 0.62;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  _drawSpiralingStars(ctx) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    const glowBoost = 1 + smoothstep(0, 6.8, this.t) * 0.8;

    for (const s of this.stars) {
      // Liquid-silk smooth quadratic Bezier comet ribbon trail (zero polygon corners at any FPS!)
      if (s.trail.length > 2) {
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (let i = 1; i < s.trail.length - 1; i++) {
          const pPrev = s.trail[i - 1];
          const pCur = s.trail[i];
          const pNext = s.trail[i + 1];
          const mx0 = (pPrev.x + pCur.x) * 0.5;
          const my0 = (pPrev.y + pCur.y) * 0.5;
          const mx1 = (pCur.x + pNext.x) * 0.5;
          const my1 = (pCur.y + pNext.y) * 0.5;
          const a = clamp(pCur.life, 0, 1);

          ctx.strokeStyle = s.color;
          ctx.globalAlpha = a * (s.isReal ? 0.84 : 0.44);
          ctx.lineWidth = Math.max(1.2, a * (s.isReal ? 9.2 : 4.6));
          ctx.beginPath();
          ctx.moveTo(mx0, my0);
          ctx.quadraticCurveTo(pCur.x, pCur.y, mx1, my1);
          ctx.stroke();

          ctx.strokeStyle = '#ffffff';
          ctx.globalAlpha = a * 0.55;
          ctx.lineWidth = Math.max(0.6, a * (s.isReal ? 3.4 : 1.5));
          ctx.beginPath();
          ctx.moveTo(mx0, my0);
          ctx.quadraticCurveTo(pCur.x, pCur.y, mx1, my1);
          ctx.stroke();
        }
      }

      // Radiant star flare
      ctx.globalAlpha = 1;
      const r = s.size * glowBoost;
      this._drawCelestialStar(ctx, s.x, s.y, r, s.color, this.t * 2 + s.orbitAngle, s.isReal);
    }

    ctx.restore();
  }

  _drawFusionCore(ctx, cx, cy, w, h) {
    const p = clamp((this.t - 6.45) / 6.55, 0, 1);
    const fadeOut = 1 - smoothstep(12.96, 13.20, this.t);
    const swell = easeOutExpo(clamp(p * 1.4, 0, 1)) * (0.85 + p * 0.38);
    const pulse = 0.92 + 0.08 * Math.sin(this.t * (18 + p * 22)) + this.beat * 0.22;
    const coreR = Math.min(w, h) * (0.095 + 0.045 * swell) * pulse;

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = fadeOut;

    // 1. Massive prismatic stellar aura
    const aura = ctx.createRadialGradient(cx, cy, 4, cx, cy, coreR * 4.5);
    aura.addColorStop(0.0, 'rgba(255, 255, 255, 1)');
    aura.addColorStop(0.18, 'rgba(255, 240, 185, 0.92)');
    aura.addColorStop(0.42, 'rgba(94, 242, 214, 0.48)');
    aura.addColorStop(0.72, 'rgba(192, 132, 252, 0.22)');
    aura.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(cx, cy, coreR * 4.5, 0, Math.PI * 2);
    ctx.fill();

    // 2. Braided orbital energy ribbons preserving EVERY student's chosen color!
    const ribbonCount = Math.min(14, this.stars.length);
    for (let i = 0; i < ribbonCount; i++) {
      const s = this.stars[i];
      const ang0 = this.t * 6.5 + (Math.PI * 2 * i) / ribbonCount;
      const rx = coreR * (1.55 - p * 0.45);
      const ry = coreR * (0.85 - p * 0.25);

      ctx.strokeStyle = s.color;
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      for (let k = 0; k <= 18; k++) {
        const f = k / 18;
        const a = ang0 + f * Math.PI * 1.15;
        const rr = 1 - f * 0.55;
        const px = cx + Math.cos(a) * rx * rr;
        const py = cy + Math.sin(a) * ry * rr;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    // 3. Edge-to-edge IMAX horizontal anamorphic lens flare!
    const flareW = w * (0.55 + 0.35 * swell);
    const fg = ctx.createLinearGradient(cx - flareW, cy, cx + flareW, cy);
    fg.addColorStop(0.0, 'rgba(94, 242, 214, 0)');
    fg.addColorStop(0.28, 'rgba(94, 242, 214, 0.45)');
    fg.addColorStop(0.45, 'rgba(255, 245, 210, 0.92)');
    fg.addColorStop(0.50, 'rgba(255, 255, 255, 1.0)');
    fg.addColorStop(0.55, 'rgba(255, 245, 210, 0.92)');
    fg.addColorStop(0.72, 'rgba(192, 132, 252, 0.45)');
    fg.addColorStop(1.0, 'rgba(192, 132, 252, 0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.ellipse(cx, cy, flareW, coreR * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();

    // 4. Blazing central celestial diamond star
    this._drawCelestialStar(ctx, cx, cy, coreR * 1.25, '#ffd166', this.t * 1.6, true);

    ctx.restore();
  }

  /**
   * ACT 4: True 3D perspective launch rising from foreground (0.49w, 0.72h) -> elevated spiral galaxy core (0.60w, 0.295h)!
   * Never leaves screen edges — unmistakable dramatic depth perspective!
   */
  _draw3DLaunchAndWake(ctx, w, h, vanishX, vanishY) {
    const cx = vanishX;
    const cy = vanishY;
    const project = (x3d, y3d, z) => {
      const inv = 1 / Math.max(0.25, z);
      return {
        x: cx + x3d * inv,
        y: cy + y3d * inv,
        scale: inv,
      };
    };

    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    // 1. Expanding 3D perspective sonic light-rings left behind in space
    for (const r of this.wakeRings) {
      const p = project(r.x3d, r.y3d, r.z);
      const rad = r.r3d * p.scale;
      if (rad < 1.5 || rad > w * 1.1) continue;
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = clamp(r.life * 0.55, 0, 0.55);
      ctx.lineWidth = Math.max(1.0, 5.5 * p.scale * r.life);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, rad * 1.12, rad * 0.86, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 2. Colossal multi-colored 3D braided stardust contrail ribbons trailing behind the receding beam!
    if (this.wakePath.length > 2) {
      const ribbonCount = Math.min(8, Math.max(4, this.stars.length));
      ctx.lineCap = 'round';

      // Central luminous golden-white plasma wake spine
      for (let i = 1; i < this.wakePath.length; i++) {
        const a = this.wakePath[i - 1];
        const b = this.wakePath[i];
        const pa = project(a.x3d, a.y3d, a.z);
        const pb = project(b.x3d, b.y3d, b.z);
        const life = clamp(b.life, 0, 1);

        // Wide atmospheric nebula glow wake
        ctx.strokeStyle = 'rgba(120, 245, 212, 0.65)';
        ctx.globalAlpha = life * 0.36;
        ctx.lineWidth = Math.max(1.4, 95 * pb.scale * life);
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.stroke();

        // Incandescent white-gold core beam trail
        ctx.strokeStyle = '#fff9e6';
        ctx.globalAlpha = life * 0.82;
        ctx.lineWidth = Math.max(0.8, 34 * pb.scale * life);
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.stroke();
      }

      // Individual silky subdivided student-color helix strands spiraling around the departing beam!
      const subSteps = 4;
      for (let rIdx = 0; rIdx < ribbonCount; rIdx++) {
        const star = this.stars[rIdx % this.stars.length];
        const phase0 = (Math.PI * 2 * rIdx) / ribbonCount;
        ctx.strokeStyle = star ? star.color : '#ffd166';
        for (let i = 1; i < this.wakePath.length; i++) {
          const a = this.wakePath[i - 1];
          const b = this.wakePath[i];
          const life = clamp(b.life, 0, 1);
          ctx.globalAlpha = life * 0.72;
          ctx.beginPath();
          for (let s = 0; s <= subSteps; s++) {
            const f = s / subSteps;
            const ix = lerp(a.x3d, b.x3d, f);
            const iy = lerp(a.y3d, b.y3d, f);
            const iz = lerp(a.z, b.z, f);
            const it = lerp(a.t, b.t, f);
            const il = lerp(a.life, b.life, f);
            const spin = it * 10.5 + phase0 + iz * 0.30;
            const rad = 42 * (0.45 + 0.55 * il);
            const pt = project(ix + Math.cos(spin) * rad, iy + Math.sin(spin) * rad, iz);
            if (s === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          }
          const pbScale = 1 / Math.max(0.25, b.z);
          ctx.lineWidth = Math.max(0.9, 13 * pbScale * life);
          ctx.stroke();
        }
      }
    }

    // 3. Silky volumetric shimmering 3D stardust embers & micro-glints floating in the wake!
    for (const g of this.wakeGlitters) {
      const p = project(g.x3d, g.y3d, g.z);
      if (p.x < -30 || p.x > w + 30 || p.y < -30 || p.y > h + 30) continue;
      const tw = 0.42 + 0.58 * Math.sin(this.t * g.tw + g.ph);
      const a = clamp(g.life, 0, 1) * tw;
      const coreR = clamp(g.size * p.scale, 0.6, 3.6);
      const haloR = coreR * 4.4;

      // Soft volumetric radial stardust bloom (zero hard flat circles!)
      ctx.globalAlpha = a * 0.88;
      const rg = ctx.createRadialGradient(p.x, p.y, 0.2, p.x, p.y, haloR);
      rg.addColorStop(0.0, '#ffffff');
      rg.addColorStop(0.26, g.color);
      rg.addColorStop(0.62, g.color + '44');
      rg.addColorStop(1.0, g.color + '00');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(p.x, p.y, haloR, 0, Math.PI * 2);
      ctx.fill();

      // Occasional delicate rotated 4-point diamond glint on select hero embers
      if (g.diamond && a > 0.42 && coreR > 1.2) {
        const fl = coreR * 4.2;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(g.ph * 0.5);
        ctx.globalAlpha = a * 0.72;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(0, -fl);
        ctx.lineTo(coreR * 0.35, -coreR * 0.35);
        ctx.lineTo(fl, 0);
        ctx.lineTo(coreR * 0.35, coreR * 0.35);
        ctx.lineTo(0, fl);
        ctx.lineTo(-coreR * 0.35, coreR * 0.35);
        ctx.lineTo(-fl, 0);
        ctx.lineTo(-coreR * 0.35, -coreR * 0.35);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    // 4. The blazing receding unified head beam itself (13.0s -> 17.50s)
    const lp = (this.t - 13.0) / 4.5;
    if (lp >= 0 && lp < 1 && this.wakePath.length > 0) {
      const head = this.wakePath[this.wakePath.length - 1];
      const hp = project(head.x3d, head.y3d, head.z);
      const headR = clamp(120 * hp.scale, 3.5, 130);
      ctx.globalAlpha = 1;

      // Intense white-gold-cyan rocket star head
      const hg = ctx.createRadialGradient(hp.x, hp.y, 1, hp.x, hp.y, headR * 3.2);
      hg.addColorStop(0.0, 'rgba(255, 255, 255, 1)');
      hg.addColorStop(0.24, 'rgba(255, 240, 180, 0.95)');
      hg.addColorStop(0.55, 'rgba(94, 242, 214, 0.45)');
      hg.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(hp.x, hp.y, headR * 3.2, 0, Math.PI * 2);
      ctx.fill();

      this._drawCelestialStar(ctx, hp.x, hp.y, headR * 0.95, '#78f5d4', this.t * 4, true);
    }

    // 5. Iconic Far-Distant Final Star-Glint (✦) right at the galactic vanishing core (17.48s -> 18.30s)
    if (this.t >= 17.48 && this.t <= 18.35) {
      const gp = clamp((this.t - 17.48) / 0.82, 0, 1);
      const env = Math.sin(gp * Math.PI);
      const glintR = Math.min(w, h) * 0.085 * Math.pow(env, 0.65);

      ctx.globalAlpha = env;
      const gg = ctx.createRadialGradient(cx, cy, 1, cx, cy, glintR * 2.4);
      gg.addColorStop(0, 'rgba(255, 255, 255, 1)');
      gg.addColorStop(0.35, 'rgba(180, 245, 255, 0.72)');
      gg.addColorStop(1, 'rgba(120, 200, 255, 0)');
      ctx.fillStyle = gg;
      ctx.beginPath();
      ctx.arc(cx, cy, glintR * 2.4, 0, Math.PI * 2);
      ctx.fill();

      this._drawCelestialStar(ctx, cx, cy, glintR, '#ffffff', gp * 0.6, true);
    }

    ctx.restore();
  }

  _drawShockwavesAndSparks(ctx) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    for (const sw of this.shockwaves) {
      const a = clamp(sw.life, 0, 1);
      ctx.strokeStyle = sw.color;
      ctx.globalAlpha = a * 0.78;
      ctx.lineWidth = Math.max(1, sw.width * a);
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx.stroke();
    }

    for (const b of this.burstSparks) {
      const a = clamp(b.life / b.maxLife, 0, 1);
      ctx.globalAlpha = a;
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r * (0.45 + 0.55 * a), 0, Math.PI * 2);
      ctx.fill();

      if (b.spark && a > 0.3) {
        const s = b.r * 2.8 * a;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 0.85;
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

  /**
   * ACT 5: Colossal, Majestic 3D "TEŞEKKÜRLER" Reveal floating cleanly in deep space
   * with rotating volumetric golden backlight, metallic sheen sweep, and class constellation credits!
   */
  _drawMajesticThanks(ctx, w, h) {
    const rev = clamp((this.t - 18.00) / 2.6, 0, 1);
    if (rev <= 0) return;

    const ease = easeOutCubic(rev);
    const beatPulse = this.beat || 0;
    const cx = w * 0.5;
    const cy = h * 0.48;
    const floatY = Math.sin((this.t - 18.0) * 0.85) * 6;

    ctx.save();

    // 1. Floating golden & aurora stardust motes across deep space (twinkle subtly with beat!)
    ctx.globalCompositeOperation = 'screen';
    for (const m of this.thanksMotes) {
      const tw = 0.35 + 0.65 * Math.sin(this.t * m.tw + m.ph);
      ctx.globalAlpha = ease * clamp(tw * 0.72 + beatPulse * 0.28, 0, 1);
      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.arc(m.x * w, m.y * h, m.r * (1 + beatPulse * 0.35), 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Majestic rotating volumetric color-shifting light halo behind the colossal 3D letters (BEAT REACTIVE!)
    const haloR = Math.min(w, h) * (0.56 + beatPulse * 0.10);
    const breath = 0.92 + 0.08 * Math.sin(this.t * 1.1);
    const thanksHue = (42 + Math.sin((this.t - 18.0) * 0.42) * 145 + 360) % 360;
    ctx.globalAlpha = ease * clamp(0.82 + beatPulse * 0.18, 0, 1);
    const hg = ctx.createRadialGradient(cx, cy + floatY, 12, cx, cy + floatY, haloR * breath);
    hg.addColorStop(0.0, `rgba(255, 236, 178, ${0.42 + beatPulse * 0.16})`);
    hg.addColorStop(0.32, `hsla(${thanksHue}, 90%, 72%, ${0.22 + beatPulse * 0.10})`);
    hg.addColorStop(0.68, `hsla(${(thanksHue + 95) % 360}, 85%, 64%, 0.10)`);
    hg.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.ellipse(cx, cy + floatY, haloR * 1.48, haloR * 0.74, 0, 0, Math.PI * 2);
    ctx.fill();

    // Slow-breathing celestial god-ray petals radiating softly behind the emblem
    const rayCount = 12;
    for (let i = 0; i < rayCount; i++) {
      const ang = (Math.PI * 2 * i) / rayCount + this.t * 0.045;
      const rLen = haloR * (0.95 + 0.25 * Math.sin(this.t * 0.7 + i * 1.7) + beatPulse * 0.18);
      const spread = 0.08;
      const gx = cx + Math.cos(ang) * rLen;
      const gy = cy + floatY + Math.sin(ang) * rLen * 0.65;
      const rg = ctx.createLinearGradient(cx, cy + floatY, gx, gy);
      rg.addColorStop(0, `rgba(255, 238, 186, ${(0.14 + beatPulse * 0.08) * ease})`);
      rg.addColorStop(1, 'rgba(255, 220, 140, 0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.moveTo(cx, cy + floatY);
      ctx.lineTo(cx + Math.cos(ang - spread) * rLen, cy + floatY + Math.sin(ang - spread) * rLen * 0.65);
      ctx.lineTo(cx + Math.cos(ang + spread) * rLen, cy + floatY + Math.sin(ang + spread) * rLen * 0.65);
      ctx.closePath();
      ctx.fill();
    }

    // 3. THE COLOSSAL MAJESTIC 3D "TEŞEKKÜRLER" EMBLEM (ZERO BACKGROUND BOX + subtle beat lift!)
    ctx.globalCompositeOperation = 'source-over';
    const scaleAnim = lerp(0.84, 1.0, ease) * (1 + Math.sin((this.t - 18.0) * 0.55) * 0.012 + beatPulse * 0.032);

    if (this.thanksReady && this.thanksCanvas) {
      const targetW = Math.min(w * 0.74, 1080) * scaleAnim;
      const aspect = this.thanksCanvas.height / this.thanksCanvas.width;
      const targetH = targetW * aspect;
      const drawX = cx - targetW / 2;
      const drawY = cy - targetH / 2 + floatY;

      // Soft warm golden drop-glow under 3D lettering
      ctx.save();
      ctx.globalAlpha = ease;
      ctx.shadowColor = 'rgba(255, 206, 110, 0.45)';
      ctx.shadowBlur = 36;
      ctx.drawImage(this.thanksCanvas, drawX, drawY, targetW, targetH);
      ctx.restore();

      // Periodic diagonal metallic sheen sweeping strictly inside the 3D letters!
      // Draw ONLY the specular gradient band first, then mask with destination-in so the
      // base 3D lettering NEVER flashes or brightens globally.
      const sweepCycle = (this.t - 19.0) % 4.6;
      if (sweepCycle >= 0 && sweepCycle < 1.55 && this.thanksShimmerCanvas) {
        const sp = sweepCycle / 1.55;
        const sc = this.thanksShimmerCanvas;
        const sg = sc.getContext('2d');
        sg.globalCompositeOperation = 'source-over';
        sg.clearRect(0, 0, sc.width, sc.height);

        const bw = sc.width * 0.14;
        const sx = lerp(-bw * 1.6, sc.width + bw * 1.6, sp);
        const tilt = sc.height * 0.45;
        const shGrad = sg.createLinearGradient(sx - bw, -tilt * 0.3, sx + bw, tilt);
        shGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0)');
        shGrad.addColorStop(0.32, 'rgba(255, 245, 200, 0.24)');
        shGrad.addColorStop(0.50, 'rgba(255, 255, 255, 0.82)');
        shGrad.addColorStop(0.68, 'rgba(255, 245, 200, 0.24)');
        shGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0)');
        sg.fillStyle = shGrad;
        sg.fillRect(0, 0, sc.width, sc.height);

        sg.globalCompositeOperation = 'destination-in';
        sg.drawImage(this.thanksCanvas, 0, 0);
        sg.globalCompositeOperation = 'source-over';

        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = ease * 0.85;
        ctx.drawImage(sc, drawX, drawY, targetW, targetH);
        ctx.restore();
      }
    } else {
      // High-craft fallback typography if PNG hasn't finished loading
      ctx.save();
      ctx.globalAlpha = ease;
      ctx.font = `800 ${Math.round(Math.min(w * 0.095, 118) * scaleAnim)}px "Space Grotesk", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const grad = ctx.createLinearGradient(0, cy - 60, 0, cy + 60);
      grad.addColorStop(0, '#fff7dc');
      grad.addColorStop(0.5, '#ffd166');
      grad.addColorStop(1, '#c89b3c');
      ctx.shadowColor = 'rgba(255, 209, 102, 0.55)';
      ctx.shadowBlur = 32;
      ctx.fillStyle = grad;
      ctx.fillText('TEŞEKKÜRLER', cx, cy + floatY);
      ctx.restore();
    }

    // 4. Class Constellation Signature Strip (gracefully fades in 1.8s after title)
    const credAlpha = smoothstep(19.8, 21.6, this.t);
    if (credAlpha > 0.01) {
      const subY = cy + Math.min(h * 0.21, 165);
      ctx.save();
      ctx.globalAlpha = credAlpha;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      // Delicate glowing divider line
      const lineW = Math.min(w * 0.36, 420);
      const lg = ctx.createLinearGradient(cx - lineW / 2, subY - 26, cx + lineW / 2, subY - 26);
      lg.addColorStop(0, 'rgba(255, 215, 128, 0)');
      lg.addColorStop(0.5, 'rgba(255, 224, 152, 0.65)');
      lg.addColorStop(1, 'rgba(255, 215, 128, 0)');
      ctx.strokeStyle = lg;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx - lineW / 2, subY - 26);
      ctx.lineTo(cx + lineW / 2, subY - 26);
      ctx.stroke();

      // Subtitle
      ctx.font = '700 13px "JetBrains Mono", monospace';
      ctx.fillStyle = 'rgba(186, 238, 255, 0.86)';
      ctx.fillText(`BULUT KAFESİ  •  ODA ${this.room}  •  GÖKYÜZÜ YOLCULUĞU TAMAMLANDI`, cx, subY - 2);

      // Every participating student as a colored star credit!
      if (this.realParticipants.length > 0) {
        const shown = this.realParticipants.slice(0, 14);
        ctx.font = '600 13.5px "Plus Jakarta Sans", sans-serif';
        const parts = shown.map((p) => ({
          text: `${p.done ? '👑 ' : '✦ '}${p.name}`,
          color: p.color || '#ffd166',
        }));
        const gap = 18;
        const widths = parts.map((p) => ctx.measureText(p.text).width);
        const totalW = widths.reduce((a, b) => a + b, 0) + gap * (parts.length - 1);
        const maxRowW = w * 0.82;

        if (totalW <= maxRowW) {
          let curX = cx - totalW / 2;
          parts.forEach((p, idx) => {
            ctx.textAlign = 'left';
            ctx.fillStyle = p.color;
            ctx.shadowColor = p.color;
            ctx.shadowBlur = 10;
            ctx.fillText(p.text, curX, subY + 28);
            curX += widths[idx] + gap;
          });
        } else {
          // Wrap cleanly into 2 centered rows if class is large
          const half = Math.ceil(parts.length / 2);
          [parts.slice(0, half), parts.slice(half)].forEach((row, rIdx) => {
            const rw = row.map((p) => ctx.measureText(p.text).width);
            const rTotal = rw.reduce((a, b) => a + b, 0) + gap * Math.max(0, row.length - 1);
            let curX = cx - rTotal / 2;
            row.forEach((p, idx) => {
              ctx.textAlign = 'left';
              ctx.fillStyle = p.color;
              ctx.shadowColor = p.color;
              ctx.shadowBlur = 10;
              ctx.fillText(p.text, curX, subY + 26 + rIdx * 24);
              curX += rw[idx] + gap;
            });
          });
        }
      }

      ctx.restore();
    }

    ctx.restore();
  }

  _drawCelestialStar(ctx, x, y, r, color, rot = 0, withAnamorphic = false) {
    // Wide outer bloom
    const halo = ctx.createRadialGradient(x, y, 1, x, y, r * 3.4);
    halo.addColorStop(0.0, '#ffffff');
    halo.addColorStop(0.24, color);
    halo.addColorStop(0.56, color + '55');
    halo.addColorStop(1.0, color + '00');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(x, y, r * 3.4, 0, Math.PI * 2);
    ctx.fill();

    if (withAnamorphic) {
      const fw = r * 3.8;
      const fg = ctx.createLinearGradient(x - fw, y, x + fw, y);
      fg.addColorStop(0, color + '00');
      fg.addColorStop(0.5, 'rgba(255,255,255,0.88)');
      fg.addColorStop(1, color + '00');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.ellipse(x, y, fw, Math.max(1.2, r * 0.18), 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);

    // 4-point primary spikes
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const ang = (Math.PI / 4) * i;
      const rad = i % 2 === 0 ? r * 1.55 : r * 0.30;
      const px = Math.cos(ang) * rad;
      const py = Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();

    // Pure incandescent white diamond core
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const ang = (Math.PI / 4) * i;
      const rad = i % 2 === 0 ? r * 0.85 : r * 0.20;
      const px = Math.cos(ang) * rad;
      const py = Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }
}
