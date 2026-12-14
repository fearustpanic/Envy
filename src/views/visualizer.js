/**
 * Visualizer View (#/visualizer) — clean showcase for the single global
 * Night Aurora Particle Lattice p5.js background.
 * No duplicate Play/Pause or Fullscreen controls (handled by bottom bar & top navbar).
 */
import * as player from '../lib/player.js';
import { on } from '../lib/store.js';
import { esc } from '../lib/utils.js';

export function renderVisualizerView(container) {
  const st = player.getState();
  const track = st.track;

  container.innerHTML = `
    <div class="view-enter relative flex-1 flex flex-col items-center justify-center text-center px-gutter-md py-gutter-xl min-h-[480px] pointer-events-none select-none">
      <h1 id="vv-title" class="font-display text-display-lg-mobile md:text-display-lg text-on-surface text-balance max-w-2xl">${esc(track?.title || 'Envy')}</h1>
      <p id="vv-artist" class="font-body text-body-md text-on-surface-variant mt-gutter-sm">${esc(
        track ? `${track.artist}${track.album?.title ? ` · ${track.album.title}` : ''}` : 'Play a track from the bar below',
      )}</p>
    </div>
  `;

  const sync = () => {
    const t = player.getState().track;
    const titleEl = container.querySelector('#vv-title');
    const artistEl = container.querySelector('#vv-artist');
    if (titleEl && t) titleEl.textContent = t.title;
    if (artistEl && t) artistEl.textContent = `${t.artist}${t.album?.title ? ` · ${t.album.title}` : ''}`;
  };

  const offTrack = on('player:track', sync);
  return () => offTrack();
}
