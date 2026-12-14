/**
 * Fullscreen Centered Lyrics Card — Spotify-inspired minimalist share card
 * with adaptive album-cover backdrop, subtle p5.js ambient motion behind it,
 * kinetic synced typography (LRCLIB), click-to-seek, and idle-fading controls.
 */
import { sampleCoverColors } from '../lib/colorSampler.js';
import { activeIndex, getLyrics } from '../lib/lyrics.js';
import * as player from '../lib/player.js';
import { on } from '../lib/store.js';
import { esc, fallbackCover, formatTime, icon } from '../lib/utils.js';

export function mountFullscreenVisualizer() {
  const root = document.getElementById('visualizer-root');
  if (!root) return { open: () => {}, close: () => {}, toggle: () => {}, isOpen: () => false };

  let open = false;
  let lines = null;
  let activeLineIdx = -2;
  let reqId = 0;
  let userScrollUntil = 0;
  let idleTimer = null;

  function resetIdle() {
    const bar = document.getElementById('fs-controls');
    if (bar) bar.classList.remove('fs-controls-idle');
    clearTimeout(idleTimer);
    if (open) {
      idleTimer = setTimeout(() => {
        const el = document.getElementById('fs-controls');
        if (el && player.getState().playing) el.classList.add('fs-controls-idle');
      }, 3000);
    }
  }

  async function applyBackdropColor(track) {
    const overlay = document.getElementById('fs-vis-overlay');
    const card = document.getElementById('fs-lyrics-card');
    if (!overlay || !card) return;
    const palette = await sampleCoverColors(track?.album?.cover);
    if (!open || !overlay.isConnected) return;
    overlay.style.backgroundColor = palette.bg;
    card.style.backgroundColor = palette.card;
  }

  function syncActiveLine(force = false) {
    if (!open || !lines?.length) return;
    const scroller = document.getElementById('fs-lyrics-scroller');
    if (!scroller) return;

    const idx = activeIndex(lines, player.getTime().current);
    if (idx === activeLineIdx && !force) return;
    activeLineIdx = idx;

    const els = scroller.querySelectorAll('[data-fs-lyric]');
    els.forEach((el, i) => {
      el.classList.remove('is-past', 'is-active', 'is-next', 'is-far');
      if (i === idx) el.classList.add('is-active');
      else if (i < idx) el.classList.add('is-past');
      else if (i === idx + 1) el.classList.add('is-next');
      else el.classList.add('is-far');
      el.setAttribute('aria-current', i === idx ? 'true' : 'false');
    });

    if (Date.now() < userScrollUntil) return;
    const target = els[Math.max(0, idx)];
    if (target) {
      const top = target.offsetTop - scroller.clientHeight * 0.36 + target.clientHeight / 2;
      scroller.scrollTo({ top: Math.max(0, top), behavior: force ? 'auto' : 'smooth' });
    }
  }

  async function loadLyrics(track) {
    const scroller = document.getElementById('fs-lyrics-scroller');
    if (!scroller) return;
    lines = null;
    activeLineIdx = -2;
    const id = ++reqId;

    if (!track) {
      scroller.innerHTML = `<p class="font-display text-[22px] sm:text-[26px] font-bold text-white/60 leading-snug">Play a track to see synced lyrics.</p>`;
      return;
    }

    scroller.innerHTML = `<p class="font-display text-[20px] font-semibold text-white/45">Loading lyrics…</p>`;
    const data = await getLyrics(track);
    if (id !== reqId || !open) return;

    if (data.synced?.length) {
      lines = data.synced;
      scroller.innerHTML = `<div class="flex flex-col gap-4 py-12">${lines
        .map(
          (l, i) =>
            `<button type="button" data-fs-lyric="${i}" class="kinetic-line is-far text-left font-display text-[24px] sm:text-[30px] font-bold tracking-tight leading-[1.22] text-white cursor-pointer">${
              esc(l.text) || '♪'
            }</button>`,
        )
        .join('')}</div>`;
      syncActiveLine(true);
    } else if (data.plain) {
      scroller.innerHTML = `<div class="flex flex-col gap-3 py-4">${data.plain
        .split(/\r?\n/)
        .map((l) => `<p class="font-display text-[20px] sm:text-[24px] font-bold tracking-tight leading-[1.3] text-white/90">${esc(l) || '&nbsp;'}</p>`)
        .join('')}</div>`;
    } else if (data.instrumental) {
      scroller.innerHTML = `<p class="font-display text-[22px] sm:text-[26px] font-bold text-white/60">Instrumental track</p>`;
    } else {
      scroller.innerHTML = `<p class="font-display text-[22px] sm:text-[26px] font-bold text-white/60">Lyrics not available for this track.</p>`;
    }
  }

  function render() {
    clearTimeout(idleTimer);
    if (!open) {
      root.innerHTML = '';
      document.body.style.overflow = '';
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      return;
    }

    const st = player.getState();
    const track = st.track;
    document.body.style.overflow = 'hidden';

    root.innerHTML = `
      <div id="fs-vis-overlay" class="fixed inset-0 z-50 flex flex-col items-center justify-between px-gutter-md sm:px-gutter-xl py-gutter-lg transition-colors duration-700 ease-out view-enter" style="background-color: rgb(22, 26, 33);">
        <!-- Subtle top-right close for quick exit -->
        <div class="w-full max-w-3xl flex items-center justify-end gap-2">
          <button type="button" data-fv="native-fs" aria-label="Toggle browser fullscreen" class="inline-flex items-center justify-center w-9 h-9 rounded-full text-white/70 hover:text-white hover:bg-white/10 transition-colors" title="Browser Fullscreen">
            ${icon('open_in_full', 'text-[18px]')}
          </button>
          <button type="button" data-fv="close" aria-label="Exit fullscreen" class="inline-flex items-center justify-center w-9 h-9 rounded-full text-white/70 hover:text-white hover:bg-white/10 transition-colors" title="Close (Esc)">
            ${icon('close', 'text-[20px]')}
          </button>
        </div>

        <!-- Centered Editorial Lyrics Card -->
        <article id="fs-lyrics-card" class="w-full max-w-[540px] rounded-[16px] border border-white/10 p-6 sm:p-8 flex flex-col justify-between gap-6 shadow-2xl transition-colors duration-700 ease-out" style="background-color: rgb(34, 41, 52);">
          <!-- Top Row: Square Album Cover + Bold Title & Artist -->
          <div class="flex items-center gap-4">
            <img id="fs-cover" src="${esc(track?.album?.cover || fallbackCover(track?.id || 'envy'))}" alt="" width="56" height="56" class="w-14 h-14 rounded-[4px] object-cover shrink-0 border border-white/10" data-fallback="${esc(track?.id || 'envy')}" />
            <div class="flex flex-col min-w-0">
              <h2 id="fs-title" class="font-display text-[17px] sm:text-[18px] font-bold text-white leading-tight truncate">${esc(track?.title || 'Envy')}</h2>
              <p id="fs-artist" class="font-body text-[14px] text-white/70 truncate mt-0.5">${esc(track?.artist || 'Select a track')}</p>
            </div>
          </div>

          <!-- Center Focal Area: Animated Kinetic Synced Lyrics -->
          <div id="fs-lyrics-scroller" class="relative h-[260px] sm:h-[310px] overflow-y-auto no-scrollbar [mask-image:linear-gradient(to_bottom,transparent,black_14%,black_84%,transparent)]"></div>

          <!-- Bottom-Left Branding: Minimalist Envy Icon + Wordmark -->
          <div class="flex items-center justify-between pt-2">
            <div class="inline-flex items-center gap-2 text-white/90">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" class="shrink-0">
                <rect x="2" y="9" width="2" height="6" rx="1" fill="currentColor" />
                <rect x="7" y="5" width="2" height="14" rx="1" fill="currentColor" />
                <rect x="12" y="2" width="2" height="20" rx="1" fill="currentColor" />
                <rect x="17" y="6" width="2" height="12" rx="1" fill="currentColor" />
                <rect x="21" y="10" width="2" height="4" rx="1" fill="currentColor" />
              </svg>
              <span class="font-headline text-[14px] font-bold tracking-wide">Envy</span>
            </div>
          </div>
        </article>

        <!-- Minimal Floating Bottom Controls (fades softly when idle) -->
        <div id="fs-controls" class="w-full max-w-[540px] flex flex-col gap-2 transition-opacity duration-500">
          <div class="flex items-center gap-3">
            <span id="fs-elapsed" class="font-mono text-[11px] tabular-nums text-white/60 w-10 text-right">00:00</span>
            <div id="fs-scrubber" class="scrubber flex-1" role="slider" aria-label="Playback progress" tabindex="0">
              <div class="scrubber-track bg-white/20">
                <div id="fs-fill" class="h-full rounded-full bg-white" style="width: 0%;"></div>
              </div>
            </div>
            <span id="fs-total" class="font-mono text-[11px] tabular-nums text-white/60 w-10">00:00</span>
          </div>

          <div class="flex items-center justify-center gap-5">
            <button type="button" data-fv="prev" aria-label="Previous track" class="inline-flex items-center justify-center w-9 h-9 rounded-full text-white/75 hover:text-white transition-colors">
              ${icon('skip_previous', 'text-[24px]')}
            </button>
            <button type="button" data-fv="play" aria-label="Play or pause" class="inline-flex items-center justify-center w-11 h-11 rounded-full bg-white text-obsidian hover:opacity-90 active:scale-95 transition">
              <span id="fs-play-icon" class="material-symbols-outlined text-[24px] icon-fill" aria-hidden="true">${st.playing ? 'pause' : 'play_arrow'}</span>
            </button>
            <button type="button" data-fv="next" aria-label="Next track" class="inline-flex items-center justify-center w-9 h-9 rounded-full text-white/75 hover:text-white transition-colors">
              ${icon('skip_next', 'text-[24px]')}
            </button>
          </div>
        </div>
      </div>
    `;

    const scroller = document.getElementById('fs-lyrics-scroller');
    const pauseAuto = () => (userScrollUntil = Date.now() + 2500);
    scroller?.addEventListener('wheel', pauseAuto, { passive: true });
    scroller?.addEventListener('touchmove', pauseAuto, { passive: true });

    const overlay = document.getElementById('fs-vis-overlay');
    overlay?.addEventListener('pointermove', resetIdle, { passive: true });
    overlay?.addEventListener('pointerdown', resetIdle, { passive: true });

    syncTime(player.getTime());
    applyBackdropColor(track);
    loadLyrics(track);
    resetIdle();
  }

  function syncTrack(track) {
    if (!open || !track) return;
    const t = document.getElementById('fs-title');
    const a = document.getElementById('fs-artist');
    const imgEl = document.getElementById('fs-cover');
    if (t) t.textContent = track.title;
    if (a) a.textContent = track.artist;
    if (imgEl) {
      imgEl.src = track.album?.cover || fallbackCover(track.id);
      delete imgEl.dataset.fellBack;
    }
    applyBackdropColor(track);
    loadLyrics(track);
  }

  function syncState(st) {
    if (!open) return;
    const ic = document.getElementById('fs-play-icon');
    if (ic) ic.textContent = st.loading ? 'hourglass_top' : st.playing ? 'pause' : 'play_arrow';
    resetIdle();
  }

  function syncTime({ current, duration }) {
    if (!open) return;
    const el = document.getElementById('fs-elapsed');
    const tot = document.getElementById('fs-total');
    const fill = document.getElementById('fs-fill');
    if (el) el.textContent = formatTime(current);
    if (tot) tot.textContent = formatTime(duration);
    if (fill) fill.style.width = `${duration > 0 ? Math.min(100, (current / duration) * 100).toFixed(2) : 0}%`;
    syncActiveLine();
  }

  root.addEventListener('click', (e) => {
    const lyricBtn = e.target.closest('[data-fs-lyric]');
    if (lyricBtn && lines) {
      const line = lines[Number(lyricBtn.dataset.fsLyric)];
      if (line) {
        userScrollUntil = 0;
        player.seek(line.time);
        if (!player.getState().playing) player.play();
        activeLineIdx = -2;
        syncActiveLine();
      }
      return;
    }

    const scrub = e.target.closest('#fs-scrubber');
    if (scrub) {
      const rect = scrub.getBoundingClientRect();
      player.seekRatio(Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width))));
      return;
    }

    const btn = e.target.closest('[data-fv]');
    if (!btn) return;
    const action = btn.dataset.fv;
    if (action === 'close') close();
    else if (action === 'play') player.toggle();
    else if (action === 'prev') player.prev();
    else if (action === 'next') player.next();
    else if (action === 'native-fs') {
      const el = document.getElementById('fs-vis-overlay');
      if (!document.fullscreenElement && el?.requestFullscreen) {
        el.requestFullscreen().catch(() => {});
      } else if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
    }
  });

  on('player:track', syncTrack);
  on('player:state', syncState);
  on('player:time', syncTime);

  function openVis() {
    if (open) return;
    open = true;
    render();
  }

  function close() {
    if (!open) return;
    open = false;
    render();
  }

  return {
    open: openVis,
    close,
    toggle: () => (open ? close() : openVis()),
    isOpen: () => open,
  };
}
