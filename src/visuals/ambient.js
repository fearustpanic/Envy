/**
 * Single persistent global p5.js background: Night Aurora Particle Lattice.
 * Runs continuously across Discover, Search, Album Detail, Library, Visualizer,
 * and Fullscreen, reacting smoothly to playback levels and pointer movement.
 */
import p5 from 'p5';
import { getLevels } from '../lib/player.js';
import { isDark, prefersReducedMotion } from '../lib/utils.js';

let instance = null;

// Aurora color stops (RGB): teal -> cyan -> violet -> magenta
const AURORA_DARK = [
  [46, 230, 166],
  [56, 189, 248],
  [139, 92, 246],
  [232, 121, 249],
];
const AURORA_LIGHT = [
  [13, 148, 136],
  [2, 132, 199],
  [99, 102, 241],
  [192, 38, 211],
];

function sampleAurora(t, dark) {
  const stops = dark ? AURORA_DARK : AURORA_LIGHT;
  const wrapped = ((t % 1) + 1) % 1;
  const scaled = wrapped * stops.length;
  const i0 = Math.floor(scaled) % stops.length;
  const i1 = (i0 + 1) % stops.length;
  const f = scaled - Math.floor(scaled);
  const a = stops[i0];
  const b = stops[i1];
  return [
    a[0] + (b[0] - a[0]) * f,
    a[1] + (b[1] - a[1]) * f,
    a[2] + (b[2] - a[2]) * f,
  ];
}

export function setAmbientVisible() {
  // Particle Lattice stays persistently visible across all views.
}

export function mountAmbient(hostId = 'p5-bg-canvas') {
  if (instance) return instance;
  const host = document.getElementById(hostId);
  if (!host) return null;

  let pointerX = -9999;
  let pointerY = -9999;
  window.addEventListener(
    'pointermove',
    (e) => {
      pointerX = e.clientX;
      pointerY = e.clientY;
    },
    { passive: true },
  );
  window.addEventListener(
    'pointerleave',
    () => {
      pointerX = -9999;
      pointerY = -9999;
    },
    { passive: true },
  );

  instance = new p5((p) => {
    const nodes = [];
    const COUNT = 64;
    let phase = 0;

    p.setup = () => {
      const cnv = p.createCanvas(p.windowWidth, p.windowHeight);
      cnv.parent(host);
      p.pixelDensity(Math.min(window.devicePixelRatio || 1, 2));
      for (let i = 0; i < COUNT; i++) {
        nodes.push({
          x: p.random(p.width),
          y: p.random(p.height),
          vx: p.random(-0.36, 0.36),
          vy: p.random(-0.32, 0.32),
          size: p.random(1.6, 3.2),
          bin: i % 48,
          hueOffset: p.random(0, 1),
        });
      }
      if (prefersReducedMotion()) p.frameRate(18);
    };

    p.windowResized = () => {
      p.resizeCanvas(p.windowWidth, p.windowHeight);
    };

    p.draw = () => {
      p.clear();
      const dark = isDark();
      const lvl = getLevels();
      const playing = lvl.playing;

      phase += playing ? 0.012 + lvl.energy * 0.022 : 0.004;
      const speed = playing ? 0.85 + lvl.energy * 2.2 : 0.42;
      const maxDist = Math.min(165, Math.max(95, p.width * 0.11));

      // Update positions with gentle audio drift and subtle mouse attraction
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const spec = playing ? lvl.spectrum[n.bin] || 0 : 0.04;
        n.x += n.vx * speed + Math.cos(phase + i * 0.7) * spec * 1.1;
        n.y += n.vy * speed + Math.sin(phase + i * 0.7) * spec * 1.1;

        if (pointerX > -900) {
          const dx = pointerX - n.x;
          const dy = pointerY - n.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 24 && dist < 190) {
            const pull = (1 - dist / 190) * 0.22;
            n.x += (dx / dist) * pull;
            n.y += (dy / dist) * pull;
          }
        }

        if (n.x < 0) n.x = p.width;
        if (n.x > p.width) n.x = 0;
        if (n.y < 0) n.y = p.height;
        if (n.y > p.height) n.y = 0;
      }

      // Draw aurora lattice edges
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < maxDist) {
            const t = (a.x / Math.max(1, p.width)) * 0.65 + phase * 0.12 + a.hueOffset * 0.25;
            const [r, g, bl] = sampleAurora(t, dark);
            const alpha = (1 - d / maxDist) * (playing ? (dark ? 95 : 70) + lvl.mid * 85 : dark ? 38 : 30);
            p.stroke(r, g, bl, alpha);
            p.strokeWeight(playing ? 0.95 : 0.75);
            p.line(a.x, a.y, b.x, b.y);
          }
        }
      }

      // Draw luminous aurora particles
      p.noStroke();
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const spec = playing ? lvl.spectrum[n.bin] || 0 : 0.08;
        const t = (n.x / Math.max(1, p.width)) * 0.65 + phase * 0.12 + n.hueOffset * 0.25;
        const [r, g, bl] = sampleAurora(t, dark);
        const alpha = playing ? (dark ? 135 : 115) + spec * 110 : dark ? 85 : 70;
        p.fill(r, g, bl, Math.min(240, alpha));
        p.circle(n.x, n.y, n.size * (1 + spec * 1.6));
      }
    };
  });

  return instance;
}
