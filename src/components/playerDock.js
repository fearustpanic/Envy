/**
 * Persistent bottom player dock (desktop) + compact mini-player (mobile).
 */
import * as player from '../lib/player.js';
import { isLiked, on, toggleLike } from '../lib/store.js';
import { esc, fallbackCover, formatTime, icon } from '../lib/utils.js';

export function mountPlayerDock({ onOpenQueue, onOpenVisualizer, onNavigateAlbum, onOpenLyrics }) {
  const desktopRoot = document.getElementById('player-dock');
  const mobileRoot = document.getElementById('mini-player');
  if (!desktopRoot || !mobileRoot) return;

  desktopRoot.innerHTML = `
    <div class="w-full rounded-xl bg-surface-container/85 backdrop-blur-2xl border border-outline-variant px-gutter-lg py-gutter-md grid grid-cols-[1fr_1.5fr_1fr] items-center gap-gutter-lg">
      <!-- Left: Track Info + Like -->
      <div class="flex items-center gap-gutter-md min-w-0">
        <button type="button" data-p="open-album" aria-label="View album detail" class="relative shrink-0 rounded-sm overflow-hidden border border-outline-variant hover:border-outline transition-colors duration-state-change">
          <img data-p="thumb" src="${fallbackCover('envy')}" alt="" class="w-12 h-12 object-cover block" data-fallback="envy" />
        </button>
        <div class="flex flex-col min-w-0">
          <button type="button" data-p="open-album" class="text-left font-title text-title-sm text-on-surface hover:underline truncate" data-p-text="title">Select a track</button>
          <div class="flex items-center gap-gutter-sm min-w-0">
            <span class="font-body text-body-md text-on-surface-variant truncate" data-p-text="artist">Envy</span>
            <span data-p="engine-badge" hidden class="shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-surface-container-high border border-outline-variant font-mono text-[10px] text-on-surface-variant"></span>
          </div>
        </div>
        <button type="button" data-p="like" aria-label="Save track to library" aria-pressed="false" class="btn-ghost is-accent ml-gutter-xs">
          <span data-p="like-icon" class="material-symbols-outlined text-title-sm" aria-hidden="true">favorite</span>
        </button>
      </div>

      <!-- Center: Transport Controls + Scrubber -->
      <div class="flex flex-col items-center gap-gutter-xs">
        <div class="flex items-center gap-gutter-md">
          <button type="button" data-p="shuffle" aria-label="Toggle shuffle" aria-pressed="false" class="btn-ghost is-accent">
            ${icon('shuffle')}
          </button>
          <button type="button" data-p="prev" aria-label="Previous track" class="btn-ghost">
            ${icon('skip_previous', 'text-headline-md')}
          </button>
          <button type="button" data-p="play" aria-label="Play or pause" class="inline-flex items-center justify-center w-10 h-10 rounded-full bg-primary text-on-primary hover:opacity-90 active:scale-95 transition duration-state-change">
            <span data-p="play-icon" class="material-symbols-outlined text-headline-md icon-fill" aria-hidden="true">play_arrow</span>
          </button>
          <button type="button" data-p="next" aria-label="Next track" class="btn-ghost">
            ${icon('skip_next', 'text-headline-md')}
          </button>
          <button type="button" data-p="repeat" aria-label="Cycle repeat mode" aria-pressed="false" class="btn-ghost is-accent">
            <span data-p="repeat-icon" class="material-symbols-outlined text-title-sm" aria-hidden="true">repeat</span>
          </button>
        </div>

        <div class="w-full max-w-md flex items-center gap-gutter-sm">
          <span data-p="elapsed" class="mono w-10 text-right">00:00</span>
          <div data-p="scrubber" class="scrubber flex-1" role="slider" aria-label="Playback progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" tabindex="0">
            <div class="scrubber-track bg-surface-container-highest">
              <div data-p="fill" class="h-full rounded-full aurora-fill" style="width: 0%;"></div>
            </div>
            <div data-p="knob" class="scrubber-thumb bg-primary" style="left: 0%;"></div>
          </div>
          <span data-p="total" class="mono w-10">00:00</span>
        </div>
      </div>

      <!-- Right: Lyrics, Visualizer, Queue, Volume -->
      <div class="flex items-center justify-end gap-gutter-xs">
        <button type="button" data-p="lyrics" aria-label="Show lyrics" aria-pressed="false" class="btn-ghost is-accent" title="Lyrics">
          ${icon('lyrics')}
        </button>
        <button type="button" data-p="visualizer" aria-label="Open audio visualizer" class="btn-ghost" title="Audio Visualizer">
          ${icon('waves')}
        </button>
        <button type="button" data-p="queue" aria-label="Open playback queue" aria-pressed="false" class="btn-ghost" title="Queue">
          ${icon('queue_music')}
        </button>
        <div class="flex items-center gap-gutter-xs pl-gutter-sm ml-gutter-xs border-l border-outline-variant">
          <button type="button" data-p="mute" aria-label="Mute or unmute" class="btn-ghost">
            <span data-p="vol-icon" class="material-symbols-outlined text-title-sm" aria-hidden="true">volume_up</span>
          </button>
          <input data-p="volume" type="range" min="0" max="100" value="76" aria-label="Volume" class="envy-slider w-20 text-primary" style="--fill: 76%;" />
        </div>
      </div>
    </div>
  `;

  mobileRoot.innerHTML = `
    <div class="w-full h-0.5 bg-surface-container-highest overflow-hidden">
      <div data-m="fill" class="h-full aurora-fill transition-[width] duration-150" style="width: 0%;"></div>
    </div>
    <div class="flex items-center justify-between px-gutter-md py-gutter-sm border-b border-outline-variant">
      <button type="button" data-p="open-album" class="flex items-center gap-gutter-sm min-w-0 text-left flex-1">
        <img data-m="thumb" src="${fallbackCover('envy')}" alt="" class="w-10 h-10 rounded-sm object-cover border border-outline-variant shrink-0" data-fallback="envy" />
        <div class="flex flex-col min-w-0">
          <span data-m="title" class="font-title text-title-sm text-on-surface truncate">Select a track</span>
          <span data-m="artist" class="font-body text-body-md text-on-surface-variant truncate">Envy</span>
        </div>
      </button>
      <div class="flex items-center gap-gutter-xs shrink-0">
        <button type="button" data-p="lyrics" aria-label="Show lyrics" aria-pressed="false" class="btn-ghost is-accent">
          ${icon('lyrics')}
        </button>
        <button type="button" data-p="like" aria-label="Save track" aria-pressed="false" class="btn-ghost is-accent">
          <span data-m="like-icon" class="material-symbols-outlined text-title-sm" aria-hidden="true">favorite</span>
        </button>
        <button type="button" data-p="play" aria-label="Play or pause" class="inline-flex items-center justify-center w-9 h-9 rounded-full bg-primary text-on-primary active:scale-95 transition-transform">
          <span data-m="play-icon" class="material-symbols-outlined text-title-sm icon-fill" aria-hidden="true">play_arrow</span>
        </button>
      </div>
    </div>
  `;

  // Query cached elements
  const els = {
    thumb: desktopRoot.querySelector('[data-p="thumb"]'),
    mThumb: mobileRoot.querySelector('[data-m="thumb"]'),
    title: desktopRoot.querySelector('[data-p-text="title"]'),
    mTitle: mobileRoot.querySelector('[data-m="title"]'),
    artist: desktopRoot.querySelector('[data-p-text="artist"]'),
    mArtist: mobileRoot.querySelector('[data-m="artist"]'),
    engineBadge: desktopRoot.querySelector('[data-p="engine-badge"]'),
    lyricsBtns: [desktopRoot.querySelector('[data-p="lyrics"]'), mobileRoot.querySelector('[data-p="lyrics"]')],
    likeBtns: [desktopRoot.querySelector('[data-p="like"]'), mobileRoot.querySelector('[data-p="like"]')],
    likeIcons: [desktopRoot.querySelector('[data-p="like-icon"]'), mobileRoot.querySelector('[data-m="like-icon"]')],
    playIcons: [desktopRoot.querySelector('[data-p="play-icon"]'), mobileRoot.querySelector('[data-m="play-icon"]')],
    shuffleBtn: desktopRoot.querySelector('[data-p="shuffle"]'),
    repeatBtn: desktopRoot.querySelector('[data-p="repeat"]'),
    repeatIcon: desktopRoot.querySelector('[data-p="repeat-icon"]'),
    elapsed: desktopRoot.querySelector('[data-p="elapsed"]'),
    total: desktopRoot.querySelector('[data-p="total"]'),
    scrubber: desktopRoot.querySelector('[data-p="scrubber"]'),
    fill: desktopRoot.querySelector('[data-p="fill"]'),
    knob: desktopRoot.querySelector('[data-p="knob"]'),
    mFill: mobileRoot.querySelector('[data-m="fill"]'),
    volSlider: desktopRoot.querySelector('[data-p="volume"]'),
    volIcon: desktopRoot.querySelector('[data-p="vol-icon"]'),
    queueBtn: desktopRoot.querySelector('[data-p="queue"]'),
  };

  function syncTrack(track) {
    const cover = track?.album?.cover || fallbackCover(track?.id || 'envy');
    els.thumb.src = cover;
    els.thumb.alt = track?.album?.title ? `${track.album.title} cover` : '';
    els.thumb.dataset.fallback = track?.id || 'envy';
    delete els.thumb.dataset.fellBack;

    els.mThumb.src = cover;
    els.mThumb.alt = els.thumb.alt;
    els.mThumb.dataset.fallback = track?.id || 'envy';
    delete els.mThumb.dataset.fellBack;

    els.title.textContent = track?.title || 'Select a track';
    els.mTitle.textContent = track?.title || 'Select a track';
    els.artist.textContent = track?.artist || 'Envy';
    els.mArtist.textContent = track?.artist || 'Envy';

    syncLike(track);
  }

  function syncLike(track) {
    const liked = track ? isLiked(track.id) : false;
    els.likeBtns.forEach((b) => b.setAttribute('aria-pressed', String(liked)));
    els.likeIcons.forEach((ic) => ic.classList.toggle('icon-fill', liked));
  }

  function syncState(st) {
    const iconName = st.loading ? 'hourglass_top' : st.playing ? 'pause' : 'play_arrow';
    els.playIcons.forEach((ic) => (ic.textContent = iconName));
    els.shuffleBtn.setAttribute('aria-pressed', String(st.shuffle));
    els.repeatBtn.setAttribute('aria-pressed', String(st.repeat !== 'off'));
    els.repeatIcon.textContent = st.repeat === 'one' ? 'repeat_one' : 'repeat';

    if (els.engineBadge) {
      if (st.engine === 'audio' && st.track?.previewUrl && st.playing) {
        els.engineBadge.textContent = 'PREVIEW';
        els.engineBadge.hidden = false;
      } else {
        els.engineBadge.hidden = true;
      }
    }

    const pct = Math.round((st.muted ? 0 : st.volume) * 100);
    els.volSlider.value = String(pct);
    els.volSlider.style.setProperty('--fill', `${pct}%`);
    els.volIcon.textContent = st.muted || st.volume === 0 ? 'volume_off' : st.volume < 0.45 ? 'volume_down' : 'volume_up';
  }

  let dragging = false;
  function syncTime({ current, duration }) {
    if (dragging) return;
    const pct = duration > 0 ? Math.min(100, (current / duration) * 100) : 0;
    els.elapsed.textContent = formatTime(current);
    els.total.textContent = formatTime(duration);
    els.fill.style.width = `${pct.toFixed(2)}%`;
    els.knob.style.left = `${pct.toFixed(2)}%`;
    els.mFill.style.width = `${pct.toFixed(2)}%`;
    els.scrubber.setAttribute('aria-valuenow', String(Math.round(pct)));
  }

  // Click delegation on both desktop & mobile bars
  [desktopRoot, mobileRoot].forEach((root) => {
    root.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-p]');
      if (!btn) return;
      const action = btn.dataset.p;
      if (action === 'play') player.toggle();
      else if (action === 'prev') player.prev();
      else if (action === 'next') player.next();
      else if (action === 'shuffle') player.setShuffle(!player.getState().shuffle);
      else if (action === 'repeat') player.cycleRepeat();
      else if (action === 'mute') player.toggleMute();
      else if (action === 'like') {
        const t = player.getState().track;
        if (t) toggleLike(t);
      } else if (action === 'lyrics') {
        onOpenLyrics?.();
      } else if (action === 'queue') {
        onOpenQueue?.();
      } else if (action === 'visualizer') {
        onOpenVisualizer?.();
      } else if (action === 'open-album') {
        const albumId = player.getState().track?.album?.id;
        if (albumId) onNavigateAlbum?.(albumId);
      }
    });
  });

  // Volume input
  els.volSlider.addEventListener('input', (e) => {
    const val = Number(e.target.value) / 100;
    player.setVolume(val);
  });

  // Interactive progress scrubber (pointer drag + keyboard)
  const scrubToClientX = (clientX) => {
    const rect = els.scrubber.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    const { duration } = player.getTime();
    els.fill.style.width = `${(ratio * 100).toFixed(2)}%`;
    els.knob.style.left = `${(ratio * 100).toFixed(2)}%`;
    els.elapsed.textContent = formatTime(ratio * duration);
    return ratio;
  };

  els.scrubber.addEventListener('pointerdown', (e) => {
    dragging = true;
    els.scrubber.classList.add('is-dragging');
    els.scrubber.setPointerCapture(e.pointerId);
    scrubToClientX(e.clientX);
  });
  els.scrubber.addEventListener('pointermove', (e) => {
    if (dragging) scrubToClientX(e.clientX);
  });
  els.scrubber.addEventListener('pointerup', (e) => {
    if (!dragging) return;
    dragging = false;
    els.scrubber.classList.remove('is-dragging');
    player.seekRatio(scrubToClientX(e.clientX));
  });
  els.scrubber.addEventListener('keydown', (e) => {
    const { current, duration } = player.getTime();
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      player.seek(Math.min(duration, current + 5));
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      player.seek(Math.max(0, current - 5));
    }
  });

  on('player:track', syncTrack);
  on('player:state', syncState);
  on('player:time', syncTime);
  on('liked', () => syncLike(player.getState().track));

  // Initial paint
  syncTrack(player.getState().track);
  syncState(player.getState());
  syncTime(player.getTime());

  return {
    setLyricsPressed(open) {
      els.lyricsBtns.forEach((b) => b?.setAttribute('aria-pressed', String(open)));
    },
    setQueuePressed(open) {
      els.queueBtn?.setAttribute('aria-pressed', String(open));
    },
  };
}
