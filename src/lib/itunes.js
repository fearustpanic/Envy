/**
 * Public iTunes Search & Lookup API client (zero-auth, CORS-enabled, real 30s audio previews).
 * Maps iTunes responses directly into Envy's normalized album / track / artist models.
 */

const BASE = 'https://itunes.apple.com';

// Curated Indonesian & global albums fetched live in a single batch lookup
const DISCOVER_IDS = [
  1793295095, // Hindia — Doves, '25 on Blank Canvas
  1512860740, // Nadin Amizah — Selamat Ulang Tahun
  1612163750, // Tulus — Manusia
  1451077320, // Kiasmos — Kiasmos
  617154241,  // Daft Punk — Random Access Memories
  1109714933, // Radiohead — In Rainbows
  1560650222, // Bicep — Isles (Deluxe)
  1515546521, // Fred again.. — Actual Life
  1550697816, // Floating Points & Pharoah Sanders — Promises
];

const hiRes = (url, size = 600) => (url ? url.replace(/\d+x\d+bb/i, `${size}x${size}bb`) : null);
const spotifySearchUrl = (q) => `https://open.spotify.com/search/${encodeURIComponent(q)}`;

async function fetchJson(path, params = {}, { signal } = {}) {
  const url = new URL(BASE + path);
  Object.entries(params).forEach(([k, v]) => v != null && url.searchParams.set(k, String(v)));
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`itunes ${res.status}`);
  return res.json();
}

export function normItunesAlbum(a) {
  if (!a || !a.collectionId) return null;
  const cover = hiRes(a.artworkUrl100 || a.artworkUrl60, 600);
  return {
    id: `itunes-album-${a.collectionId}`,
    rawId: String(a.collectionId),
    title: a.collectionName || 'Untitled Album',
    artist: a.artistName || 'Unknown Artist',
    artistId: a.artistId ? `itunes-artist-${a.artistId}` : null,
    rawArtistId: a.artistId ? String(a.artistId) : null,
    artists: [{ id: a.artistId ? `itunes-artist-${a.artistId}` : null, name: a.artistName || 'Unknown Artist' }],
    cover,
    coverLarge: cover,
    year: a.releaseDate ? Number(a.releaseDate.slice(0, 4)) : null,
    genre: a.primaryGenreName || 'Music',
    tag: (a.primaryGenreName || 'ALBUM').toUpperCase(),
    totalTracks: a.trackCount || 0,
    spotifyUrl: spotifySearchUrl(`${a.collectionName} ${a.artistName}`),
    appleMusicUrl: a.collectionViewUrl || null,
    source: 'itunes',
  };
}

export function normItunesTrack(t, albumOverride = null) {
  if (!t || !t.trackId) return null;
  const cover = albumOverride?.cover || hiRes(t.artworkUrl100 || t.artworkUrl60, 600);
  const albumId = albumOverride?.id || (t.collectionId ? `itunes-album-${t.collectionId}` : null);
  const albumTitle = albumOverride?.title || t.collectionName || '';
  return {
    id: `itunes-track-${t.trackId}`,
    rawId: String(t.trackId),
    title: t.trackName || 'Untitled Track',
    artist: t.artistName || 'Unknown Artist',
    artists: [{ id: t.artistId ? `itunes-artist-${t.artistId}` : null, name: t.artistName || 'Unknown Artist' }],
    album: albumId ? { id: albumId, title: albumTitle, cover } : { id: null, title: albumTitle, cover },
    durationMs: t.trackTimeMillis || 30000,
    previewUrl: t.previewUrl || null,
    spotifyUrl: spotifySearchUrl(`${t.trackName} ${t.artistName}`),
    appleMusicUrl: t.trackViewUrl || null,
    explicit: t.trackExplicitness === 'explicit',
    trackNumber: t.trackNumber || 1,
    source: 'itunes',
  };
}

const uniqueById = (list) => {
  const seen = new Set();
  return list.filter((x) => x && !seen.has(x.id) && seen.add(x.id));
};

/**
 * Top Songs in Indonesia this week via Apple/iTunes RSS (proxied via /api/top-id).
 * Returns normalized { tracks, albums, artists, source: 'itunes' }.
 */
export async function getTopIndonesia() {
  let data;
  try {
    const res = await fetch('/api/top-id', { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`top-id ${res.status}`);
    data = await res.json();
  } catch {
    // Direct fallback if proxy isn't reachable
    const res = await fetch('https://itunes.apple.com/id/rss/topsongs/limit=25/json');
    if (!res.ok) throw new Error(`rss ${res.status}`);
    data = await res.json();
  }

  const entries = data?.feed?.entry || [];
  const tracks = [];
  const albumMap = new Map();
  const artistMap = new Map();

  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    const trackId = e?.id?.attributes?.['im:id'] || `id-top-${i + 1}`;
    const title = e?.['im:name']?.label || 'Untitled';
    const artist = e?.['im:artist']?.label || 'Unknown Artist';
    const albumTitle = e?.['im:collection']?.['im:name']?.label || title;
    const genre = e?.category?.attributes?.label || 'Pop';
    const releaseStr = e?.['im:releaseDate']?.label || '';
    const year = releaseStr ? Number(releaseStr.slice(0, 4)) : null;

    const images = Array.isArray(e?.['im:image']) ? e['im:image'] : [];
    const rawImg = images[images.length - 1]?.label || null;
    const cover = hiRes(rawImg, 600);

    const links = Array.isArray(e?.link) ? e.link : e?.link ? [e.link] : [];
    const htmlLink = links.find((l) => l?.attributes?.type === 'text/html')?.attributes?.href || '';
    const audioLink = links.find((l) => l?.attributes?.type?.startsWith('audio/'))?.attributes?.href || null;

    // Extract collectionId from Apple Music URL: .../album/<slug>/<collectionId>?i=<trackId>
    const colMatch = htmlLink.match(/\/(\d+)(?:\?|$)/);
    const colId = colMatch ? colMatch[1] : null;
    const albumId = colId ? `itunes-album-${colId}` : `itunes-top-${trackId}`;

    const artistHref = e?.['im:artist']?.attributes?.href || '';
    const artMatch = artistHref.match(/\/id(\d+)/);
    const rawArtistId = artMatch ? artMatch[1] : null;
    const artistId = rawArtistId ? `itunes-artist-${rawArtistId}` : `itunes-artist-${artist.toLowerCase().replace(/\W+/g, '-')}`;

    const track = {
      id: `itunes-track-${trackId}`,
      rawId: String(trackId),
      rank: i + 1,
      title,
      artist,
      artists: [{ id: artistId, name: artist }],
      album: { id: albumId, title: albumTitle, cover },
      durationMs: 210000,
      previewUrl: audioLink,
      spotifyUrl: spotifySearchUrl(`${title} ${artist}`),
      explicit: false,
      trackNumber: i + 1,
      source: 'itunes',
    };
    tracks.push(track);

    if (!albumMap.has(albumId) && cover) {
      albumMap.set(albumId, {
        id: albumId,
        rawId: colId,
        rank: i + 1,
        title: albumTitle,
        artist,
        artistId,
        rawArtistId,
        artists: [{ id: artistId, name: artist }],
        cover,
        coverLarge: cover,
        year,
        genre,
        totalTracks: 1,
        spotifyUrl: spotifySearchUrl(`${albumTitle} ${artist}`),
        tracks: [track],
        source: 'itunes',
      });
    } else if (albumMap.has(albumId)) {
      const existing = albumMap.get(albumId);
      existing.tracks.push(track);
      existing.totalTracks = existing.tracks.length;
    }

    if (!artistMap.has(artistId) && cover) {
      artistMap.set(artistId, {
        id: artistId,
        rawId: rawArtistId,
        name: artist,
        image: cover,
        genres: [genre],
        followers: null,
        spotifyUrl: spotifySearchUrl(artist),
        source: 'itunes',
      });
    }
  }

  return {
    tracks,
    albums: Array.from(albumMap.values()),
    artists: Array.from(artistMap.values()),
    source: 'itunes',
  };
}

/** Discover: Top Songs in Indonesia this week (falling back to curated batch lookup). */
export async function getItunesDiscover(country = 'ID') {
  try {
    const top = await getTopIndonesia();
    if (top.albums.length >= 7) {
      return { albums: top.albums, tracks: top.tracks, artists: top.artists, playlists: [], source: 'itunes' };
    }
  } catch {
    /* fall through to curated batch */
  }
  const data = await fetchJson('/lookup', { id: DISCOVER_IDS.join(','), country });
  const map = new Map();
  for (const item of data.results || []) {
    if (item.wrapperType === 'collection' && item.collectionId) {
      const alb = normItunesAlbum(item);
      if (alb && alb.cover) map.set(item.collectionId, alb);
    }
  }
  const albums = DISCOVER_IDS.map((id) => map.get(id)).filter(Boolean);
  return { albums, tracks: [], artists: [], playlists: [], source: 'itunes' };
}

/** Live search for tracks, albums, and derived artists (single iTunes request). */
export async function searchItunes(query, country = 'ID', { signal } = {}) {
  const term = query.trim();
  if (!term) return { tracks: [], artists: [], albums: [], source: 'itunes' };

  const data = await fetchJson('/search', { term, country, entity: 'song,album', limit: 25 }, { signal });
  const results = data.results || [];

  const tracks = uniqueById(results.filter((x) => x.wrapperType === 'track').map((t) => normItunesTrack(t)));
  const albums = uniqueById(results.filter((x) => x.wrapperType === 'collection').map(normItunesAlbum));

  // Derive unique artist cards from search results using their best album artwork
  const artistMap = new Map();
  for (const raw of results) {
    if (!raw.artistId || !raw.artistName) continue;
    const id = `itunes-artist-${raw.artistId}`;
    if (!artistMap.has(id)) {
      artistMap.set(id, {
        id,
        rawId: String(raw.artistId),
        name: raw.artistName,
        image: hiRes(raw.artworkUrl100 || raw.artworkUrl60, 600),
        genres: raw.primaryGenreName ? [raw.primaryGenreName] : [],
        followers: null,
        spotifyUrl: spotifySearchUrl(raw.artistName),
        source: 'itunes',
      });
    }
  }

  return {
    tracks,
    albums,
    artists: Array.from(artistMap.values()).slice(0, 8),
    source: 'itunes',
  };
}

/** Full album detail + numbered tracklist with playable previewUrls. */
export async function getItunesAlbum(id, country = 'ID') {
  const rawId = String(id).replace(/^itunes-album-/, '');
  if (!/^\d+$/.test(rawId)) return null;
  const data = await fetchJson('/lookup', { id: rawId, entity: 'song', country });
  const results = data.results || [];
  const col = results.find((x) => x.wrapperType === 'collection');
  if (!col) return null;

  const album = normItunesAlbum(col);
  album.tracks = results
    .filter((x) => x.wrapperType === 'track')
    .map((t) => normItunesTrack(t, album))
    .filter(Boolean);
  album.totalTracks = album.tracks.length;
  return album;
}

/** Related albums / artist discography. */
export async function getItunesRelatedAlbums(album, country = 'ID') {
  if (!album) return [];
  let list = [];
  const rawArtistId = album.rawArtistId || album.artistId?.replace(/^itunes-artist-/, '');
  if (rawArtistId && /^\d+$/.test(rawArtistId)) {
    try {
      const data = await fetchJson('/lookup', { id: rawArtistId, entity: 'album', country, limit: 12 });
      list = (data.results || []).filter((x) => x.wrapperType === 'collection').map(normItunesAlbum);
    } catch {
      /* fall through */
    }
  }
  if (list.length < 4 && album.artist) {
    try {
      const data = await fetchJson('/search', { term: album.artist, entity: 'album', country, limit: 10 });
      list = list.concat((data.results || []).filter((x) => x.wrapperType === 'collection').map(normItunesAlbum));
    } catch {
      /* ignore */
    }
  }
  return uniqueById(list).filter((a) => a.id !== album.id && a.cover).slice(0, 12);
}

/** Playable tracks for an artist card. */
export async function getItunesArtistTracks(artist, country = 'ID') {
  if (!artist) return [];
  const rawId = artist.rawId || artist.id?.replace(/^itunes-artist-/, '');
  if (rawId && /^\d+$/.test(rawId)) {
    try {
      const data = await fetchJson('/lookup', { id: rawId, entity: 'song', country, limit: 12 });
      const tracks = (data.results || []).filter((x) => x.wrapperType === 'track').map((t) => normItunesTrack(t));
      if (tracks.length) return tracks;
    } catch {
      /* fall through */
    }
  }
  const data = await fetchJson('/search', { term: artist.name, entity: 'song', country, limit: 10 });
  return (data.results || []).filter((x) => x.wrapperType === 'track').map((t) => normItunesTrack(t));
}
