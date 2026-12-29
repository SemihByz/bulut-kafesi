/**
 * Bulut Kafesi — Supabase Realtime Presence & Broadcast Modülü
 * - Güvenli publishable key kullanır (veritabanı tablosu gerektirmez, telefon kapanınca otomatik temizlenir).
 * - Pinned @supabase/supabase-js@2.95.3 + explicit `presence: { enabled: true }` ile tam uyumlu.
 */

export const SUPABASE_URL = 'https://kpyijbideuhfcgtdhzib.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_Ls8qS4NyoBlsOTCQ_JM1Ug_dRzTG_Zv';
export const PUBLIC_BASE_URL = 'https://semihbyz.github.io/bulut-kafesi';
export const DEFAULT_ROOM = 'SINIF1';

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
            params: { eventsPerSecond: 10 },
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

/**
 * Oyuncu olarak canlı odaya bağlanır ve irtifa/yıldız değişimlerini Presence + Broadcast ile yayınlar.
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
  }

  async connect({ room, name, color, alt = 0, levelIdx = 0, stars = 0, done = false }, onStatus = null, onKicked = null) {
    await this.disconnect();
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

    try {
      this._emit('connecting');
      this.client = await getSupabaseClient();
      const topic = `bulut-oda-${this.room}`;
      this.channel = this.client.channel(topic, {
        config: {
          broadcast: { self: false },
          presence: { enabled: true, key: this.playerId },
        },
      });

      this.channel.on('broadcast', { event: 'kick_all' }, async (msg) => {
        const targetId = msg?.payload?.targetId;
        if (targetId && targetId !== this.playerId) return;
        await this.disconnect();
        this._emit('kicked');
        if (this.onKicked) this.onKicked();
      });

      this.channel.subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          this.subscribed = true;
          this._emit('connected');
          try {
            await this.channel.track(this.state);
          } catch (err) {
            console.warn('Presence track error:', err);
          }
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          this.subscribed = false;
          this._emit('offline');
        }
      });
    } catch (err) {
      console.warn('Realtime connect error:', err);
      this._emit('offline');
    }
  }

  async update(patch) {
    if (!this.state) return;
    this.state = { ...this.state, ...patch, ts: Date.now() };
    if (this.channel && this.subscribed) {
      try {
        await this.channel.track(this.state);
      } catch (err) {
        console.warn('Presence update error:', err);
      }
    }
  }

  async disconnect() {
    this.subscribed = false;
    if (this.channel && this.client) {
      try {
        await this.channel.untrack();
        await this.client.removeChannel(this.channel);
      } catch (_) {}
    }
    this.channel = null;
  }

  _emit(status) {
    if (this.onStatus) this.onStatus(status);
  }
}

/**
 * Tahta ekranı için salt-okunur canlı oda izleyici (kendisi track() yapmadığı için oyuncu olarak görünmez!).
 */
export class BoardPresenceWatcher {
  constructor() {
    this.client = null;
    this.channel = null;
    this.room = DEFAULT_ROOM;
  }

  async watch({ room = DEFAULT_ROOM, onPlayers, onStatus }) {
    await this.stop();
    this.room = sanitizeRoomCode(room);
    onStatus?.('connecting');

    try {
      this.client = await getSupabaseClient();
      const topic = `bulut-oda-${this.room}`;
      this.channel = this.client.channel(topic, {
        config: {
          broadcast: { self: false },
          presence: { enabled: true, key: `board_${Math.random().toString(36).slice(2, 8)}` },
        },
      });

      const syncNow = () => {
        if (!this.channel) return;
        const raw = this.channel.presenceState();
        const players = [];
        for (const [key, list] of Object.entries(raw || {})) {
          if (!Array.isArray(list) || list.length === 0) continue;
          const p = list[list.length - 1];
          if (!p || !p.name) continue;
          players.push({
            id: p.id || key,
            name: String(p.name).slice(0, 18),
            color: p.color || STAR_COLORS[0].hex,
            alt: Math.max(0, Math.min(1, Number(p.alt) || 0)),
            lvl: Math.max(0, Number(p.lvl) || 0),
            stars: Math.max(0, Number(p.stars) || 0),
            done: Boolean(p.done),
            joinedAt: Number(p.joinedAt) || 0,
            ts: Number(p.ts) || Date.now(),
          });
        }
        onPlayers?.(players);
      };

      this.channel
        .on('presence', { event: 'sync' }, syncNow)
        .on('presence', { event: 'join' }, syncNow)
        .on('presence', { event: 'leave' }, syncNow)
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') {
            onStatus?.('connected');
            syncNow();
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
    if (this.channel && this.client) {
      try {
        await this.client.removeChannel(this.channel);
      } catch (_) {}
    }
    this.channel = null;
  }
}
