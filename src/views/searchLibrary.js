/**
 * Search & Your Library View — responsive 12-col desktop layout (4-col Library sidebar
 * + 8-col Search & Discovery Hub), adapting cleanly for mobile Search & Library tabs.
 */
import { GENRES } from '../data/demo.js';
import * as player from '../lib/player.js';
import { DEMO, getArtistTracks, getTopCharts, search } from '../lib/spotify.js';
import { clearRecent, getLiked, getRecent, isLiked, on, toggleLike } from '../lib/store.js';
import { esc, fallbackCover, formatCount, formatMs, icon, img, pad2, toast } from '../lib/utils.js';

export function renderSearchLibrary(container, { route = 'search', initialQuery = '', navigate }) {
  const cleanups = [];
  let query = initialQuery || '';
  let chip = 'all'; // 'all' | 'tracks' | 'artists' | 'albums'
  let libFilter = 'liked'; // 'liked' | 'recent'
  let sidebarCollapsed = false;
  let searchResults = null;
  let topIDData = null;
  let loading = false;
  let abortCtrl = null;

  const isLibraryTab = route === 'library';

  container.innerHTML = `
    <div class="view-enter flex-1 w-full max-w-7xl mx-auto px-gutter-md md:px-page-margin py-gutter-lg grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
      <!-- Left Persistent Library Sidebar (4 cols on desktop; primary on mobile when route === 'library') -->
      <aside id="library-sidebar" aria-label="Your Library" class="${isLibraryTab ? 'flex' : 'hidden lg:flex'} lg:col-span-4 panel p-gutter-md flex-col gap-gutter-md">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-gutter-sm">
            ${icon('library_music', 'text-title-sm text-on-surface-variant')}
            <h2 class="font-label text-label-md uppercase text-on-surface">YOUR LIBRARY</h2>
          </div>
          <div class="flex items-center gap-gutter-xs">
            <button id="collapse-library-btn" type="button" aria-label="Collapse library" class="hidden lg:inline-flex btn-ghost" title="Collapse sidebar">
              ${icon('left_panel_close')}
            </button>
          </div>
        </div>

        <!-- Filter Pills -->
        <div class="flex items-center gap-gutter-xs">
          <button type="button" data-lib-tab="liked" class="chip" aria-pressed="true">Liked Songs</button>
          <button type="button" data-lib-tab="recent" class="chip" aria-pressed="false">Recently Played</button>
        </div>

        <!-- Pinned Liked Songs Summary Card -->
        <button id="play-liked-card" type="button" class="w-full flex items-center gap-gutter-md p-gutter-sm rounded-md bg-surface-container-high border border-outline-variant hover:border-outline transition-colors text-left">
          <div class="w-12 h-12 rounded-sm bg-gradient-to-br from-spotify-green/35 to-surface-container-highest border border-outline-variant flex items-center justify-center shrink-0">
            ${icon('favorite', 'text-headline-md text-on-surface', true)}
          </div>
          <div class="flex flex-col min-w-0 flex-1">
            <span class="font-title text-title-sm text-on-surface truncate">Liked Songs</span>
            <span id="liked-count-meta" class="mono">0 TRACKS • LOCAL</span>
          </div>
          ${icon('play_arrow', 'text-title-sm text-on-surface-variant', true)}
        </button>

        <!-- Library Track List -->
        <div class="flex items-center justify-between px-1">
          <span id="lib-list-heading" class="mono uppercase">SAVED TRACKS</span>
          <button id="clear-recent-btn" type="button" hidden class="mono hover:text-on-surface transition-colors">CLEAR</button>
        </div>
        <ul id="library-items-list" class="flex flex-col gap-1 max-h-[26rem] overflow-y-auto no-scrollbar"></ul>
      </aside>

      <!-- Main Search & Discovery Hub (8 cols on desktop; primary on mobile when route === 'search') -->
      <section id="search-hub-column" aria-label="Search and discovery hub" class="${isLibraryTab ? 'hidden lg:flex' : 'flex'} lg:col-span-8 flex-col gap-gutter-xl">
        <!-- Filter Chips (uses the single Search bar in the top navigation bar) -->
        <div class="flex items-center justify-between gap-gutter-sm">
          <div class="flex items-center gap-gutter-sm overflow-x-auto no-scrollbar">
            <button id="expand-library-btn" type="button" hidden aria-label="Show library sidebar" class="hidden lg:inline-flex btn-icon" title="Show Library">
              ${icon('left_panel_open')}
            </button>
            <button type="button" data-chip="all" class="chip" aria-pressed="true">All</button>
            <button type="button" data-chip="tracks" class="chip" aria-pressed="false">Tracks</button>
            <button type="button" data-chip="artists" class="chip" aria-pressed="false">Artists</button>
            <button type="button" data-chip="albums" class="chip" aria-pressed="false">Albums</button>
          </div>
          <span id="search-heading-meta" class="mono hidden sm:inline uppercase">TOP INDONESIA THIS WEEK</span>
        </div>

        <!-- Dynamic Search Results Area -->
        <div id="search-results-region" class="flex flex-col gap-gutter-xl"></div>

        <!-- Browse All Genres -->
        <section aria-label="Browse all genres" class="flex flex-col gap-gutter-sm">
          <div class="flex items-center justify-between">
            <h2 class="section-title">Browse All Genres</h2>
            <span class="mono">${pad2(GENRES.length)} CATEGORIES</span>
          </div>
          <div id="genres-grid" class="grid grid-cols-2 sm:grid-cols-4 gap-gutter-md">
            ${GENRES.map((g, i) => {
              const cover = DEMO.albums[i % DEMO.albums.length]?.cover;
              return `
              <button type="button" data-genre="${esc(g.query)}" class="relative h-24 rounded-md overflow-hidden border border-outline-variant bg-surface-container-low hover:border-outline hover:bg-surface-container p-gutter-md text-left transition-colors duration-state-change">
                <span class="relative z-10 font-title text-title-sm text-on-surface block pr-12">${esc(g.name)}</span>
                ${img(cover, '', 'absolute -bottom-2 -right-2 w-16 h-16 rounded-sm object-cover rotate-12 border border-outline-variant opacity-80 pointer-events-none', g.name)}
              </button>`;
            }).join('')}
          </div>
        </section>

        <!-- Top Indonesia Albums Strip -->
        <section aria-label="Top Indonesia albums" class="flex flex-col gap-gutter-sm">
          <div class="flex items-center justify-between">
            <h2 class="section-title">Top Indonesia This Week</h2>
            <span id="curated-count" class="mono"></span>
          </div>
          <div id="top-id-albums-strip" class="flex items-stretch gap-gutter-md overflow-x-auto no-scrollbar pb-gutter-xs"></div>
        </section>
      </section>
    </div>
  `;

  const sidebar = container.querySelector('#library-sidebar');
  const hubCol = container.querySelector('#search-hub-column');
  const collapseBtn = container.querySelector('#collapse-library-btn');
  const expandBtn = container.querySelector('#expand-library-btn');
  const libList = container.querySelector('#library-items-list');
  const likedCountMeta = container.querySelector('#liked-count-meta');
  const libHeading = container.querySelector('#lib-list-heading');
  const clearRecentBtn = container.querySelector('#clear-recent-btn');
  const resultsRegion = container.querySelector('#search-results-region');
  const headingMeta = container.querySelector('#search-heading-meta');
  const topAlbumsStrip = container.querySelector('#top-id-albums-strip');
  const curatedCount = container.querySelector('#curated-count');

  function renderLibrary() {
    const liked = getLiked();
    const recent = getRecent();
    likedCountMeta.textContent = `${liked.length} ${liked.length === 1 ? 'TRACK' : 'TRACKS'} • LOCAL`;

    const items = libFilter === 'liked' ? liked : recent;
    libHeading.textContent = libFilter === 'liked' ? `LIKED SONGS (${liked.length})` : `RECENTLY PLAYED (${recent.length})`;
    clearRecentBtn.hidden = libFilter !== 'recent' || recent.length === 0;

    if (!items.length) {
      libList.innerHTML = `<li class="py-gutter-lg px-gutter-sm text-center font-body text-body-md text-on-surface-variant">${
        libFilter === 'liked' ? 'Tap the heart on any track to save it here.' : 'Tracks you play will appear here.'
      }</li>`;
      return;
    }

    const activeId = player.getState().track?.id;
    libList.innerHTML = items
      .map(
        (t, idx) => `
      <li class="flex items-center gap-1 rounded-sm ${t.id === activeId ? 'bg-surface-container-high border border-outline-variant' : 'hover:bg-surface-container border border-transparent'} transition-colors">
        <button type="button" data-lib-play="${idx}" class="flex-1 flex items-center gap-gutter-sm p-gutter-xs min-w-0 text-left">
          ${img(t.album?.cover, t.title, 'w-10 h-10 rounded-sm object-cover border border-outline-variant shrink-0', t.id)}
          <div class="flex flex-col min-w-0">
            <span class="font-title text-title-sm text-on-surface truncate">${esc(t.title)}</span>
            <span class="font-body text-body-md text-on-surface-variant truncate">${esc(t.artist)}</span>
          </div>
        </button>
        ${
          libFilter === 'liked'
            ? `<button type="button" data-lib-unlike="${idx}" aria-label="Remove ${esc(t.title)} from Liked" class="btn-ghost is-accent" aria-pressed="true">${icon('favorite', 'text-[16px]', true)}</button>`
            : `<span class="mono pr-gutter-sm shrink-0">${formatMs(t.durationMs)}</span>`
        }
      </li>`,
      )
      .join('');
  }

  function renderResults() {
    if (loading) {
      resultsRegion.innerHTML = `
        <div class="grid grid-cols-1 md:grid-cols-12 gap-gutter-lg">
          <div class="md:col-span-5 h-56 skeleton rounded-lg"></div>
          <div class="md:col-span-7 h-56 skeleton rounded-lg"></div>
        </div>`;
      return;
    }

    // Default state (no query): show Top Indonesia This Week
    const data =
      query.trim() && searchResults
        ? searchResults
        : topIDData || {
            artists: [],
            albums: [],
            tracks: [],
            source: 'itunes',
          };

    if (headingMeta) {
      headingMeta.textContent = query.trim() ? `RESULTS FOR "${query.trim().toUpperCase()}"` : 'TOP INDONESIA THIS WEEK';
    }

    const hasAny = data.tracks.length || data.artists.length || data.albums.length;
    if (query.trim() && !hasAny) {
      resultsRegion.innerHTML = `
        <div class="panel p-gutter-xl text-center flex flex-col items-center gap-gutter-sm">
          ${icon('search_off', 'text-headline-md text-on-surface-variant')}
          <p class="font-title text-title-sm text-on-surface">No results for "${esc(query)}"</p>
          <p class="font-body text-body-md text-on-surface-variant">Try another artist, album, or genre keyword.</p>
        </div>`;
      return;
    }

    const topArtist = data.artists[0];
    const topAlbum = data.albums[0];
    const topTrack = data.tracks[0];

    const showTopAndSongs = chip === 'all';
    const showTracks = chip === 'tracks';
    const showArtists = chip === 'artists';
    const showAlbums = chip === 'albums';

    const trackRows = (list) =>
      list
        .map((tr, i) => {
          const liked = isLiked(tr.id);
          return `
        <li class="flex items-center justify-between gap-gutter-sm px-gutter-sm py-gutter-xs rounded-sm hover:bg-surface-container transition-colors">
          <button type="button" data-res-track="${i}" class="flex items-center gap-gutter-sm min-w-0 flex-1 text-left">
            ${img(tr.album?.cover, tr.title, 'w-10 h-10 rounded-sm object-cover shrink-0 border border-outline-variant', tr.id)}
            <div class="flex flex-col min-w-0">
              <div class="flex items-center gap-gutter-xs">
                <span class="font-title text-title-sm text-on-surface truncate">${esc(tr.title)}</span>
                ${tr.explicit ? '<span class="px-1 rounded-sm bg-surface-container-highest mono text-[10px]">E</span>' : ''}
              </div>
              <span class="font-body text-body-md text-on-surface-variant truncate">${esc(tr.artist)}</span>
            </div>
          </button>
          <div class="flex items-center gap-gutter-xs shrink-0">
            <button type="button" data-res-like="${i}" aria-label="Like ${esc(tr.title)}" aria-pressed="${liked}" class="btn-ghost is-accent w-7 h-7">
              <span class="material-symbols-outlined text-[16px]${liked ? ' icon-fill' : ''}" aria-hidden="true">favorite</span>
            </button>
            <span class="mono w-10 text-right">${formatMs(tr.durationMs)}</span>
            <button type="button" data-res-queue="${i}" aria-label="Add ${esc(tr.title)} to queue" class="btn-ghost w-7 h-7" title="Add to queue">
              ${icon('playlist_add', 'text-[16px]')}
            </button>
          </div>
        </li>`;
        })
        .join('');

    let html = '';

    if (showTopAndSongs) {
      const topCard = topArtist
        ? `
          <div class="relative flex-1 panel p-gutter-lg flex flex-col justify-between gap-gutter-md">
            <div class="flex items-start justify-between">
              ${img(topArtist.image, topArtist.name, 'w-20 h-20 rounded-full object-cover border border-outline-variant', topArtist.id)}
              <span class="px-gutter-sm py-gutter-xs rounded-full bg-surface-container-high border border-outline-variant mono text-on-surface">ARTIST</span>
            </div>
            <div class="flex flex-col gap-gutter-xs">
              <h3 class="font-display text-headline-md text-on-surface truncate">${esc(topArtist.name)}</h3>
              <p class="font-body text-body-md text-on-surface-variant truncate">${esc(
                [topArtist.genres?.[0], topArtist.followers ? `${formatCount(topArtist.followers)} Followers` : null].filter(Boolean).join(' • ') ||
                  'Artist on Spotify',
              )}</p>
            </div>
            <div class="flex items-center justify-between pt-gutter-xs">
              <a href="${esc(topArtist.spotifyUrl)}" target="_blank" rel="noopener noreferrer" class="btn-secondary px-gutter-md py-gutter-xs">
                ${icon('open_in_new', 'text-title-sm text-spotify-green')}<span>Spotify</span>
              </a>
              <button type="button" data-play-top-artist aria-label="Play ${esc(topArtist.name)}" class="inline-flex items-center justify-center w-11 h-11 rounded-full bg-primary text-on-primary hover:opacity-90 active:scale-95 transition">
                ${icon('play_arrow', 'text-headline-md', true)}
              </button>
            </div>
          </div>`
        : topAlbum
          ? `
          <a href="#/album/${encodeURIComponent(topAlbum.id)}" class="relative flex-1 panel p-gutter-lg flex flex-col justify-between gap-gutter-md hover:border-outline transition-colors">
            <div class="flex items-start justify-between">
              ${img(topAlbum.cover, topAlbum.title, 'w-20 h-20 rounded-md object-cover border border-outline-variant', topAlbum.id)}
              <span class="px-gutter-sm py-gutter-xs rounded-full bg-surface-container-high border border-outline-variant mono text-on-surface">ALBUM</span>
            </div>
            <div>
              <h3 class="font-display text-headline-md text-on-surface truncate">${esc(topAlbum.title)}</h3>
              <p class="font-body text-body-md text-on-surface-variant truncate">${esc(topAlbum.artist)}</p>
            </div>
          </a>`
          : topTrack
            ? `<div class="panel p-gutter-lg"><h3 class="font-display text-headline-md">${esc(topTrack.title)}</h3><p class="text-on-surface-variant">${esc(topTrack.artist)}</p></div>`
            : '';

      html += `
        <section aria-label="Top result and matching tracks" class="grid grid-cols-1 md:grid-cols-12 gap-gutter-lg items-stretch">
          <div class="md:col-span-5 flex flex-col gap-gutter-sm">
            <h2 class="section-title">Top Result</h2>
            ${topCard}
          </div>
          <div class="md:col-span-7 flex flex-col gap-gutter-sm">
            <h2 class="section-title">Songs</h2>
            <ul class="flex-1 panel p-gutter-sm flex flex-col justify-between gap-1">
              ${trackRows(data.tracks.slice(0, 4))}
            </ul>
          </div>
        </section>`;

      if (query.trim() && data.albums.length) {
        html += `
          <section aria-label="Matching albums" class="flex flex-col gap-gutter-sm">
            <div class="flex items-center justify-between">
              <h2 class="section-title">Albums</h2>
              <span class="mono">${pad2(data.albums.length)} FOUND</span>
            </div>
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-gutter-md">
              ${data.albums
                .slice(0, 8)
                .map(
                  (alb) => `
                <a href="#/album/${encodeURIComponent(alb.id)}" class="group rounded-md bg-surface-container-low border border-outline-variant p-gutter-sm flex flex-col gap-gutter-sm hover:bg-surface-container transition-colors">
                  <div class="w-full aspect-square rounded-sm overflow-hidden border border-outline-variant">
                    ${img(alb.cover, alb.title, 'w-full h-full object-cover', alb.id)}
                  </div>
                  <div class="flex flex-col min-w-0">
                    <span class="font-title text-title-sm text-on-surface truncate">${esc(alb.title)}</span>
                    <span class="mono truncate">${esc(alb.artist)}${alb.year ? ` • ${alb.year}` : ''}</span>
                  </div>
                </a>`,
                )
                .join('')}
            </div>
          </section>`;
      }
    } else if (showTracks) {
      html += `
        <section class="flex flex-col gap-gutter-sm">
          <h2 class="section-title">Tracks</h2>
          <ul class="panel p-gutter-sm flex flex-col gap-1">${trackRows(data.tracks)}</ul>
        </section>`;
    } else if (showArtists) {
      html += `
        <section class="flex flex-col gap-gutter-sm">
          <h2 class="section-title">Artists</h2>
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-gutter-md">
            ${data.artists
              .map(
                (art, idx) => `
              <button type="button" data-res-artist="${idx}" class="panel p-gutter-md flex flex-col items-center text-center gap-gutter-sm hover:bg-surface-container transition-colors">
                ${img(art.image, art.name, 'w-20 h-20 rounded-full object-cover border border-outline-variant', art.id)}
                <span class="font-title text-title-sm text-on-surface truncate w-full">${esc(art.name)}</span>
                <span class="mono">ARTIST</span>
              </button>`,
              )
              .join('')}
          </div>
        </section>`;
    } else if (showAlbums) {
      html += `
        <section class="flex flex-col gap-gutter-sm">
          <h2 class="section-title">Albums</h2>
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-gutter-md">
            ${data.albums
              .map(
                (alb) => `
              <a href="#/album/${encodeURIComponent(alb.id)}" class="panel p-gutter-sm flex flex-col gap-gutter-sm hover:bg-surface-container transition-colors">
                <div class="w-full aspect-square rounded-sm overflow-hidden border border-outline-variant">
                  ${img(alb.cover, alb.title, 'w-full h-full object-cover', alb.id)}
                </div>
                <div class="flex flex-col min-w-0">
                  <span class="font-title text-title-sm text-on-surface truncate">${esc(alb.title)}</span>
                  <span class="mono truncate">${esc(alb.artist)}</span>
                </div>
              </a>`,
              )
              .join('')}
          </div>
        </section>`;
    }

    resultsRegion.innerHTML = html;
    resultsRegion._data = data;
  }

  async function runSearch(q) {
    if (abortCtrl) abortCtrl.abort();
    query = q;
    if (!query.trim()) {
      searchResults = null;
      loading = false;
      renderResults();
      return;
    }
    abortCtrl = new AbortController();
    loading = true;
    renderResults();
    try {
      const res = await search(query, { signal: abortCtrl.signal });
      searchResults = res;
      loading = false;
      renderResults();
    } catch (err) {
      if (err.name !== 'AbortError') {
        loading = false;
        renderResults();
      }
    }
  }

  // Filter chips
  container.querySelectorAll('[data-chip]').forEach((btn) => {
    btn.addEventListener('click', () => {
      chip = btn.dataset.chip;
      container.querySelectorAll('[data-chip]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.chip === chip)));
      renderResults();
    });
  });

  // Genre cards populate the single top navbar search bar and run live search
  container.querySelector('#genres-grid').addEventListener('click', (e) => {
    const card = e.target.closest('[data-genre]');
    if (!card) return;
    const q = card.dataset.genre;
    const headerInput = document.getElementById('header-search');
    if (headerInput) headerInput.value = q;
    runSearch(q);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  // Results interactions
  resultsRegion.addEventListener('click', async (e) => {
    const data = resultsRegion._data;
    if (!data) return;

    const trBtn = e.target.closest('[data-res-track]');
    if (trBtn) {
      const idx = Number(trBtn.dataset.resTrack);
      const list = chip === 'all' ? data.tracks.slice(0, 4) : data.tracks;
      if (list[idx]) player.playTrack(list[idx], list);
      return;
    }
    const likeBtn = e.target.closest('[data-res-like]');
    if (likeBtn) {
      const idx = Number(likeBtn.dataset.resLike);
      const list = chip === 'all' ? data.tracks.slice(0, 4) : data.tracks;
      if (list[idx]) toggleLike(list[idx]);
      return;
    }
    const qBtn = e.target.closest('[data-res-queue]');
    if (qBtn) {
      const idx = Number(qBtn.dataset.resQueue);
      const list = chip === 'all' ? data.tracks.slice(0, 4) : data.tracks;
      if (list[idx]) {
        player.addToQueue(list[idx]);
        toast(`Added "${list[idx].title}" to queue`, { icon: 'queue_music' });
      }
      return;
    }
    if (e.target.closest('[data-play-top-artist]') && data.artists[0]) {
      const tracks = await getArtistTracks(data.artists[0]);
      if (tracks.length) player.playList(tracks, 0);
      else toast('No playable tracks found for artist');
      return;
    }
    const artBtn = e.target.closest('[data-res-artist]');
    if (artBtn) {
      const art = data.artists[Number(artBtn.dataset.resArtist)];
      if (!art) return;
      const tracks = await getArtistTracks(art);
      if (tracks.length) player.playList(tracks, 0);
    }
  });

  // Library sidebar interactions
  container.querySelectorAll('[data-lib-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      libFilter = btn.dataset.libTab;
      container.querySelectorAll('[data-lib-tab]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.libTab === libFilter)));
      renderLibrary();
    });
  });

  container.querySelector('#play-liked-card').addEventListener('click', () => {
    const liked = getLiked();
    if (liked.length) player.playList(liked, 0);
    else toast('Like some tracks first to play them here');
  });

  clearRecentBtn.addEventListener('click', () => {
    clearRecent();
    toast('Cleared listening history');
  });

  libList.addEventListener('click', (e) => {
    const playEl = e.target.closest('[data-lib-play]');
    if (playEl) {
      const list = libFilter === 'liked' ? getLiked() : getRecent();
      const idx = Number(playEl.dataset.libPlay);
      if (list[idx]) player.playList(list, idx);
      return;
    }
    const unlikeEl = e.target.closest('[data-lib-unlike]');
    if (unlikeEl) {
      const liked = getLiked();
      const tr = liked[Number(unlikeEl.dataset.libUnlike)];
      if (tr) toggleLike(tr);
    }
  });

  // Sidebar collapse on desktop
  const toggleSidebar = () => {
    sidebarCollapsed = !sidebarCollapsed;
    sidebar.classList.toggle('lg:hidden', sidebarCollapsed);
    hubCol.classList.toggle('lg:col-span-8', !sidebarCollapsed);
    hubCol.classList.toggle('lg:col-span-12', sidebarCollapsed);
    expandBtn.hidden = !sidebarCollapsed;
  };
  collapseBtn?.addEventListener('click', toggleSidebar);
  expandBtn?.addEventListener('click', toggleSidebar);

  const offSearch = on('search:query', (q) => runSearch(q));
  const offLiked = on('liked', () => {
    renderLibrary();
    renderResults();
  });
  const offRecent = on('recent', renderLibrary);
  const offTrack = on('player:track', renderLibrary);

  cleanups.push(() => {
    if (abortCtrl) abortCtrl.abort();
    offSearch();
    offLiked();
    offRecent();
    offTrack();
  });

  function renderTopAlbumsStrip(albums) {
    if (!topAlbumsStrip) return;
    if (curatedCount) curatedCount.textContent = `${pad2(albums.length)} RELEASES`;
    topAlbumsStrip.innerHTML = albums
      .slice(0, 10)
      .map(
        (alb) => `
      <a href="#/album/${encodeURIComponent(alb.id)}" class="group shrink-0 w-36 sm:w-40 rounded-md bg-surface-container-low border border-outline-variant p-gutter-sm flex flex-col gap-gutter-sm hover:bg-surface-container hover:border-aurora-teal/40 transition-colors duration-state-change">
        <div class="relative w-full aspect-square rounded-sm overflow-hidden border border-outline-variant">
          ${img(alb.cover, alb.title, 'w-full h-full object-cover', alb.id)}
          <span class="opacity-0 group-hover:opacity-100 transition-opacity duration-state-change absolute bottom-gutter-xs right-gutter-xs w-9 h-9 rounded-full bg-primary text-on-primary inline-flex items-center justify-center shadow-lg">
            ${icon('play_arrow', 'text-title-sm', true)}
          </span>
        </div>
        <div class="flex flex-col min-w-0">
          <span class="font-title text-title-sm text-on-surface truncate">${esc(alb.title)}</span>
          <span class="mono truncate">${esc(alb.artist)}</span>
        </div>
      </a>`,
      )
      .join('');
  }

  renderLibrary();
  getTopCharts().then((top) => {
    topIDData = top;
    renderTopAlbumsStrip(top.albums || []);
    if (!query.trim()) renderResults();
  });

  if (query.trim()) runSearch(query);
  else renderResults();

  return () => cleanups.forEach((fn) => fn());
}
