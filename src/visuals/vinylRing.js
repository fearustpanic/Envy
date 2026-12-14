/**
 * Circular audio-reactive waveform ring around the spinning vinyl on Album Detail.
 * Returns a cleanup function so switching views never leaks a p5 canvas.
 */
import p5 from 'p5';
import { getLevels } from '../lib/player.js';
import { isDark, prefersReducedMotion } from '../lib/utils.js';

export function mountVinylRing(hostEl) {
  if (!hostEl) return () => {};

  const inst = new p5((p) => {
    let phase = 0;

    const getSize = () => {
      const rect = hostEl.getBoundingClientRect();
      const s = Math.max(180, Math.round(Math.min(rect.width || 320, rect.height || 320)));
      return s;
    };

    p.setup = () => {
      const size = getSize();
      const cnv = p.createCanvas(size, size);
      cnv.parent(hostEl);
      p.pixelDensity(Math.min(window.devicePixelRatio || 1, 2));
      if (prefersReducedMotion()) p.frameRate(15);
    };

    p.windowResized = () => {
      if (!hostEl.isConnected) return;
      const size = getSize();
      if (size !== p.width) p.resizeCanvas(size, size);
    };

    p.draw = () => {
      p.clear();
      const dark = isDark();
      const primaryRGB = dark ? [46, 230, 166] : [13, 148, 136];
      const subRGB = dark ? [139, 92, 246] : [99, 102, 241];

      const lvl = getLevels();
      const playing = lvl.playing;
      phase += playing ? 0.025 + lvl.mid * 0.03 : 0.008;

      const baseR = p.width * 0.425;
      const bins = lvl.spectrum;
      const nBins = bins.length;

      p.translate(p.width / 2, p.height / 2);

      // Outer reactive aurora spectrum ring
      p.noFill();
      p.stroke(primaryRGB[0], primaryRGB[1], primaryRGB[2], playing ? 120 + lvl.energy * 90 : 42);
      p.strokeWeight(1.3);
      p.beginShape();
      const steps = 96;
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * p.TWO_PI;
        // Mirror spectrum around the circle for balanced vinyl symmetry
        const binIdx = Math.floor((Math.abs((i % (steps / 2)) - steps / 4) / (steps / 4)) * (nBins * 0.65));
        const spec = playing ? bins[Math.min(nBins - 1, binIdx)] : 0;
        const n = p.noise(Math.cos(a) * 1.4 + 2, Math.sin(a) * 1.4 + 2, phase);
        const amp = playing ? 10 + lvl.bass * 18 : 4;
        const r = baseR + (n - 0.5) * amp * 1.5 + spec * (p.width * 0.075) + Math.sin(a * 6 + phase * 2) * (playing ? 2.5 : 0.8);
        p.vertex(Math.cos(a) * r, Math.sin(a) * r);
      }
      p.endShape(p.CLOSE);

      // Secondary harmonic halo
      p.stroke(subRGB[0], subRGB[1], subRGB[2], playing ? 55 + lvl.treble * 50 : 20);
      p.strokeWeight(0.85);
      p.beginShape();
      for (let i = 0; i < 72; i++) {
        const a = (i / 72) * p.TWO_PI;
        const n = p.noise(Math.cos(a) * 2 + 5, Math.sin(a) * 2 + 5, phase * 1.25);
        const r = baseR + 7 + (n - 0.5) * (playing ? 14 + lvl.mid * 16 : 4);
        p.vertex(Math.cos(a) * r, Math.sin(a) * r);
      }
      p.endShape(p.CLOSE);
    };
  });

  return () => {
    try {
      inst.remove();
    } catch {
      /* already removed */
    }
  };
}
