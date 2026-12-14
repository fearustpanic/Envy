/**
 * Envy — Application Entry & Router
 */
import './styles.css';

import { mountFullscreenVisualizer } from './components/fullscreenVisualizer.js';
import { mountLyricsView } from './components/lyricsView.js';
import { mountPlayerDock } from './components/playerDock.js';
import { mountQueueDrawer } from './components/queueDrawer.js';
import * as player from './lib/player.js';
import { DEMO, getTopCharts, initSpotify } from './lib/spotify.js';
import { emit, getTheme, on, setTheme } from './lib/store.js';
import { $$, debounce, installImageFallback } from './lib/utils.js';
import { renderAlbumDetail } from './views/albumDetail.js';
import { renderDiscover } from './views/discover.js';
import { renderSearchLibrary } from './views/searchLibrary.js';
import { renderVisualizerView } from './views/visualizer.js';
import { mountAmbient } from './visuals/ambient.js';

// 1. Theme initialization & toggle buttons
function syncThemeUI(theme) {
  const dark = theme === 'dark';
  $$('[data-theme-icon]').forEach((el) => (el.textContent = dark ? 'light_mode' : 'dark_mode'));
  $$('[data-action="theme"]').forEach((btn) =>
    btn.setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme'),
  );
}

setTheme(getTheme());
syncThemeUI(getTheme());

$$('[data-action="theme"]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const next = getTheme() === 'dark' ? 'light' : 'dark';
    setTheme(next);
  });
});
on('theme', syncThemeUI);

// 2. Global image fallback & ambient p5.js background canvas
installImageFallback();
mountAmbient('p5-bg-canvas');

// 4. Persistent overlays & player dock
const fullscreenVis = mountFullscreenVisualizer();
let playerDock = null;
const queueDrawer = mountQueueDrawer({
  onToggle(isOpen) {
    playerDock?.setQueuePressed(isOpen);
  },
});
const lyricsView = mountLyricsView({
  onToggle(isOpen) {
    playerDock?.setLyricsPressed(isOpen);
  },
});

function navigate(hash) {
  if (window.location.hash !== hash) window.location.hash = hash;
  else route();
}

playerDock = mountPlayerDock({
  onOpenQueue: () => queueDrawer.toggle(),
  onOpenLyrics: () => lyricsView.toggle(),
  onOpenVisualizer: () => fullscreenVis.open(),
  onNavigateAlbum: (albumId) => navigate(`#/album/${encodeURIComponent(albumId)}`),
});

// Top-right Fullscreen Visualizer buttons (desktop + mobile)
$$('[data-action="fullscreen"]').forEach((btn) => {
  btn.addEventListener('click', () => fullscreenVis.toggle());
});

// Single top navbar search bar (live debounced search + focuses when clicking Search nav)
const headerSearchForm = document.querySelector('[data-search-form]');
const headerSearchInput = document.getElementById('header-search');
const emitLiveSearch = debounce((q) => {
  const { name } = parseHash();
  if (name !== 'search') {
    navigate(q ? `#/search?q=${encodeURIComponent(q)}` : '#/search');
  } else {
    emit('search:query', q);
  }
}, 280);

headerSearchInput?.addEventListener('input', (e) => {
  emitLiveSearch(e.target.value);
});

headerSearchForm?.addEventListener('submit', (e) => {
  e.preventDefault();
  const q = headerSearchInput?.value.trim() || '';
  const { name } = parseHash();
  if (name !== 'search') navigate(q ? `#/search?q=${encodeURIComponent(q)}` : '#/search');
  else emit('search:query', q);
});

$$('[data-route="search"]').forEach((link) => {
  link.addEventListener('click', () => {
    setTimeout(() => headerSearchInput?.focus(), 60);
  });
});

// Global keyboard shortcuts
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (fullscreenVis.isOpen()) fullscreenVis.close();
    else if (queueDrawer.isOpen()) queueDrawer.close();
    else if (lyricsView.isOpen()) lyricsView.close();
    return;
  }
  if (e.code === 'Space' && !e.target.closest('input, textarea, button, a, [role="slider"]')) {
    e.preventDefault();
    player.toggle();
  }
});

// 5. Hash router
const viewRoot = document.getElementById('view');
let currentCleanup = null;

function parseHash() {
  const raw = (window.location.hash || '#/discover').replace(/^#\/?/, '');
  const [pathPart, queryPart] = raw.split('?');
  const segments = pathPart.split('/').filter(Boolean);
  const params = new URLSearchParams(queryPart || '');
  return { name: segments[0] || 'discover', param: segments[1] ? decodeURIComponent(segments[1]) : '', params };
}

function updateNavHighlight(routeName) {
  $$('[data-route]').forEach((el) => {
    const active = el.dataset.route === routeName;
    if (active) el.setAttribute('aria-current', 'page');
    else el.removeAttribute('aria-current');
  });
}

async function route() {
  if (currentCleanup) {
    currentCleanup();
    currentCleanup = null;
  }

  const { name, param, params } = parseHash();
  const normalized = ['discover', 'search', 'library', 'album', 'visualizer'].includes(name) ? name : 'discover';
  updateNavHighlight(normalized);

  window.scrollTo({ top: 0 });

  if (normalized === 'discover') {
    currentCleanup = await renderDiscover(viewRoot, {
      navigate,
      openVisualizer: () => fullscreenVis.open(),
    });
  } else if (normalized === 'album') {
    currentCleanup = await renderAlbumDetail(viewRoot, {
      id: param || DEMO.albums[0].id,
      navigate,
    });
  } else if (normalized === 'search' || normalized === 'library') {
    const q = params.get('q') || '';
    if (headerSearchInput && q) headerSearchInput.value = q;
    currentCleanup = renderSearchLibrary(viewRoot, {
      route: normalized,
      initialQuery: q,
      navigate,
    });
  } else if (normalized === 'visualizer') {
    currentCleanup = renderVisualizerView(viewRoot);
  }
}

window.addEventListener('hashchange', () => {
  lyricsView.close();
  route();
});

// 6. Boot: cue #1 Indonesia Top Song (no autoplay) + start router
initSpotify();
getTopCharts().then((top) => {
  if (top?.tracks?.length) player.cue(top.tracks, 0);
  else player.cue(DEMO.albums[0].tracks, 0);
});
route();
