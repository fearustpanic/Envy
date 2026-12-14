/**
 * Synced lyrics via the public LRCLIB API (https://lrclib.net), cached in localStorage.
 * Returns { synced: [{ time, text }] | null, plain: string | null }.
 */

const CACHE_KEY = 'envy:lyrics';
const MAX_ENTRIES = 80;
const API = 'https://lrclib.net/api';
const inflight = new Map();

function readCache() {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}');
  } catch {
    return {};
  }
}

function writeCache(map) {
  try {
    const entries = Object.entries(map).sort((a, b) => (a[1].ts || 0) - (b[1].ts || 0));
    localStorage.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries(entries.slice(-MAX_ENTRIES))));
  } catch {
    /* quota: lyrics still work, just uncached */
  }
}

/** Parse `[mm:ss.xx] line` LRC text into sorted { time, text } entries. */
export function parseLrc(lrc) {
  if (!lrc) return null;
  const out = [];
  const stamp = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
  for (const raw of lrc.split(/\r?\n/)) {
    const times = [];
    let m;
    stamp.lastIndex = 0;
    while ((m = stamp.exec(raw))) {
      const frac = m[3] ? Number(m[3]) / 10 ** m[3].length : 0;
      times.push(Number(m[1]) * 60 + Number(m[2]) + frac);
    }
    if (!times.length) continue;
    const text = raw.replace(stamp, '').trim();
    times.forEach((time) => out.push({ time, text }));
  }
  out.sort((a, b) => a.time - b.time);
  return out.length ? out : null;
}

const clean = (s) =>
  (s || '')
    .replace(/\s*[([](feat\.?|ft\.?|with)[^)\]]*[)\]]/gi, '')
    .replace(/\s*-\s*(remaster(ed)?|live|radio edit).*$/i, '')
    .trim();

const primaryArtist = (a) => (a || '').split(/,|&| x | feat\.?/i)[0].trim();

async function fetchLrclib(track) {
  const artist = primaryArtist(track.artist);
  const title = clean(track.title);
  const durationSec = track.durationMs ? Math.round(track.durationMs / 1000) : null;

  // 1. Exact match
  try {
    const url = new URL(`${API}/get`);
    url.searchParams.set('artist_name', artist);
    url.searchParams.set('track_name', title);
    if (track.album?.title) url.searchParams.set('album_name', clean(track.album.title));
    if (durationSec) url.searchParams.set('duration', String(durationSec));
    let res = await fetch(url);
    if (!res.ok && (track.album?.title || durationSec)) {
      // Retry without album/duration, which often mismatch between catalogs
      const loose = new URL(`${API}/get`);
      loose.searchParams.set('artist_name', artist);
      loose.searchParams.set('track_name', title);
      res = await fetch(loose);
    }
    if (res.ok) {
      const d = await res.json();
      if (d && (d.syncedLyrics || d.plainLyrics || d.instrumental)) return d;
    }
  } catch {
    /* fall through to search */
  }

  // 2. Fuzzy search; prefer synced results with the closest duration
  const res = await fetch(`${API}/search?q=${encodeURIComponent(`${artist} ${title}`)}`);
  if (!res.ok) return null;
  const list = (await res.json()) || [];
  if (!list.length) return null;
  const score = (r) =>
    (r.syncedLyrics ? 0 : 1000) + (durationSec && r.duration ? Math.abs(r.duration - durationSec) : 50);
  return list.sort((a, b) => score(a) - score(b))[0];
}

/** Get lyrics for a track (cache first). Never throws. */
export async function getLyrics(track) {
  if (!track) return { synced: null, plain: null };
  const key = `${primaryArtist(track.artist)}|${clean(track.title)}`.toLowerCase();

  const cache = readCache();
  if (cache[key]) return cache[key].data;
  if (inflight.has(key)) return inflight.get(key);

  const p = (async () => {
    let data = { synced: null, plain: null, instrumental: false };
    try {
      const d = await fetchLrclib(track);
      if (d) {
        data = {
          synced: parseLrc(d.syncedLyrics),
          plain: d.plainLyrics || null,
          instrumental: !!d.instrumental,
        };
      }
      const c = readCache();
      c[key] = { data, ts: Date.now() };
      writeCache(c);
    } catch {
      /* network error: don't cache so it can retry later */
    }
    inflight.delete(key);
    return data;
  })();
  inflight.set(key, p);
  return p;
}

/** Index of the active line for playback time `t` (or -1 before the first line). */
export function activeIndex(lines, t) {
  if (!lines?.length) return -1;
  let lo = 0;
  let hi = lines.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].time <= t + 0.15) {
      ans = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return ans;
}
