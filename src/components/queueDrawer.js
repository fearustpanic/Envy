/**
 * Slide-over Queue & Recently Played drawer.
 */
import * as player from '../lib/player.js';
import { getRecent, on } from '../lib/store.js';
import { esc, formatMs, icon, img } from '../lib/utils.js';

export function mountQueueDrawer({ onToggle }) {
  const root = document.getElementById('queue-root');
  if (!root) return { toggle: () => {}, close: () => {}, isOpen: () => false };

  let open = false;
  let tab = 'queue'; // 'queue' | 'recent'

  function render() {
    if (!open) {
      root.innerHTML = '';
      return;
    }

    const { current, upcoming } = player.getQueue();
    const recent = getRecent();

    root.innerHTML = `
      <div class="fixed inset-0 z-40 flex justify-end">
        <div data-q="backdrop" class="absolute inset-0 bg-obsidian/60 backdrop-blur-sm"></div>
        <aside aria-label="Playback Queue" class="relative z-10 w-full max-w-md h-full bg-surface-container-low/95 backdrop-blur-2xl border-l border-outline-variant flex flex-col view-enter">
          <div class="flex items-center justify-between px-gutter-lg py-gutter-md border-b border-outline-variant">
            <div class="flex items-center gap-gutter-sm">
              <button type="button" data-q="tab" data-tab="queue" class="chip" aria-pressed="${tab === 'queue'}">Queue</button>
              <button type="button" data-q="tab" data-tab="recent" class="chip" aria-pressed="${tab === 'recent'}">Recently Played</button>
            </div>
            <button type="button" data-q="close" aria-label="Close queue" class="btn-icon">
              ${icon('close')}
            </button>
          </div>

          <div class="flex-1 overflow-y-auto no-scrollbar p-gutter-lg flex flex-col gap-gutter-lg">
            ${
              tab === 'queue'
                ? `
              ${
                current
                  ? `
                <section class="flex flex-col gap-gutter-sm">
                  <span class="mono uppercase">NOW PLAYING</span>
                  <div class="flex items-center gap-gutter-md p-gutter-sm rounded-md bg-surface-container-high border border-outline-variant">
                    ${img(current.album?.cover, current.title, 'w-11 h-11 rounded-sm object-cover shrink-0 border border-outline-variant', current.id)}
                    <div class="flex flex-col min-w-0 flex-1">
                      <span class="font-title text-title-sm text-on-surface truncate">${esc(current.title)}</span>
                      <span class="font-body text-body-md text-on-surface-variant truncate">${esc(current.artist)}</span>
                    </div>
                    <span class="mono shrink-0">${formatMs(current.durationMs)}</span>
                  </div>
                </section>`
                  : ''
              }

              <section class="flex flex-col gap-gutter-sm">
                <div class="flex items-center justify-between">
                  <span class="mono uppercase">UP NEXT</span>
                  <span class="mono">${upcoming.length} TRACKS</span>
                </div>
                ${
                  upcoming.length
                    ? `<ul class="flex flex-col gap-1">
                        ${upcoming
                          .map(
                            ({ track, queueIndex }) => `
                          <li class="flex items-center gap-gutter-sm px-gutter-sm py-gutter-xs rounded-sm hover:bg-surface-container transition-colors group">
                            <button type="button" data-q="jump" data-idx="${queueIndex}" class="flex items-center gap-gutter-sm min-w-0 flex-1 text-left">
                              ${img(track.album?.cover, track.title, 'w-9 h-9 rounded-sm object-cover shrink-0 border border-outline-variant', track.id)}
                              <div class="flex flex-col min-w-0">
                                <span class="font-title text-title-sm text-on-surface truncate">${esc(track.title)}</span>
                                <span class="font-body text-body-md text-on-surface-variant truncate">${esc(track.artist)}</span>
                              </div>
                            </button>
                            <span class="mono shrink-0">${formatMs(track.durationMs)}</span>
                            <button type="button" data-q="remove" data-idx="${queueIndex}" aria-label="Remove ${esc(track.title)} from queue" class="btn-ghost opacity-70 hover:opacity-100">
                              ${icon('close')}
                            </button>
                          </li>`,
                          )
                          .join('')}
                      </ul>`
                    : `<p class="font-body text-body-md text-on-surface-variant py-gutter-lg text-center">No tracks queued next.</p>`
                }
              </section>`
                : `
              <section class="flex flex-col gap-gutter-sm">
                <div class="flex items-center justify-between">
                  <span class="mono uppercase">HISTORY</span>
                  <span class="mono">${recent.length} TRACKS</span>
                </div>
                ${
                  recent.length
                    ? `<ul class="flex flex-col gap-1">
                        ${recent
                          .map(
                            (t, i) => `
                          <li>
                            <button type="button" data-q="play-recent" data-idx="${i}" class="w-full flex items-center gap-gutter-sm px-gutter-sm py-gutter-xs rounded-sm hover:bg-surface-container transition-colors text-left">
                              ${img(t.album?.cover, t.title, 'w-9 h-9 rounded-sm object-cover shrink-0 border border-outline-variant', t.id)}
                              <div class="flex flex-col min-w-0 flex-1">
                                <span class="font-title text-title-sm text-on-surface truncate">${esc(t.title)}</span>
                                <span class="font-body text-body-md text-on-surface-variant truncate">${esc(t.artist)}</span>
                              </div>
                              <span class="mono shrink-0">${formatMs(t.durationMs)}</span>
                            </button>
                          </li>`,
                          )
                          .join('')}
                      </ul>`
                    : `<p class="font-body text-body-md text-on-surface-variant py-gutter-lg text-center">Tracks you play will appear here.</p>`
                }
              </section>`
            }
          </div>
        </aside>
      </div>
    `;
  }

  root.addEventListener('click', (e) => {
    const el = e.target.closest('[data-q]');
    if (!el) return;
    const action = el.dataset.q;
    if (action === 'backdrop' || action === 'close') close();
    else if (action === 'tab') {
      tab = el.dataset.tab;
      render();
    } else if (action === 'jump') {
      player.jumpTo(Number(el.dataset.idx));
    } else if (action === 'remove') {
      player.removeFromQueue(Number(el.dataset.idx));
    } else if (action === 'play-recent') {
      const list = getRecent();
      const idx = Number(el.dataset.idx);
      if (list[idx]) player.playList(list, idx);
    }
  });

  function setOpen(next) {
    open = next;
    render();
    onToggle?.(open);
  }

  const close = () => setOpen(false);
  const toggle = () => setOpen(!open);

  on('player:queue', () => open && render());
  on('player:track', () => open && render());
  on('recent', () => open && tab === 'recent' && render());

  return { toggle, close, isOpen: () => open };
}
