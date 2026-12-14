/**
 * Discover View — 3D semi-circular arched album carousel over the p5.js ambient canvas.
 */
import * as player from '../lib/player.js';
import { DEMO, getAlbum, getDiscover } from '../lib/spotify.js';
import { on } from '../lib/store.js';
import { esc, fallbackCover, icon, pad2 } from '../lib/utils.js';

let cachedData = null;
let activeIndex = 0;

export async function renderDiscover(container, { navigate, openVisualizer }) {
  const cleanups = [];

  // Show immediate skeleton or cached data
  const initial = cachedData || { albums: DEMO.albums, playlists: [], source: 'demo' };

  function build(data) {
    const archAlbums = data.albums.slice(0, 7);
    if (activeIndex >= archAlbums.length) activeIndex = 0;

    container.innerHTML = `
      <div class="view-enter relative flex-1 flex flex-col items-center justify-center px-gutter-md md:px-page-margin py-gutter-lg gap-gutter-xl">
        <!-- Floating Arch Rotation Controls (Desktop) -->
        <button id="arch-prev-btn" type="button" aria-label="Rotate album arch left" class="hidden sm:inline-flex items-center justify-center w-11 h-11 rounded-full bg-surface-container/75 backdrop-blur-xl border border-outline-variant text-on-surface hover:bg-surface-container-high active:scale-95 transition duration-state-change absolute left-gutter-md md:left-gutter-xl top-1/2 -translate-y-1/2 z-30">
          ${icon('chevron_left', 'text-headline-md')}
        </button>
        <button id="arch-next-btn" type="button" aria-label="Rotate album arch right" class="hidden sm:inline-flex items-center justify-center w-11 h-11 rounded-full bg-surface-container/75 backdrop-blur-xl border border-outline-variant text-on-surface hover:bg-surface-container-high active:scale-95 transition duration-state-change absolute right-gutter-md md:right-gutter-xl top-1/2 -translate-y-1/2 z-30">
          ${icon('chevron_right', 'text-headline-md')}
        </button>

        <!-- Semi-Circular Arched Carousel Stage -->
        <section aria-label="Featured albums carousel" class="relative w-full max-w-6xl flex flex-col items-center">
          <div id="arch-carousel" class="arch-stage relative w-full h-56 sm:h-72 flex items-center justify-center select-none overflow-visible"></div>

          <!-- Focused Album Centerpiece Metadata & Actions -->
          <div class="relative z-20 flex flex-col items-center text-center max-w-xl mt-gutter-sm gap-gutter-md px-gutter-sm">
            <div class="flex flex-col items-center gap-gutter-xs">
              <span id="hero-index-tag" class="mono uppercase"></span>
              <h1 id="hero-album-title" class="font-display text-display-lg-mobile md:text-display-lg text-on-surface text-balance"></h1>
              <p id="hero-album-subtitle" class="font-body text-body-md text-on-surface-variant text-pretty"></p>
            </div>

            <div class="flex flex-wrap items-center justify-center gap-gutter-sm sm:gap-gutter-md pt-gutter-xs">
              <button id="hero-play-btn" type="button" class="btn-primary">
                <span id="hero-play-icon" class="material-symbols-outlined text-title-sm icon-fill" aria-hidden="true">play_arrow</span>
                <span id="hero-play-label">Play</span>
              </button>
              <button id="hero-album-btn" type="button" class="btn-secondary">
                ${icon('album')}
                <span>Album</span>
              </button>
            </div>

            <!-- Mobile prev/next + dots -->
            <div class="flex sm:hidden items-center gap-gutter-md pt-gutter-xs">
              <button type="button" data-arch="prev" aria-label="Previous album" class="btn-icon">${icon('chevron_left')}</button>
              <span id="mobile-arch-pos" class="mono"></span>
              <button type="button" data-arch="next" aria-label="Next album" class="btn-icon">${icon('chevron_right')}</button>
            </div>
          </div>
        </section>

        ${
          data.albums.length > 7
            ? `
          <section aria-label="Top Indonesia This Week" class="w-full max-w-6xl flex flex-col gap-gutter-sm pt-gutter-md border-t border-outline-variant/60">
            <div class="flex items-center justify-between">
              <span class="font-label text-label-md uppercase text-on-surface">Top Indonesia This Week</span>
              <span class="mono">${pad2(data.albums.length - 7)} RELEASES</span>
            </div>
            <div class="flex items-stretch gap-gutter-md overflow-x-auto no-scrollbar pb-gutter-xs">
              ${data.albums
                .slice(7)
                .map(
                  (alb) => `
                <a href="#/album/${encodeURIComponent(alb.id)}" class="group shrink-0 w-36 sm:w-40 rounded-md bg-surface-container-low/80 border border-outline-variant p-gutter-sm flex flex-col gap-gutter-sm hover:bg-surface-container transition-colors">
                  <div class="relative w-full aspect-square rounded-sm overflow-hidden border border-outline-variant">
                    <img src="${esc(alb.cover || fallbackCover(alb.id))}" alt="${esc(alb.title)}" class="w-full h-full object-cover" loading="lazy" data-fallback="${esc(alb.id)}" />
                  </div>
                  <div class="flex flex-col min-w-0">
                    <span class="font-title text-title-sm text-on-surface truncate">${esc(alb.title)}</span>
                    <span class="mono truncate">${esc(alb.artist)}</span>
                  </div>
                </a>`,
                )
                .join('')}
            </div>
          </section>`
            : ''
        }
      </div>
    `;

    const archEl = container.querySelector('#arch-carousel');
    const heroTitle = container.querySelector('#hero-album-title');
    const heroSub = container.querySelector('#hero-album-subtitle');
    const heroTag = container.querySelector('#hero-index-tag');
    const heroPlayBtn = container.querySelector('#hero-play-btn');
    const heroPlayIcon = container.querySelector('#hero-play-icon');
    const heroPlayLabel = container.querySelector('#hero-play-label');
    const heroAlbumBtn = container.querySelector('#hero-album-btn');
    const mobilePos = container.querySelector('#mobile-arch-pos');

    const cardEls = archAlbums.map((album, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('aria-label', `Select ${album.title} by ${album.artist}`);
      btn.className =
        'arch-card absolute w-36 h-36 sm:w-40 sm:h-40 rounded-md overflow-hidden border border-outline-variant bg-surface-container cursor-pointer';
      btn.innerHTML = `<img src="${esc(album.coverLarge || album.cover || fallbackCover(album.id))}" alt="${esc(album.title)} cover art" class="w-full h-full object-cover pointer-events-none" data-fallback="${esc(album.id)}" />`;
      btn.addEventListener('click', () => {
        if (idx === activeIndex) {
          navigate(`#/album/${encodeURIComponent(album.id)}`);
        } else {
          activeIndex = idx;
          renderArch();
        }
      });
      archEl.appendChild(btn);
      return btn;
    });

    function syncPlayButton() {
      const current = archAlbums[activeIndex];
      const st = player.getState();
      const isCurrentAlbumPlaying = st.playing && st.track?.album?.id === current?.id;
      heroPlayIcon.textContent = isCurrentAlbumPlaying ? 'pause' : 'play_arrow';
      heroPlayLabel.textContent = isCurrentAlbumPlaying ? 'Pause' : 'Play';
    }

    function renderArch() {
      const total = archAlbums.length;
      const compact = window.innerWidth < 640;
      const spreadX = compact ? 92 : 142;

      cardEls.forEach((el, idx) => {
        let offset = idx - activeIndex;
        if (offset > Math.floor(total / 2)) offset -= total;
        if (offset < -Math.floor(total / 2)) offset += total;

        const absOff = Math.abs(offset);
        const x = offset * spreadX;
        const y = Math.pow(absOff, 1.75) * (compact ? 14 : 18) - (absOff === 0 ? 16 : 0);
        const z = -absOff * 75;
        const rotateY = -offset * 14;
        const rotateZ = offset * 4.5;
        const scale = absOff === 0 ? 1.12 : Math.max(0.7, 1 - absOff * 0.11);
        const opacity = absOff === 0 ? 1 : compact && absOff > 2 ? 0 : Math.max(0.35, 1 - absOff * 0.22);

        el.style.zIndex = String(20 - absOff);
        el.style.opacity = String(opacity);
        el.style.pointerEvents = opacity === 0 ? 'none' : 'auto';
        el.style.transform = `translate3d(${x}px, ${y}px, ${z}px) rotateY(${rotateY}deg) rotateZ(${rotateZ}deg) scale(${scale})`;

        el.classList.toggle('border-aurora-teal', absOff === 0);
        el.classList.toggle('border-outline-variant', absOff !== 0);
      });

      const current = archAlbums[activeIndex];
      if (!current) return;
      heroTag.textContent = `${pad2(activeIndex + 1)} / ${pad2(total)}${current.year ? ` · ${current.year}` : ''}`;
      heroTitle.textContent = current.title;
      heroSub.textContent = `${current.artist}${current.genre ? ` • ${current.genre}` : current.year ? ` • ${current.year}` : ''}`;
      if (mobilePos) mobilePos.textContent = `${pad2(activeIndex + 1)} / ${pad2(total)}`;
      syncPlayButton();
    }

    const step = (dir) => {
      activeIndex = (activeIndex + dir + archAlbums.length) % archAlbums.length;
      renderArch();
    };

    container.querySelector('#arch-prev-btn')?.addEventListener('click', () => step(-1));
    container.querySelector('#arch-next-btn')?.addEventListener('click', () => step(1));
    container.querySelector('[data-arch="prev"]')?.addEventListener('click', () => step(-1));
    container.querySelector('[data-arch="next"]')?.addEventListener('click', () => step(1));

    // Touch swipe on mobile
    let touchStartX = 0;
    archEl.addEventListener(
      'touchstart',
      (e) => {
        touchStartX = e.touches[0]?.clientX || 0;
      },
      { passive: true },
    );
    archEl.addEventListener(
      'touchend',
      (e) => {
        const dx = (e.changedTouches[0]?.clientX || 0) - touchStartX;
        if (Math.abs(dx) > 40) step(dx < 0 ? 1 : -1);
      },
      { passive: true },
    );

    heroPlayBtn.addEventListener('click', async () => {
      const current = archAlbums[activeIndex];
      if (!current) return;
      const st = player.getState();
      if (st.track?.album?.id === current.id) {
        player.toggle();
        return;
      }
      heroPlayLabel.textContent = 'Loading…';
      const full = current.tracks?.length ? current : await getAlbum(current.id);
      if (full?.tracks?.length) {
        player.playList(full.tracks, 0);
      } else {
        syncPlayButton();
      }
    });

    heroAlbumBtn.addEventListener('click', () => {
      const current = archAlbums[activeIndex];
      if (current) navigate(`#/album/${encodeURIComponent(current.id)}`);
    });

    const onResize = () => renderArch();
    const onKey = (e) => {
      if (e.target.closest('input, textarea')) return;
      if (e.key === 'ArrowLeft') step(-1);
      else if (e.key === 'ArrowRight') step(1);
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKey);

    const offState = on('player:state', syncPlayButton);
    const offTrack = on('player:track', syncPlayButton);

    cleanups.push(() => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKey);
      offState();
      offTrack();
    });

    renderArch();
  }

  build(initial);

  // Fetch live Discover catalog (Spotify or iTunes) if not yet loaded
  if (!cachedData) {
    getDiscover().then((fresh) => {
      cachedData = fresh;
      // Rebuild with real catalog albums as soon as they arrive
      if (container.isConnected && fresh.source !== 'demo') {
        cleanups.splice(0).forEach((fn) => fn());
        build(fresh);
      }
    });
  }

  return () => cleanups.forEach((fn) => fn());
}
