/**
 * Lightweight canvas color sampler for adaptive Fullscreen Lyrics Card backdrops.
 * Extracts a muted, high-contrast-safe dominant color from an album cover URL
 * so crisp white (#FFFFFF) typography always remains readable.
 */

const cache = new Map();
const FALLBACK = { bg: 'rgba(22, 26, 33, 0.9)', card: 'rgb(34, 41, 52)' };

function rgbToHsl(r, g, b) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
  }
  return [h * 360, s * 100, l * 100];
}

function hslToRgb(h, s, l) {
  h /= 360;
  s /= 100;
  l /= 100;
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const hue2rgb = (p, q, t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
    Math.round(hue2rgb(p, q, h) * 255),
    Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
  ];
}

/**
 * Sample a muted palette `{ bg, card }` from `imageUrl`.
 * Clamps saturation and lightness so white text has strong contrast (>= 7:1).
 */
export function sampleCoverColors(imageUrl) {
  if (!imageUrl || imageUrl.startsWith('data:')) return Promise.resolve(FALLBACK);
  if (cache.has(imageUrl)) return Promise.resolve(cache.get(imageUrl));

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';

    img.onload = () => {
      try {
        const size = 16;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);

        let rSum = 0;
        let gSum = 0;
        let bSum = 0;
        let weightSum = 0;

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const [, s, l] = rgbToHsl(r, g, b);
          // Skip extreme blacks/whites; prefer mid-tone chromatic pixels
          if (l < 8 || l > 92) continue;
          const weight = 0.35 + (s / 100) * 1.4;
          rSum += r * weight;
          gSum += g * weight;
          bSum += b * weight;
          weightSum += weight;
        }

        if (weightSum < 1) {
          cache.set(imageUrl, FALLBACK);
          return resolve(FALLBACK);
        }

        const [h, s] = rgbToHsl(rSum / weightSum, gSum / weightSum, bSum / weightSum);
        const mutedS = Math.min(42, Math.max(14, s * 0.65));
        const bgRgb = hslToRgb(h, mutedS * 0.85, 13);
        const cardRgb = hslToRgb(h, mutedS, 22);
        const palette = {
          bg: `rgba(${bgRgb[0]}, ${bgRgb[1]}, ${bgRgb[2]}, 0.88)`,
          card: `rgb(${cardRgb[0]}, ${cardRgb[1]}, ${cardRgb[2]})`,
        };
        cache.set(imageUrl, palette);
        resolve(palette);
      } catch {
        cache.set(imageUrl, FALLBACK);
        resolve(FALLBACK);
      }
    };

    img.onerror = () => {
      cache.set(imageUrl, FALLBACK);
      resolve(FALLBACK);
    };

    img.src = imageUrl;
  });
}
