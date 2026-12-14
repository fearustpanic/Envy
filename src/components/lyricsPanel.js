/**
 * Reusable synced-lyrics panel: loads LRCLIB lyrics for the current track,
 * highlights the active line, auto-centres it, and seeks on click (Memorize Mode).
 */
import { activeIndex, getLyrics } from '../lib/lyrics.js';
import * as player from '../lib/player.js';
import { on } from '../lib/store.js';
import { esc } from '../lib/utils.js';

const SIZES = {
  lg: {
    line: 'font-display text-headline-md md:text-[34px] md:leading-[42px] font-bold tracking-tight',
    gap: 'gap-gutter-lg',
    pad: 'py-[40vh]',
  },
  sm: {
    line: 'font-title text-title-sm',
    gap: 'gap-gutter-sm',
    pad: 'py-gutter-xl',
  },
};

/**
 * @param {HTMLElement} scroller element with fixed height + overflow-y-auto
 * @param {{ size?: 'lg'|'sm', onStatus?: (s: string) => void, albumId?: string }} opts
 *   albumId: when set, the panel only follows tracks from that album.
 */
export function mountLyricsPanel(scroller, { size = 'sm', onStatus, albumId } = {}) {
  const sz = SIZES[size];
  let track = null;
  let lines = null; // synced lines
  let current = -2;
  let reqId = 0;
  let userScrollUntil = 0;

  const status = (s) => onStatus?.(s);

  function message(text) {
    scroller.innerHTML = `<p class="py-gutter-xl font-body text-body-md text-on-surface-variant">${esc(text)}</p>`;
  }

  function renderSynced() {
    scroller.innerHTML = `<div class="flex flex-col ${sz.gap} ${sz.pad}">${lines
      .map(
        (l, i) =>
          `<button type="button" data-lyric-i="${i}" class="lyric-line text-left ${sz.line} text-on-surface-variant/50 hover:text-on-surface-variant transition-colors duration-carousel-shift">${
            esc(l.text) || '♪'
          }</button>`,
      )
      .join('')}</div>`;
    current = -2;
    sync(true);
  }

  function renderPlain(text) {
    scroller.innerHTML = `<div class="flex flex-col ${sz.gap} py-gutter-md">${text
      .split(/\r?\n/)
      .map((l) => `<p class="${sz.line} text-on-surface">${esc(l) || '&nbsp;'}</p>`)
      .join('')}</div>`;
  }

  function sync(force = false) {
    if (!lines) return;
    const st = player.getState();
    if (st.track?.id !== track?.id) return;
    const idx = activeIndex(lines, player.getTime().current);
    if (idx === current && !force) return;
    const els = scroller.querySelectorAll('[data-lyric-i]');
    els.forEach((el, i) => {
      const active = i === idx;
      el.classList.toggle('text-on-surface', active);
      el.classList.toggle('text-on-surface-variant/50', !active && i > idx);
      el.classList.toggle('text-on-surface-variant/80', !active && i < idx);
      el.setAttribute('aria-current', active ? 'true' : 'false');
    });
    current = idx;
    if (Date.now() < userScrollUntil) return;
    const el = els[Math.max(0, idx)];
    if (el) {
      const top = el.offsetTop - scroller.clientHeight / 2 + el.clientHeight / 2;
      scroller.scrollTo({ top: Math.max(0, top), behavior: force ? 'auto' : 'smooth' });
    }
  }

  async function load(t) {
    track = t;
    lines = null;
    const id = ++reqId;
    if (!t) {
      status('');
      return message('Play a track to see its lyrics.');
    }
    status('LOADING');
    message('Loading lyrics…');
    const data = await getLyrics(t);
    if (id !== reqId) return;
    if (data.synced?.length) {
      lines = data.synced;
      status('SYNCED');
      renderSynced();
    } else if (data.plain) {
      status('UNSYNCED');
      renderPlain(data.plain);
    } else if (data.instrumental) {
      status('');
      message('Instrumental track: no lyrics.');
    } else {
      status('');
      message('Lyrics not available for this track.');
    }
  }

  function follow(t) {
    if (albumId && t?.album?.id !== albumId) {
      if (track) return; // keep showing the last album track
      return load(null);
    }
    if (t?.id !== track?.id) load(t);
  }

  scroller.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-lyric-i]');
    if (!btn || !lines) return;
    const line = lines[Number(btn.dataset.lyricI)];
    if (!line) return;
    userScrollUntil = 0;
    if (player.getState().track?.id !== track?.id) return;
    player.seek(line.time);
    if (!player.getState().playing) player.play();
    current = -2;
    sync();
  });

  const pauseAuto = () => (userScrollUntil = Date.now() + 2500);
  scroller.addEventListener('wheel', pauseAuto, { passive: true });
  scroller.addEventListener('touchmove', pauseAuto, { passive: true });

  const offs = [
    on('player:track', follow),
    on('player:time', () => sync()),
  ];

  follow(player.getState().track);

  return () => offs.forEach((off) => off());
}
