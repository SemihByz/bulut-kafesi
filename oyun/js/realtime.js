/**
 * Bulut Kafesi — Supabase Realtime Presence & Broadcast Modülü (Stabilite Öncelikli v7)
 *
 * Mimari:
 * - Supabase Free Tier, kısa sürede kişi başı ~5 Presence `track()` çağrısını aşınca
 *   "Client presence rate limit exceeded" hatasıyla kanalı `phx_close` ile kapatır.
 * - Bu nedenle:
 *   1. Presence `track()` yalnızca ilk girişte hemen ve sonraki güncellemelerde en az
 *      12 sn aralıkla (trailing coalesce) gönderilir.
 *   2. Seviye / yıldız / bitiş değişiklikleri çok daha yüksek limitli `player_state`
 *      Broadcast olayı ile (600 ms coalesce) güvenle iletilir.
 *   3. Kanal beklenmedik şekilde kapanırsa üstel geri çekilme + rastgele jitter ile
 *      otomatik yeniden bağlanır.
 */

export const SUPABASE_URL = 'https://kpyijbideuhfcgtdhzib.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_Ls8qS4NyoBlsOTCQ_JM1Ug_dRzTG_Zv';
export const PUBLIC_BASE_URL = 'https://semihbyz.github.io/bulut-kafesi';
export const DEFAULT_ROOM = 'SINIF1';

// Supabase Presence rate-limitine takılmamak için muhafazakar aralıklar
export const TRACK_MIN_INTERVAL_MS = 12000;
export const BROADCAST_MIN_INTERVAL_MS = 600;
export const BOARD_SYNC_THROTTLE_MS = 150;
const RECONNECT_DELAYS_MS = [2000, 4000, 8000, 15000];

export const STAR_COLORS = [
  { id: 'gold', name: 'Altın Güneş', hex: '#ffd166', core: '#fff9db' },
  { id: 'coral', name: 'Mercan Ateş', hex: '#ff6b6b', core: '#ffe3e3' },
  { id: 'mint', name: 'Aurora Nane', hex: '#5ef2d6', core: '#e6fff9' },
  { id: 'sky', name: 'Gök Mavisi', hex: '#38bdf8', core: '#e0f4ff' },
  { id: 'violet', name: 'Lavanta', hex: '#c084fc', core: '#f3e8ff' },
  { id: 'rose', name: 'Pembe Nebula', hex: '#f472b6', core: '#fce7f3' },
  { id: 'lime', name: 'Zümrüt Rüzgar', hex: '#4ade80', core: '#dcfce7' },
  { id: 'pearl', name: 'Saf İnci', hex: '#f8fafc', core: '#ffffff' },
];

export function sanitizeRoomCode(raw) {
  const clean = String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 14);
  return clean || DEFAULT_ROOM;
}

export function getRoomFromUrl() {
  try {
    const p = new URLSearchParams(window.location.search);
    const oda = p.get('oda') || p.get('room');
    return oda ? sanitizeRoomCode(oda) : DEFAULT_ROOM;
  } catch (_) {
    return DEFAULT_ROOM;
  }
}

export function getJoinUrl(room = DEFAULT_ROOM) {
  const code = sanitizeRoomCode(room);
  const host = typeof window !== 'undefined' ? window.location.hostname : '';
  const isLocal = !host || host === '127.0.0.1' || host === 'localhost' || host.startsWith('192.168.') || host.startsWith('10.');
  const base = isLocal ? PUBLIC_BASE_URL : `${window.location.origin}${window.location.pathname.replace(/\/(oyun\/.*|index\.html)?$/, '')}`;
  return `${base.replace(/\/$/, '')}/oyun/?oda=${encodeURIComponent(code)}`;
}

let cachedClientPromise = null;

async function getSupabaseClient() {
  if (!cachedClientPromise) {
    cachedClientPromise = import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.95.3/+esm')
      .then(({ createClient }) =>
        createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
          realtime: {
            params: { eventsPerSecond: 5 },
          },
        })
      );
  }
  return cachedClientPromise;
}

function getOrCreatePlayerId() {
  const k = 'bulut_kafesi_player_uid_v1';
  try {
    let id = sessionStorage.getItem(k);
    if (!id) {
      id = `p_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`;
      sessionStorage.setItem(k, id);
    }
    return id;
  } catch (_) {
    return `p_${Math.random().toString(36).slice(2, 10)}`;
  }
}

function normalizePlayerPayload(raw, fallbackKey = '') {
  if (!raw || !raw.name) return null;
  return {
    id: raw.id || fallbackKey,
    name: String(raw.name).slice(0, 18),
    color: raw.color || STAR_COLORS[0].hex,
    alt: Math.max(0, Math.min(1, Number(raw.alt) || 0)),
    lvl: Math.max(0, Number(raw.lvl) || 0),
    stars: Math.max(0, Number(raw.stars) || 0),
    done: Boolean(raw.done),
    joinedAt: Number(raw.joinedAt) || 0,
    ts: Number(raw.ts) || Date.now(),
  };
}

/**
 * Oyuncu olarak canlı odaya bağlanır:
 * - Üyeliği Presence (`track`) ile seyrek ve güvenli şekilde bildirir.
 * - İlerleme değişikliklerini Broadcast (`player_state`) ile düşük riskli yayınlar.
 * - Kopmalarda otomatik yeniden bağlanır.
 */
export class PlayerPresenceSession {
  constructor() {
    this.channel = null;
    this.client = null;
    this.subscribed = false;
    this.room = DEFAULT_ROOM;
    this.playerId = getOrCreatePlayerId();
    this.state = null;
    this.onStatus = null;
    this.onKicked = null;

    this._manualDisconnect = false;
    this._kicked = false;
    this._reconnectAttempt = 0;
    this._reconnectTimer = null;

    this._lastTrackAt = 0;
    this._trackTimer = null;
    this._trackDirty = false;

    this._lastBroadcastAt = 0;
    this._broadcastTimer = null;
    this._broadcastDirty = false;
  }

  async connect({ room, name, color, alt = 0, levelIdx = 0, stars = 0, done = false }, onStatus = null, onKicked = null) {
    await this.disconnect();
    this._manualDisconnect = false;
    this._kicked = false;
    this._reconnectAttempt = 0;
    this.room = sanitizeRoomCode(room);
    this.onStatus = onStatus;
    this.onKicked = onKicked;
    const now = Date.now();
    this.state = {
      id: this.playerId,
      name: (name || 'Kurye').trim().slice(0, 18) || 'Kurye',
      color: color || STAR_COLORS[0].hex,
      alt: Number(alt) || 0,
      lvl: Number(levelIdx) || 0,
      stars: Number(stars) || 0,
      done: Boolean(done),
      joinedAt: now,
      ts: now,
    };

    await this._openChannel();
  }

  async _openChannel() {
    if (this._manualDisconnect || this._kicked) return;
    await this._teardownChannelOnly();

    try {
      this._emit('connecting');
      this.client = await getSupabaseClient();
      const topic = `bulut-oda-${this.room}`;
      const ch = this.client.channel(topic, {
        config: {
          broadcast: { self: false },
          presence: { enabled: true, key: this.playerId },
        },
      });
      this.channel = ch;

      ch.on('broadcast', { event: 'kick_all' }, async (msg) => {
        const targetId = msg?.payload?.targetId;
        if (targetId && targetId !== this.playerId) return;
        this._kicked = true;
        await this.disconnect();
        this._emit('kicked');
        if (this.onKicked) this.onKicked();
      });

      ch.subscribe(async (status) => {
        // Eski bir kanaldan gelen geç callback'leri yoksay
        if (this.channel !== ch) return;

        if (status === 'SUBSCRIBED') {
          this.subscribed = true;
          this._reconnectAttempt = 0;
          this._emit('connected');
          await this._flushTrack(true);
          this._scheduleBroadcast(true);
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          this.subscribed = false;
          this._clearSyncTimers();
          if (!this._manualDisconnect && !this._kicked) {
            this._emit('offline');
            this._scheduleReconnect();
          }
        }
      });
    } catch (err) {
      console.warn('Realtime connect error:', err);
      this._emit('offline');
      if (!this._manualDisconnect && !this._kicked) {
        this._scheduleReconnect();
      }
    }
  }

  _scheduleReconnect() {
    if (this._reconnectTimer || this._manualDisconnect || this._kicked) return;
    const base = RECONNECT_DELAYS_MS[Math.min(this._reconnectAttempt, RECONNECT_DELAYS_MS.length - 1)];
    const jitter = Math.floor(Math.random() * 800);
    this._reconnectAttempt += 1;
    this._reconnectTimer = setTimeout(() => {
      this._reconnectTimer = null;
      this._openChannel();
    }, base + jitter);
  }

  async update(patch) {
    if (!this.state) return;
    this.state = { ...this.state, ...patch, ts: Date.now() };
    if (!this.channel || !this.subscribed) return;

    const isFinal = Boolean(patch && patch.done === true);
    this._scheduleBroadcast(isFinal);
    this._scheduleTrack();
  }

  _scheduleBroadcast(immediate = false) {
    if (!this.channel || !this.subscribed || !this.state) return;
    const now = Date.now();
    const elapsed = now - this._lastBroadcastAt;

    if (immediate || elapsed >= BROADCAST_MIN_INTERVAL_MS) {
      if (this._broadcastTimer) {
        clearTimeout(this._broadcastTimer);
        this._broadcastTimer = null;
      }
      this._broadcastDirty = false;
      this._sendBroadcastNow();
      return;
    }

    this._broadcastDirty = true;
    if (!this._broadcastTimer) {
      const wait = Math.max(50, BROADCAST_MIN_INTERVAL_MS - elapsed);
      this._broadcastTimer = setTimeout(() => {
        this._broadcastTimer = null;
        if (this._broadcastDirty) {
          this._broadcastDirty = false;
          this._sendBroadcastNow();
        }
      }, wait);
    }
  }

  async _sendBroadcastNow() {
    if (!this.channel || !this.subscribed || !this.state) return;
    this._lastBroadcastAt = Date.now();
    try {
      await this.channel.send({
        type: 'broadcast',
        event: 'player_state',
        payload: { ...this.state },
      });
    } catch (err) {
      console.warn('Broadcast state error:', err);
    }
  }

  _scheduleTrack() {
    if (!this.channel || !this.subscribed || !this.state) return;
    const now = Date.now();
    const elapsed = now - this._lastTrackAt;

    if (elapsed >= TRACK_MIN_INTERVAL_MS) {
      if (this._trackTimer) {
        clearTimeout(this._trackTimer);
        this._trackTimer = null;
      }
      this._trackDirty = false;
      this._flushTrack(false);
      return;
    }

    this._trackDirty = true;
    if (!this._trackTimer) {
      const wait = Math.max(250, TRACK_MIN_INTERVAL_MS - elapsed);
      this._trackTimer = setTimeout(() => {
        this._trackTimer = null;
        if (this._trackDirty) {
          this._trackDirty = false;
          this._flushTrack(false);
        }
      }, wait);
    }
  }

  async _flushTrack(isInitial = false) {
    if (!this.channel || !this.subscribed || !this.state) return;
    const now = Date.now();
    if (!isInitial && now - this._lastTrackAt < TRACK_MIN_INTERVAL_MS) {
      this._scheduleTrack();
      return;
    }
    this._lastTrackAt = now;
    try {
      await this.channel.track(this.state);
    } catch (err) {
      console.warn('Presence track error:', err);
    }
  }

  _clearSyncTimers() {
    if (this._trackTimer) {
      clearTimeout(this._trackTimer);
      this._trackTimer = null;
    }
    if (this._broadcastTimer) {
      clearTimeout(this._broadcastTimer);
      this._broadcastTimer = null;
    }
    this._trackDirty = false;
    this._broadcastDirty = false;
  }

  async _teardownChannelOnly() {
    this.subscribed = false;
    this._clearSyncTimers();
    const ch = this.channel;
    this.channel = null;
    if (ch && this.client) {
      try {
        await ch.untrack();
        await this.client.removeChannel(ch);
      } catch (_) {}
    }
  }

  async disconnect() {
    this._manualDisconnect = true;
    if (this._reconnectTimer) {
      clearTimeout(this._reconnectTimer);
      this._reconnectTimer = null;
    }
    await this._teardownChannelOnly();
  }

  _emit(status) {
    if (this.onStatus) this.onStatus(status);
  }
}

/**
 * Tahta ekranı için salt-okunur canlı oda izleyici (kendisi track() yapmadığı için oyuncu olarak görünmez!).
 * - Presence ile online üyeliği kesin tutar.
 * - `player_state` Broadcast verisini üzerine birleştirerek hızlı ve rate-limit dostu görünüm sunar.
 */
export class BoardPresenceWatcher {
  constructor() {
    this.client = null;
    this.channel = null;
    this.room = DEFAULT_ROOM;
    this.broadcastOverlay = new Map();
    this._syncTimer = null;
    this._stopped = false;
  }

  async watch({ room = DEFAULT_ROOM, onPlayers, onStatus }) {
    await this.stop();
    this._stopped = false;
    this.room = sanitizeRoomCode(room);
    this.broadcastOverlay.clear();
    onStatus?.('connecting');

    try {
      this.client = await getSupabaseClient();
      const topic = `bulut-oda-${this.room}`;
      const ch = this.client.channel(topic, {
        config: {
          broadcast: { self: false },
          presence: { enabled: true, key: `board_${Math.random().toString(36).slice(2, 8)}` },
        },
      });
      this.channel = ch;

      const emitMergedPlayers = () => {
        if (!this.channel || this.channel !== ch || this._stopped) return;
        const raw = this.channel.presenceState();
        const players = [];
        const aliveIds = new Set();

        for (const [key, list] of Object.entries(raw || {})) {
          if (!Array.isArray(list) || list.length === 0) continue;
          const base = normalizePlayerPayload(list[list.length - 1], key);
          if (!base) continue;

          aliveIds.add(base.id);
          const overlay = this.broadcastOverlay.get(base.id);
          if (overlay && overlay.ts >= base.ts) {
            players.push({
              ...base,
              name: overlay.name || base.name,
              color: overlay.color || base.color,
              alt: overlay.alt,
              lvl: overlay.lvl,
              stars: overlay.stars,
              done: overlay.done,
              ts: overlay.ts,
            });
          } else {
            players.push(base);
          }
        }

        // Çıkış yapmış oyuncuların broadcast önbelleğini temizle
        for (const id of this.broadcastOverlay.keys()) {
          if (!aliveIds.has(id)) {
            this.broadcastOverlay.delete(id);
          }
        }

        onPlayers?.(players);
      };

      const scheduleSync = () => {
        if (this._syncTimer || this._stopped) return;
        this._syncTimer = setTimeout(() => {
          this._syncTimer = null;
          emitMergedPlayers();
        }, BOARD_SYNC_THROTTLE_MS);
      };

      ch.on('presence', { event: 'sync' }, scheduleSync)
        .on('presence', { event: 'join' }, scheduleSync)
        .on('presence', { event: 'leave' }, scheduleSync)
        .on('broadcast', { event: 'player_state' }, (msg) => {
          const p = normalizePlayerPayload(msg?.payload);
          if (!p || !p.id) return;
          const prev = this.broadcastOverlay.get(p.id);
          if (!prev || p.ts >= prev.ts) {
            this.broadcastOverlay.set(p.id, p);
            scheduleSync();
          }
        })
        .subscribe((status) => {
          if (this.channel !== ch || this._stopped) return;
          if (status === 'SUBSCRIBED') {
            onStatus?.('connected');
            emitMergedPlayers();
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            onStatus?.('error');
          }
        });
    } catch (err) {
      console.warn('Board watcher error:', err);
      onStatus?.('error');
    }
  }

  async kickAll(targetId = null) {
    if (!this.channel) return false;
    try {
      await this.channel.send({
        type: 'broadcast',
        event: 'kick_all',
        payload: { ts: Date.now(), targetId },
      });
      return true;
    } catch (err) {
      console.warn('Kick broadcast error:', err);
      return false;
    }
  }

  async stop() {
    this._stopped = true;
    if (this._syncTimer) {
      clearTimeout(this._syncTimer);
      this._syncTimer = null;
    }
    this.broadcastOverlay.clear();
    const ch = this.channel;
    this.channel = null;
    if (ch && this.client) {
      try {
        await this.client.removeChannel(ch);
      } catch (_) {}
    }
  }
}
