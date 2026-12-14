/**
 * Album Detail & Now Playing View — responsive merge of desktop 3-column stage
 * and mobile vertical stack, with spinning vinyl + p5.js circular waveform ring.
 */
import * as player from '../lib/player.js';
import { DEMO, getAlbum, getRelatedAlbums } from '../lib/spotify.js';
import { isLiked, on, toggleLike } from '../lib/store.js';
import { esc, fallbackCover, formatMs, icon, img, pad2, toast } from '../lib/utils.js';
import { mountVinylRing } from '../visuals/vinylRing.js';
import { mountLyricsPanel } from '../components/lyricsPanel.js';


export async function renderAlbumDetail(container, { id, navigate }) {
  const cleanups = [];
  let mounted = true;

  container.innerHTML = `
    <div class="view-enter flex-1 w-full max-w-7xl mx-auto px-gutter-md md:px-page-margin py-gutter-lg flex flex-col gap-gutter-lg">
      <div class="flex items-center gap-gutter-sm">
        <a href="#/discover" class="inline-flex items-center gap-gutter-xs font-label text-label-md text-on-surface-variant hover:text-on-surface transition-colors">
          ${icon('arrow_back')}<span>Back to Discover</span>
        </a>
      </div>
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center flex-1">
        <div class="lg:col-span-4 flex justify-center"><div class="w-64 h-64 skeleton rounded-md"></div></div>
        <div class="lg:col-span-4 flex flex-col gap-gutter-md">
          <div class="h-4 w-40 skeleton"></div>
          <div class="h-12 w-3/4 skeleton"></div>
          <div class="h-4 w-56 skeleton"></div>
          <div class="h-32 w-full skeleton mt-gutter-md"></div>
        </div>
        <div class="lg:col-span-4 h-80 skeleton rounded-lg"></div>
      </div>
    </div>
  `;

  const album = (await getAlbum(id)) || DEMO.albums[0];
  if (!mounted || !container.isConnected) return () => {};

  const tracks = album.tracks || [];
  const totalMin = Math.max(1, Math.round(tracks.reduce((sum, t) => sum + (t.durationMs || 0), 0) / 60000));
  const metaLine = [album.year, `${tracks.length || album.totalTracks} TRACKS`, `${totalMin} MIN`].filter(Boolean).join(' • ');

  container.innerHTML = `
    <div class="view-enter flex-1 w-full max-w-7xl mx-auto px-gutter-md md:px-page-margin py-gutter-lg flex flex-col justify-between gap-gutter-lg">
      <!-- Contextual Top Breadcrumb -->
      <div class="flex items-center justify-between gap-gutter-md">
        <a href="#/discover" class="inline-flex items-center gap-gutter-xs font-label text-label-md text-on-surface-variant hover:text-on-surface transition-colors">
          ${icon('arrow_back')}<span>Back</span>
        </a>
      </div>

      <!-- Main 3-Column Editorial Stage (Stacks cleanly on mobile) -->
      <div class="grid grid-cols-1 lg:grid-cols-12 items-center gap-gutter-xl flex-1">
        <!-- Left (4 cols): Vinyl & p5.js Audio-Reactive Waveform Ring -->
        <section aria-label="Vinyl and p5.js waveform stage" class="lg:col-span-4 flex items-center justify-center py-gutter-sm">
          <div class="relative w-64 h-52 sm:w-80 sm:h-80 flex items-center justify-start">
            <div id="p5-vinyl-ring" class="p5-host pointer-events-none absolute -right-4 sm:-right-12 top-1/2 -translate-y-1/2 w-56 h-56 sm:w-80 sm:h-80 z-0" aria-hidden="true"></div>

            <!-- Spinning Glossy Black Vinyl Peeking Out -->
            <div class="absolute right-2 sm:right-0 top-1/2 -translate-y-1/2 w-44 h-44 sm:w-64 sm:h-64 z-0">
              <div id="vinyl-disc" class="vinyl w-full h-full rounded-full vinyl-disc-surface border border-outline-variant flex items-center justify-center">
                <div class="w-14 h-14 sm:w-20 sm:h-20 rounded-full overflow-hidden border border-outline-variant relative flex items-center justify-center">
                  <img src="${esc(album.cover || fallbackCover(album.id))}" alt="" class="w-full h-full object-cover opacity-85" data-fallback="${esc(album.id)}" />
                  <div class="absolute w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 rounded-full bg-background border border-outline-variant"></div>
                </div>
              </div>
            </div>

            <!-- Square Album Artwork -->
            <div class="relative z-10 w-44 h-44 sm:w-64 sm:h-64 rounded-md overflow-hidden border border-outline-variant bg-surface-container shadow-2xl">
              <img src="${esc(album.coverLarge || album.cover || fallbackCover(album.id))}" alt="${esc(album.title)} album cover" class="w-full h-full object-cover" data-fallback="${esc(album.id)}" />
            </div>
          </div>
        </section>

        <!-- Center (4 cols): Album Info, Actions & Synced Lyrics -->
        <section aria-label="Album info and lyrics" class="lg:col-span-4 flex flex-col gap-gutter-lg">
          <div class="flex flex-col gap-gutter-sm">
            <span class="mono uppercase">${esc(metaLine)}</span>
            <h1 class="font-display text-display-lg-mobile md:text-display-lg text-on-surface text-balance">${esc(album.title)}</h1>
            <p class="font-body text-body-md text-on-surface-variant">${esc(album.artist)}${album.genre ? ` • ${esc(album.genre)}` : ''}</p>

            <div class="flex flex-wrap items-center gap-gutter-sm pt-gutter-xs">
              <button id="detail-play-btn" type="button" class="btn-primary">
                <span id="detail-play-icon" class="material-symbols-outlined text-title-sm icon-fill" aria-hidden="true">play_arrow</span>
                <span id="detail-play-label">Play Album</span>
              </button>
              <a href="${esc(album.spotifyUrl || 'https://open.spotify.com')}" target="_blank" rel="noopener noreferrer" class="btn-secondary">
                ${icon('open_in_new', 'text-title-sm text-spotify-green')}
                <span>Open on Spotify</span>
              </a>
            </div>
          </div>

          <!-- Synced Lyrics -->
          <div class="border-t border-outline-variant pt-gutter-md flex flex-col gap-gutter-sm">
            <div class="flex items-center justify-between">
              <span class="font-label text-label-md uppercase text-on-surface-variant">Lyrics</span>
              <span id="detail-lyrics-status" class="mono"></span>
            </div>
            <div id="lyrics-container" class="relative h-56 overflow-y-auto no-scrollbar pr-gutter-sm [mask-image:linear-gradient(to_bottom,transparent,black_18%,black_82%,transparent)]"></div>
          </div>
        </section>

        <!-- Right (4 cols): Elevated Tracklist Panel -->
        <aside aria-label="Album tracklist" class="lg:col-span-4 panel p-gutter-md flex flex-col gap-gutter-sm">
          <div class="flex items-center justify-between px-gutter-sm pb-gutter-xs border-b border-outline-variant">
            <span class="font-label text-label-md uppercase text-on-surface">Tracklist</span>
            <span class="mono">${tracks.length} TRACKS</span>
          </div>
          <ol id="tracklist-container" class="flex flex-col gap-0.5 max-h-96 overflow-y-auto no-scrollbar"></ol>
        </aside>
      </div>

      <!-- Bottom Quick-Switch Strip: Related Albums -->
      <section aria-label="Related albums" class="w-full flex flex-col gap-gutter-sm pt-gutter-sm">
        <div class="flex items-center justify-between">
          <span class="font-label text-label-md uppercase text-on-surface-variant">More Albums</span>
          <span id="related-count" class="mono"></span>
        </div>
        <div id="quick-switch-strip" class="flex items-center gap-gutter-md overflow-x-auto no-scrollbar py-gutter-xs"></div>
      </section>
    </div>
  `;

  const vinylDisc = container.querySelector('#vinyl-disc');
  const ringHost = container.querySelector('#p5-vinyl-ring');
  const lyricsEl = container.querySelector('#lyrics-container');
  const tracklistEl = container.querySelector('#tracklist-container');
  const playBtn = container.querySelector('#detail-play-btn');
  const playIcon = container.querySelector('#detail-play-icon');
  const playLabel = container.querySelector('#detail-play-label');
  const audioModeEl = container.querySelector('#detail-audio-mode');
  const relatedStrip = container.querySelector('#quick-switch-strip');
  const relatedCount = container.querySelector('#related-count');

  // Mount p5.js circular audio-reactive waveform ring
  const destroyRing = mountVinylRing(ringHost);
  cleanups.push(destroyRing);

  // Real synced lyrics (LRCLIB) for whichever track of this album is playing
  const lyricsStatus = container.querySelector('#detail-lyrics-status');
  cleanups.push(
    mountLyricsPanel(lyricsEl, {
      size: 'sm',
      albumId: album.id,
      onStatus: (s) => (lyricsStatus.textContent = s === 'SYNCED' ? 'Synced' : s === 'LOADING' ? 'Loading…' : ''),
    }),
  );

  function renderTracks() {
    const st = player.getState();
    const currentId = st.track?.id;

    tracklistEl.innerHTML = tracks
      .map((tr, idx) => {
        const active = tr.id === currentId;
        const liked = isLiked(tr.id);
        return `
        <li class="flex items-center gap-1 rounded-sm ${active ? 'bg-surface-container-high border border-outline-variant' : 'border border-transparent hover:bg-surface-container'} transition-colors duration-state-change">
          <button type="button" data-tr-play="${idx}" class="flex-1 flex items-center justify-between gap-gutter-sm px-gutter-sm py-gutter-xs text-left min-w-0">
            <div class="flex items-center gap-gutter-sm min-w-0">
              ${
                active
                  ? `<span class="inline-flex items-end gap-0.5 w-4 h-3.5 shrink-0${st.playing ? '' : ' eq-paused'}" aria-hidden="true">
                       <span class="w-0.5 bg-aurora-teal eq-bar-1"></span>
                       <span class="w-0.5 bg-aurora-cyan eq-bar-2"></span>
                       <span class="w-0.5 bg-aurora-violet eq-bar-3"></span>
                     </span>`
                  : `<span class="mono w-4 text-left shrink-0">${pad2(tr.trackNumber || idx + 1)}</span>`
              }
              <span class="${active ? 'font-title text-title-sm text-on-surface' : 'font-body text-body-md text-on-surface-variant'} truncate">${esc(tr.title)}</span>
              ${tr.explicit ? '<span class="px-1 rounded-sm bg-surface-container-highest mono text-[10px] shrink-0">E</span>' : ''}
            </div>
            <span class="mono shrink-0">${formatMs(tr.durationMs)}</span>
          </button>
          <button type="button" data-tr-like="${idx}" aria-label="Like ${esc(tr.title)}" aria-pressed="${liked}" class="btn-ghost is-accent w-7 h-7">
            <span class="material-symbols-outlined text-[16px]${liked ? ' icon-fill' : ''}" aria-hidden="true">favorite</span>
          </button>
          <button type="button" data-tr-queue="${idx}" aria-label="Add ${esc(tr.title)} to queue" class="btn-ghost w-7 h-7 mr-1" title="Add to queue">
            ${icon('playlist_add', 'text-[16px]')}
          </button>
        </li>`;
      })
      .join('');
  }

  function syncPlayerUI() {
    const st = player.getState();
    const isThisAlbum = st.track?.album?.id === album.id;
    const spinning = st.playing && isThisAlbum;
    vinylDisc.classList.toggle('is-spinning', spinning);
    playIcon.textContent = spinning ? 'pause' : 'play_arrow';
    playLabel.textContent = spinning ? 'Pause Album' : 'Play Album';
    if (audioModeEl) {
      audioModeEl.textContent = isThisAlbum
        ? st.engine === 'youtube'
          ? 'FULL TRACK'
          : st.simulated
            ? 'SIMULATED'
            : '30S PREVIEW'
        : '';
    }
    renderTracks();
  }

  tracklistEl.addEventListener('click', (e) => {
    const playBtnEl = e.target.closest('[data-tr-play]');
    if (playBtnEl) {
      const idx = Number(playBtnEl.dataset.trPlay);
      const tr = tracks[idx];
      if (!tr) return;
      if (player.getState().track?.id === tr.id) player.toggle();
      else player.playList(tracks, idx);
      return;
    }
    const likeEl = e.target.closest('[data-tr-like]');
    if (likeEl) {
      const tr = tracks[Number(likeEl.dataset.trLike)];
      if (tr) toggleLike(tr);
      return;
    }
    const queueEl = e.target.closest('[data-tr-queue]');
    if (queueEl) {
      const tr = tracks[Number(queueEl.dataset.trQueue)];
      if (tr) {
        player.addToQueue(tr);
        toast(`Added "${tr.title}" to queue`, { icon: 'queue_music' });
      }
    }
  });

  playBtn.addEventListener('click', () => {
    if (!tracks.length) return;
    if (player.getState().track?.album?.id === album.id) player.toggle();
    else player.playList(tracks, 0);
  });

  const offState = on('player:state', syncPlayerUI);
  const offTrack = on('player:track', syncPlayerUI);
  const offLiked = on('liked', renderTracks);

  cleanups.push(() => {
    mounted = false;
    offState();
    offTrack();
    offLiked();
  });

  syncPlayerUI();

  // Load related albums asynchronously
  getRelatedAlbums(album).then((related) => {
    if (!mounted || !container.isConnected) return;
    relatedCount.textContent = `${pad2(related.length)} ALBUMS`;
    relatedStrip.innerHTML = related
      .map(
        (alb) => `
      <a href="#/album/${encodeURIComponent(alb.id)}" class="group shrink-0 flex items-center gap-gutter-sm pr-gutter-md rounded-md border bg-surface-container-low border-outline-variant hover:border-outline hover:-translate-y-0.5 transition duration-state-change">
        ${img(alb.cover, alb.title, 'w-14 h-14 rounded-l-md object-cover shrink-0', alb.id)}
        <div class="flex flex-col text-left max-w-[160px]">
          <span class="font-title text-title-sm text-on-surface truncate">${esc(alb.title)}</span>
          <span class="mono truncate">${esc(alb.artist)}</span>
        </div>
      </a>`,
      )
      .join('');
  });

  return () => cleanups.forEach((fn) => fn());
}
