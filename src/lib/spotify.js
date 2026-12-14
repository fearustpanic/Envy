/**
 * Envy Music Catalog Service — powered by the public iTunes Search & Lookup API
 * (free, no login, high-res 600x600 artwork, full album tracklists) with automatic
 * offline fallback to the local demo catalog.
 */
import { DEMO_ALBUMS, DEMO_ARTISTS, searchDemo } from '../data/demo.js';
import {
  getItunesAlbum,
  getItunesArtistTracks,
  getItunesDiscover,
  getItunesRelatedAlbums,
  getTopIndonesia,
  searchItunes,
} from './itunes.js';
import { emit } from './store.js';

const state = {
  mode: 'itunes', // 'itunes' | 'demo'
  market: 'ID',
};

export const getMode = () => state.mode;

function setMode(mode) {
  if (state.mode !== mode) {
    state.mode = mode;
    emit('mode', mode);
  }
}

export async function initSpotify() {
  setMode('itunes');
  return null;
}

let cachedTopID = null;

/** Top Songs in Indonesia this week (cached in memory for instant Discover & Search empty state). */
export async function getTopCharts() {
  if (cachedTopID) return cachedTopID;
  try {
    const top = await getTopIndonesia();
    if (top.tracks.length) {
      cachedTopID = top;
      setMode('itunes');
      return top;
    }
  } catch (err) {
    console.warn('[envy] Indonesia Top Charts unavailable — using fallback.', err.message);
  }
  return {
    tracks: DEMO_ALBUMS.flatMap((a) => a.tracks).slice(0, 12),
    albums: DEMO_ALBUMS,
    artists: DEMO_ARTISTS,
    source: 'demo',
  };
}

/** Discover: Top Songs in Indonesia this week with 600x600 artwork. */
export async function getDiscover() {
  try {
    const itunes = await getItunesDiscover(state.market);
    if (itunes.albums.length) {
      if (itunes.tracks?.length) cachedTopID = itunes;
      setMode('itunes');
      return itunes;
    }
  } catch (err) {
    console.warn('[envy] Live Discover unavailable — using offline demo catalog.', err.message);
  }
  setMode('demo');
  return { albums: DEMO_ALBUMS, tracks: [], artists: [], playlists: [], source: 'demo' };
}

/** Live search across tracks, albums, and artists. */
export async function search(query, { signal } = {}) {
  const q = query.trim();
  if (!q) return { tracks: [], artists: [], albums: [], source: state.mode };

  try {
    const res = await searchItunes(q, state.market, { signal });
    setMode('itunes');
    return res;
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    console.warn('[envy] Live search unavailable — falling back to demo search.', err.message);
    return { ...searchDemo(q), source: 'demo' };
  }
}

/** Full album detail + numbered tracklist. */
export async function getAlbum(id) {
  if (!id) return DEMO_ALBUMS[0];
  if (id.startsWith('demo-')) return DEMO_ALBUMS.find((a) => a.id === id) || DEMO_ALBUMS[0];
  try {
    const alb = await getItunesAlbum(id, state.market);
    if (alb) return alb;
  } catch {
    /* ignore */
  }
  return DEMO_ALBUMS[0];
}

/** Artist discography & related albums. */
export async function getRelatedAlbums(album) {
  if (!album) return [];
  if (album.source === 'demo') return DEMO_ALBUMS.filter((a) => a.id !== album.id);
  try {
    return await getItunesRelatedAlbums(album, state.market);
  } catch {
    return DEMO_ALBUMS.filter((a) => a.id !== album.id);
  }
}

/** Playable tracks for an artist card. */
export async function getArtistTracks(artist) {
  if (!artist) return [];
  if (artist.source === 'demo') {
    return DEMO_ALBUMS.filter((a) => a.artistId === artist.id).flatMap((a) => a.tracks);
  }
  try {
    return await getItunesArtistTracks(artist, state.market);
  } catch {
    return [];
  }
}

export const DEMO = { albums: DEMO_ALBUMS, artists: DEMO_ARTISTS };
