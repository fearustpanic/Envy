/**
 * Tiny reactive store. Everything persistent lives in localStorage (no database):
 *   envy:liked    — liked track objects (newest first)
 *   envy:recent   — recently played tracks (max 30)
 *   envy:theme    — 'dark' | 'light'
 *   envy:prefs    — volume, shuffle, repeat
 */

const KEYS = {
  liked: 'envy:liked',
  recent: 'envy:recent',
  theme: 'envy:theme',
  prefs: 'envy:prefs',
};

const RECENT_LIMIT = 30;

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw == null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or disabled: keep working in memory */
  }
}

const listeners = new Map(); // event -> Set<fn>

export function on(event, fn) {
  if (!listeners.has(event)) listeners.set(event, new Set());
  listeners.get(event).add(fn);
  return () => listeners.get(event)?.delete(fn);
}

export function emit(event, payload) {
  listeners.get(event)?.forEach((fn) => fn(payload));
}

/** Strip a track down to what we need to re-play it later. */
export function slimTrack(t) {
  return {
    id: t.id,
    title: t.title,
    artist: t.artist,
    artists: t.artists,
    album: t.album ? { id: t.album.id, title: t.album.title, cover: t.album.cover } : null,
    durationMs: t.durationMs,
    previewUrl: t.previewUrl || null,
    spotifyUrl: t.spotifyUrl || null,
    explicit: !!t.explicit,
    source: t.source,
  };
}

// ── Liked tracks ──
let liked = read(KEYS.liked, []);
let likedIds = new Set(liked.map((t) => t.id));

export const getLiked = () => liked;
export const isLiked = (id) => likedIds.has(id);

export function toggleLike(track) {
  if (!track) return false;
  if (likedIds.has(track.id)) {
    liked = liked.filter((t) => t.id !== track.id);
  } else {
    liked = [slimTrack(track), ...liked];
  }
  likedIds = new Set(liked.map((t) => t.id));
  write(KEYS.liked, liked);
  emit('liked', { id: track.id, liked: likedIds.has(track.id) });
  return likedIds.has(track.id);
}

// ── Recently played ──
let recent = read(KEYS.recent, []);
export const getRecent = () => recent;

export function pushRecent(track) {
  if (!track) return;
  recent = [slimTrack(track), ...recent.filter((t) => t.id !== track.id)].slice(0, RECENT_LIMIT);
  write(KEYS.recent, recent);
  emit('recent', recent);
}

export function clearRecent() {
  recent = [];
  write(KEYS.recent, recent);
  emit('recent', recent);
}

// ── Theme ──
export function getTheme() {
  try {
    const raw = localStorage.getItem(KEYS.theme);
    return raw === 'light' || raw === '"light"' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export function setTheme(theme) {
  try {
    localStorage.setItem(KEYS.theme, theme);
  } catch {
    /* ignore */
  }
  document.documentElement.classList.toggle('dark', theme === 'dark');
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#08090C' : '#F5F1EE');
  emit('theme', theme);
}

// ── Player prefs ──
const prefs = { volume: 0.76, shuffle: false, repeat: 'off', ...read(KEYS.prefs, {}) };
export const getPrefs = () => prefs;
export function setPref(key, value) {
  prefs[key] = value;
  write(KEYS.prefs, prefs);
}
