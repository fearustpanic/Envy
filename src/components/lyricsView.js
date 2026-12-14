/**
 * Full-screen Spotify-style Lyrics View, opened from the player bar lyrics button.
 */
import * as player from '../lib/player.js';
import { on } from '../lib/store.js';
import { esc, fallbackCover, icon } from '../lib/utils.js';
import { mountLyricsPanel } from './lyricsPanel.js';

export function mountLyricsView({ onToggle } = {}) {
  const root = document.getElementById('lyrics-root');
  let open = false;
  let cleanup = null;

  function header(t) {
    return `
      ${
        t
          ? `<img src="${esc(t.album?.cover || fallbackCover(t.id))}" alt="" class="w-12 h-12 rounded-sm object-cover border border-outline-variant shrink-0" data-fallback="${esc(t.id)}" />`
          : ''
      }
      <div class="flex flex-col min-w-0">
        <span class="font-title text-title-sm text-on-surface truncate">${esc(t?.title || 'Nothing playing')}</span>
        <span class="font-body text-body-md text-on-surface-variant truncate">${esc(t?.artist || 'Envy')}</span>
      </div>`;
  }

  function render() {
    cleanup?.();
    cleanup = null;
    if (!open) {
      root.innerHTML = '';
      document.body.style.overflow = '';
      return;
    }
    const t = player.getState().track;
    document.body.style.overflow = 'hidden';
    root.innerHTML = `
      <section aria-label="Lyrics" class="fixed inset-x-0 top-0 bottom-[132px] md:bottom-[104px] z-40 bg-background/95 backdrop-blur-2xl flex flex-col view-enter">
        <div class="w-full max-w-3xl mx-auto flex items-center justify-between gap-gutter-md px-gutter-md md:px-page-margin py-gutter-md border-b border-outline-variant">
          <div data-lv="head" class="flex items-center gap-gutter-md min-w-0">${header(t)}</div>
          <div class="flex items-center gap-gutter-sm shrink-0">
            <span data-lv="status" class="mono uppercase hidden sm:inline"></span>
            <button type="button" data-lv="close" class="btn-icon" aria-label="Close lyrics">${icon('close')}</button>
          </div>
        </div>
        <div data-lv="scroller" class="relative flex-1 overflow-y-auto no-scrollbar w-full max-w-3xl mx-auto px-gutter-md md:px-page-margin"></div>
        <p class="w-full max-w-3xl mx-auto px-gutter-md md:px-page-margin py-gutter-sm mono">TAP A LINE TO JUMP THERE • LYRICS BY LRCLIB</p>
      </section>`;

    const statusEl = root.querySelector('[data-lv="status"]');
    const headEl = root.querySelector('[data-lv="head"]');
    const offPanel = mountLyricsPanel(root.querySelector('[data-lv="scroller"]'), {
      size: 'lg',
      onStatus: (s) => (statusEl.textContent = s === 'SYNCED' ? 'SYNCED LYRICS' : s),
    });
    const offTrack = on('player:track', (tr) => (headEl.innerHTML = header(tr)));
    root.querySelector('[data-lv="close"]').addEventListener('click', close);
    cleanup = () => {
      offPanel();
      offTrack();
    };
  }

  function set(v) {
    if (open === v) return;
    open = v;
    render();
    onToggle?.(open);
  }
  const close = () => set(false);

  return { toggle: () => set(!open), close, isOpen: () => open };
}
