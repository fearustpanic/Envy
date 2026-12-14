/** Small DOM + formatting helpers shared across views. */

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
/** Escape untrusted text (Spotify metadata) before interpolating into HTML. */
export const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

export function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) sec = 0;
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const formatMs = (ms) => formatTime((ms || 0) / 1000);
export const pad2 = (n) => String(n).padStart(2, '0');

export function debounce(fn, wait = 300) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), wait);
  };
}

export function formatCount(n) {
  if (!Number.isFinite(n)) return '';
  if (n >= 1e6) return `${(n / 1e6).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1).replace(/\.0$/, '')}K`;
  return String(n);
}

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Deterministic monochrome cover used when artwork is missing or fails to load. */
export function fallbackCover(seed = 'envy') {
  const h = hash(String(seed));
  const a = 12 + (h % 18);
  const b = 26 + ((h >> 5) % 30);
  const angle = h % 360;
  const rings = Array.from({ length: 5 }, (_, i) => {
    const r = 18 + i * 14 + ((h >> (i + 3)) % 6);
    return `<circle cx="100" cy="100" r="${r}" fill="none" stroke="rgba(255,255,255,${0.05 + i * 0.018})" stroke-width="1"/>`;
  }).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><defs><linearGradient id="g" gradientTransform="rotate(${angle} .5 .5)"><stop offset="0" stop-color="hsl(225 10% ${a}%)"/><stop offset="1" stop-color="hsl(225 8% ${b}%)"/></linearGradient></defs><rect width="200" height="200" fill="url(#g)"/>${rings}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** <img> markup with built-in fallback artwork. */
export function img(src, alt, cls, seed) {
  const safeSrc = src || fallbackCover(seed || alt);
  return `<img src="${esc(safeSrc)}" alt="${esc(alt)}" class="${cls}" loading="lazy" decoding="async" data-fallback="${esc(seed || alt)}" />`;
}

/** Swap broken images for generated artwork (capturing listener, set once). */
export function installImageFallback() {
  document.addEventListener(
    'error',
    (e) => {
      const el = e.target;
      if (el instanceof HTMLImageElement && el.dataset.fallback !== undefined && !el.dataset.fellBack) {
        el.dataset.fellBack = '1';
        el.src = fallbackCover(el.dataset.fallback);
      }
    },
    true,
  );
}

export function icon(name, cls = 'text-title-sm', fill = false) {
  return `<span class="material-symbols-outlined ${cls}${fill ? ' icon-fill' : ''}" aria-hidden="true">${name}</span>`;
}

export function toast(message, { icon: ic = 'info', timeout = 3200 } = {}) {
  const root = document.getElementById('toasts');
  if (!root) return;
  const el = document.createElement('div');
  el.className =
    'pointer-events-auto view-enter flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded-full bg-surface-container-high/95 backdrop-blur-xl border border-outline-variant text-on-surface font-label text-label-md shadow-lg';
  el.innerHTML = `${icon(ic)}<span>${esc(message)}</span>`;
  root.appendChild(el);
  setTimeout(() => {
    el.style.transition = 'opacity 200ms ease-out';
    el.style.opacity = '0';
    setTimeout(() => el.remove(), 220);
  }, timeout);
}

export const isDark = () => document.documentElement.classList.contains('dark');

export const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
