/**
 * Bulut Kafesi — Mobil Optimize Ses & Titreşim Motoru
 * - Varsayılan sessizde başlar (sunum/sınıf dostu), tek dokunuşla açılır.
 * - Arka plan müziği: 28 kbps Stereo Opus (bgm.ogg, ~1.05 MB) + AAC faststart fallback (bgm.m4a)
 * - Özel akustik SFX: Web Audio buffer cache ile gecikmesiz çalma + pitch varyasyonu
 */

const SFX_FILES = {
  pickup: './audio/pickup.wav',
  snap: './audio/snap.wav',
  whoosh: './audio/whoosh.wav',
  wrong: './audio/wrong.wav',
  unlock: './audio/unlock.wav',
  shield: './audio/shield.wav',
  cup: './audio/cup.wav',
  victory: './audio/victory.wav',
  ascend: './audio/ascend.wav',
};

class SkyAudio {
  constructor() {
    // Varsayılan olarak açık başlar; tarayıcı autoplay engelini ilk dokunuşta otomatik çözer
    this.enabled = true;
    this.userMuted = false;
    this.ctx = null;
    this.buffers = new Map();
    this.loading = false;
    this.bgm = null;
    this.bgmPlaying = false;
    this.bgmFadeRaf = null;
    this.targetBgmVol = 0.34;
    this._initBgmElement();
    this._tryAutoplayAndArmUnlock();
  }

  _initBgmElement() {
    const audio = document.createElement('audio');
    audio.loop = true;
    audio.preload = 'auto';
    audio.playsInline = true;
    audio.volume = 0;

    // Prefer tiny high-quality Opus (.ogg); seamlessly fall back to AAC (.m4a) on older Safari
    const srcOgg = document.createElement('source');
    srcOgg.src = './audio/bgm.ogg';
    srcOgg.type = 'audio/ogg; codecs=opus';

    const srcM4a = document.createElement('source');
    srcM4a.src = './audio/bgm.m4a';
    srcM4a.type = 'audio/mp4';

    audio.appendChild(srcOgg);
    audio.appendChild(srcM4a);
    this.bgm = audio;
  }

  _tryAutoplayAndArmUnlock() {
    // Immediately attempt autoplay on browsers that permit it
    if (this.enabled && !this.userMuted) {
      this._startBgm(true);
    }

    const unlock = async () => {
      if (!this.enabled || this.userMuted) {
        return;
      }
      await this._ensureContext();
      this._startBgm(false);
      if (this.bgmPlaying) {
        window.removeEventListener('pointerdown', unlock, true);
        window.removeEventListener('click', unlock, true);
        window.removeEventListener('keydown', unlock, true);
      }
    };

    window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
    window.addEventListener('click', unlock, { capture: true, passive: true });
    window.addEventListener('keydown', unlock, { capture: true, passive: true });
  }

  async _ensureContext() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch (_) {}
    }
    if (!this.loading && this.ctx && this.buffers.size === 0) {
      this.loading = true;
      this._preloadAll();
    }
  }

  async _preloadAll() {
    const entries = Object.entries(SFX_FILES);
    await Promise.allSettled(
      entries.map(async ([name, url]) => {
        try {
          const res = await fetch(url);
          if (!res.ok) return;
          const arr = await res.arrayBuffer();
          const buf = await this.ctx.decodeAudioData(arr);
          this.buffers.set(name, buf);
        } catch (_) {}
      })
    );
  }

  async toggle() {
    this.enabled = !this.enabled;
    this.userMuted = !this.enabled;
    if (this.enabled) {
      await this._ensureContext();
      this._startBgm(false);
      this.haptic(12);
    } else {
      this._stopBgm();
    }
    return this.enabled;
  }

  async enable() {
    if (this.enabled && !this.userMuted) {
      await this._ensureContext();
      this._startBgm(false);
      return true;
    }
    return this.toggle();
  }

  _startBgm(silentFail = false) {
    if (!this.bgm || !this.enabled || this.userMuted) return;
    if (this.bgmPlaying && !this.bgm.paused) return;
    if (this.bgm.preload === 'none') {
      this.bgm.preload = 'auto';
    }
    const p = this.bgm.play();
    if (p && typeof p.then === 'function') {
      p.then(() => {
        this.bgmPlaying = true;
        this._fadeBgm(this.targetBgmVol, 1100);
      }).catch(() => {
        this.bgmPlaying = false;
        if (!silentFail) {
          // Will retry on next gesture automatically
        }
      });
    } else {
      this.bgmPlaying = true;
      this._fadeBgm(this.targetBgmVol, 1100);
    }
  }

  _stopBgm() {
    if (!this.bgm) return;
    this.bgmPlaying = false;
    this._fadeBgm(0, 320, () => {
      if (!this.enabled && this.bgm) this.bgm.pause();
    });
  }

  _fadeBgm(target, ms, onDone) {
    if (this.bgmFadeRaf) cancelAnimationFrame(this.bgmFadeRaf);
    const startVol = this.bgm ? this.bgm.volume : 0;
    const t0 = performance.now();
    const tick = (now) => {
      const k = Math.min(1, (now - t0) / ms);
      const eased = 1 - Math.pow(1 - k, 3);
      if (this.bgm) {
        this.bgm.volume = Math.max(0, Math.min(1, startVol + (target - startVol) * eased));
      }
      if (k < 1) {
        this.bgmFadeRaf = requestAnimationFrame(tick);
      } else {
        this.bgmFadeRaf = null;
        if (onDone) onDone();
      }
    };
    this.bgmFadeRaf = requestAnimationFrame(tick);
  }

  /**
   * Play a bespoke acoustic SFX with subtle organic pitch variance
   */
  play(name, { volume = 0.72, rate = 1.0, jitter = 0.04 } = {}) {
    if (!this.enabled || !this.ctx) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    const buf = this.buffers.get(name);
    if (!buf) return;
    try {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const variance = jitter ? 1 + (Math.random() * 2 - 1) * jitter : 1;
      src.playbackRate.value = Math.max(0.5, Math.min(2, rate * variance));
      const gain = this.ctx.createGain();
      gain.gain.value = volume;
      src.connect(gain);
      gain.connect(this.ctx.destination);
      src.start();
    } catch (_) {}
  }

  /** Gently duck BGM slightly during big fanfare moments */
  duck(ms = 1400) {
    if (!this.enabled || !this.bgm) return;
    this._fadeBgm(this.targetBgmVol * 0.45, 220, () => {
      setTimeout(() => {
        if (this.enabled) this._fadeBgm(this.targetBgmVol, 900);
      }, ms);
    });
  }

  haptic(pattern = 10) {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(pattern);
      } catch (_) {}
    }
  }
}

export const skyAudio = new SkyAudio();
