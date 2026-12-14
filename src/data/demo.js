/**
 * Fallback demo catalog. Used automatically when /api/spotify-token is not
 * configured (no .env) or Spotify is unreachable, so the app works on first `npm run dev`.
 *
 * Audio: SoundHelix example tracks (public, royalty-free demo music) served through
 * the same-origin `/demo-audio/*` proxy (vite.config.js + vercel.json) so the Web Audio
 * AnalyserNode can read them. Each album's last track deliberately has no preview
 * to exercise the simulated-visual fallback.
 */
import COVERS from './covers.json';

const searchUrl = (q) => `https://open.spotify.com/search/${encodeURIComponent(q)}`;
const audio = (n) => `/demo-audio/SoundHelix-Song-${n}.mp3`;

const RAW = [
  {
    title: 'Obsidian Echoes',
    artist: 'Kiasmos',
    genre: 'Ambient Techno & Modular Synth',
    year: 2018,
    tag: '',
    tracks: [
      ['Submerged Signal', 252],
      ['Blurred Frequencies', 225],
      ['Nocturne in C Minor', 308],
      ['Glass Horizon', 234],
      ['Modular Drift', 276],
      ['Static Between Stars', 259],
    ],
  },
  {
    title: 'Amber Refraction',
    artist: 'Nils Frahm',
    genre: 'Neo-Classical & Analog Tape',
    year: 2020,
    tag: '',
    tracks: [
      ['Harmonic Glass', 268],
      ['Felt Hammers', 241],
      ['Tape Saturation', 295],
      ['Amber Hours', 312],
      ['Late Room', 207],
    ],
  },
  {
    title: 'Monolith Studies',
    artist: 'Rival Consoles',
    genre: 'Minimalist IDM & Sub-Bass',
    year: 2022,
    tag: '',
    tracks: [
      ['Concrete Horizon', 244],
      ['Brutalist Pulse', 263],
      ['Slab Resonance', 229],
      ['Grey Architecture', 281],
      ['Low Ceiling', 198],
    ],
  },
  {
    title: 'Laser Interference',
    artist: 'Max Cooper',
    genre: 'Generative Electronica',
    year: 2021,
    tag: '',
    tracks: [
      ['Phase Lattice', 312],
      ['Emergent Grid', 274],
      ['Coherent Light', 255],
      ['Fractal Noon', 301],
      ['Diffraction', 236],
    ],
  },
  {
    title: 'Abyssal Drift',
    artist: 'Bicep',
    genre: 'Deep Breakbeat & Synthwave',
    year: 2023,
    tag: '',
    tracks: [
      ['Cobalt Current', 251],
      ['Pressure Zone', 288],
      ['Bioluminescent', 243],
      ['Trench Lights', 267],
      ['Surface Tension', 219],
    ],
  },
  {
    title: 'Crimson Static',
    artist: 'Jon Hopkins',
    genre: 'Industrial Ambient & Piano',
    year: 2019,
    tag: '',
    tracks: [
      ['Singularity IV', 290],
      ['Red Noise', 247],
      ['Open Eye Signal', 318],
      ['Ember Choir', 262],
      ['Quiet Machine', 231],
    ],
  },
  {
    title: 'Violet Ribbons',
    artist: 'Floating Points',
    genre: 'Microsound & Orchestral',
    year: 2024,
    tag: '',
    tracks: [
      ['Aetherial Arc', 215],
      ['Silk Oscillator', 284],
      ['Strings in Orbit', 302],
      ['Lilac Delay', 246],
      ['Last Light Suite', 339],
    ],
  },
];

let audioCursor = 0;

export const DEMO_ALBUMS = RAW.map((a, ai) => {
  const id = `demo-album-${ai + 1}`;
  const artistId = `demo-artist-${ai + 1}`;
  const album = {
    id,
    title: a.title,
    artist: a.artist,
    artistId,
    artists: [{ id: artistId, name: a.artist }],
    cover: COVERS[ai] || null,
    year: a.year,
    genre: a.genre,
    tag: a.tag,
    totalTracks: a.tracks.length,
    spotifyUrl: searchUrl(`${a.title} ${a.artist}`),
    source: 'demo',
  };
  album.tracks = a.tracks.map(([title, sec], ti) => {
    const last = ti === a.tracks.length - 1;
    const preview = last ? null : audio((audioCursor++ % 16) + 1);
    return {
      id: `${id}-t${ti + 1}`,
      title,
      artist: a.artist,
      artists: album.artists,
      album: { id, title: a.title, cover: album.cover },
      durationMs: sec * 1000,
      previewUrl: preview,
      spotifyUrl: searchUrl(`${title} ${a.artist}`),
      explicit: false,
      trackNumber: ti + 1,
      source: 'demo',
    };
  });
  return album;
});

export const DEMO_ARTISTS = DEMO_ALBUMS.map((a, i) => ({
  id: a.artistId,
  name: a.artist,
  image: a.cover,
  genres: [a.genre.split(' & ')[0]],
  followers: [1_820_000, 2_400_000, 640_000, 910_000, 3_100_000, 1_300_000, 1_050_000][i],
  spotifyUrl: searchUrl(a.artist),
  source: 'demo',
}));

export const DEMO_TRACKS = DEMO_ALBUMS.flatMap((a) => a.tracks);

export const GENRES = [
  { name: 'Ambient & Chill', query: 'ambient' },
  { name: 'Indie Electronic', query: 'indie electronic' },
  { name: 'Lo-Fi Beats', query: 'lofi' },
  { name: 'Jazz & Soul', query: 'jazz soul' },
  { name: 'Synthwave', query: 'synthwave' },
  { name: 'Indonesian Indie', query: 'indonesian indie' },
  { name: 'Hip-Hop', query: 'hip hop' },
  { name: 'Classical', query: 'classical' },
];

/** Simple local search over the demo catalog. */
export function searchDemo(query) {
  const q = query.trim().toLowerCase();
  const match = (s) => s.toLowerCase().includes(q);
  const words = q.split(/\s+/).filter(Boolean);
  const loose = (s) => words.some((w) => s.toLowerCase().includes(w));
  let tracks = DEMO_TRACKS.filter((t) => match(t.title) || match(t.artist) || match(t.album.title));
  let albums = DEMO_ALBUMS.filter((a) => match(a.title) || match(a.artist) || match(a.genre));
  let artists = DEMO_ARTISTS.filter((a) => match(a.name) || a.genres.some(match));
  if (!tracks.length && !albums.length && !artists.length) {
    tracks = DEMO_TRACKS.filter((t) => loose(`${t.title} ${t.artist}`));
    albums = DEMO_ALBUMS.filter((a) => loose(`${a.title} ${a.artist} ${a.genre}`));
    artists = DEMO_ARTISTS.filter((a) => loose(`${a.name} ${a.genres.join(' ')}`));
  }
  return { tracks: tracks.slice(0, 10), albums: albums.slice(0, 10), artists: artists.slice(0, 10) };
}
