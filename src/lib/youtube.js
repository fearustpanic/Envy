/**
 * YouTube Full-Track Resolver & IFrame Player API controller.
 * - Resolves tracks via `/api/youtube-search?q=...` (server-side API key)
 * - Caches `videoId` matches in `localStorage` (`envy:yt-cache`) to save API quota
 * - Mounts a single reusable YT.Player inside `#yt-player-frame`
 */

const CACHE_KEY = 'envy:yt-cache';
const MAX_CACHE = 250;

let apiDisabled = false; // set true on 503 (no key) or 403 (quota exceeded)
let ytApiPromise = null;
let ytPlayer = null;
let ytReadyPromise = null;
let callbacks = { onState: null, onError: null };

function readCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeCache(map) {
  try {
    const entries = Object.entries(map);
    if (entries.length > MAX_CACHE) {
      entries.sort((a, b) => (a[1].ts || 0) - (b[1].ts || 0));
      map = Object.fromEntries(entries.slice(entries.length - MAX_CACHE));
    }
    localStorage.setItem(CACHE_KEY, JSON.stringify(map));
  } catch {
    /* storage unavailable */
  }
}

function queryForTrack(track) {
  const artist = (track.artist || '').trim();
  const title = (track.title || '').replace(/\s*\((feat\.|ft\.).*?\)/gi, '').trim();
  return `${artist} ${title} official audio`.trim();
}

/**
 * Look up the best YouTube videoId for a track (cache first, then /api/youtube-search).
 * Returns `{ videoId, title, channelTitle }` or `null` if unavailable.
 */
export async function resolveVideo(track) {
  if (!track) return null;
  const q = queryForTrack(track);
  const key = q.toLowerCase();

  // 1. Check localStorage cache first (works even if daily quota was reached!)
  const cache = readCache();
  if (cache[key]?.videoId) {
    return cache[key];
  }

  if (apiDisabled) return null;

  try {
    const res = await fetch(`/api/youtube-search?q=${encodeURIComponent(q)}`, {
      headers: { Accept: 'application/json' },
    });
    if (res.status === 503 || res.status === 403) {
      apiDisabled = true;
      const body = await res.json().catch(() => ({}));
      console.info(
        `[envy] YouTube search unavailable (${body.error || res.status}) — using 30s iTunes audio preview.`,
      );
      return null;
    }
    if (!res.ok) return null;

    const data = await res.json();
    if (!data?.videoId) return null;

    const entry = {
      videoId: data.videoId,
      title: data.title || q,
      channelTitle: data.channelTitle || '',
      ts: Date.now(),
    };
    cache[key] = entry;
    writeCache(cache);
    return entry;
  } catch {
    return null;
  }
}

/** Load the official YouTube IFrame Player API script once. */
function loadIFrameAPI() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise((resolve, reject) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve(window.YT);
    };
    const tag = document.createElement('script');
    tag.src = 'https://www.youtube.com/iframe_api';
    tag.async = true;
    tag.onerror = () => reject(new Error('Failed to load YouTube IFrame API'));
    document.head.appendChild(tag);
  });
  return ytApiPromise;
}

/** Initialize (or return existing) YT.Player mounted into `#yt-player-frame`. */
export async function ensureYTPlayer(hostId = 'yt-player-frame', handlers = {}) {
  callbacks = { ...callbacks, ...handlers };
  if (ytReadyPromise) return ytReadyPromise;

  ytReadyPromise = (async () => {
    const YT = await loadIFrameAPI();
    return new Promise((resolve) => {
      ytPlayer = new YT.Player(hostId, {
        width: '100%',
        height: '100%',
        playerVars: {
          autoplay: 1,
          controls: 1,
          modestbranding: 1,
          rel: 0,
          playsinline: 1,
          fs: 1,
          origin: window.location.origin,
        },
        events: {
          onReady: () => resolve(ytPlayer),
          onStateChange: (e) => callbacks.onState?.(e.data),
          onError: (e) => callbacks.onError?.(e.data),
        },
      });
    });
  })();

  return ytReadyPromise;
}

export async function playVideo(videoId, { autoplay = true, volume = 76, muted = false, handlers } = {}) {
  const p = await ensureYTPlayer('yt-player-frame', handlers);
  if (muted) p.mute();
  else {
    p.unMute();
    p.setVolume(Math.round(volume));
  }
  if (autoplay) p.loadVideoById(videoId);
  else p.cueVideoById(videoId);
  return p;
}

export function ytPlay() {
  ytPlayer?.playVideo?.();
}

export function ytPause() {
  ytPlayer?.pauseVideo?.();
}

export function ytStop() {
  try {
    ytPlayer?.stopVideo?.();
  } catch {
    /* ignore */
  }
}

export function ytSeek(sec) {
  ytPlayer?.seekTo?.(sec, true);
}

export function ytSetVolume(vol0to100, muted) {
  if (!ytPlayer) return;
  if (muted) ytPlayer.mute?.();
  else {
    ytPlayer.unMute?.();
    ytPlayer.setVolume?.(Math.round(vol0to100));
  }
}

export function ytGetTime() {
  if (!ytPlayer?.getCurrentTime) return { current: 0, duration: 0 };
  const current = ytPlayer.getCurrentTime() || 0;
  const duration = ytPlayer.getDuration() || 0;
  return { current, duration };
}

export const YT_STATE = {
  UNSTARTED: -1,
  ENDED: 0,
  PLAYING: 1,
  PAUSED: 2,
  BUFFERING: 3,
  CUED: 5,
};
