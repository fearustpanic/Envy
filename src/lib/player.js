/**
 * Hybrid Audio Engine:
 *   1. Full-length playback via YouTube IFrame Player API (resolved via /api/youtube-search + localStorage cache)
 *   2. Automatic graceful fallback to 30-second iTunes previewUrl via HTML5 <audio> + Web Audio AnalyserNode
 *   3. Simulated visual fallback if neither audio source is available
 *
 * Exposes `getLevels()` for all p5.js visualizers and keeps every control (Play/Pause,
 * Next, Prev, Shuffle, Repeat, Scrubber, Volume, Queue) synchronized across both engines.
 */
import { emit, getPrefs, pushRecent, setPref } from './store.js';
import { toast } from './utils.js';
import {
  playVideo,
  resolveVideo,
  YT_STATE,
  ytGetTime,
  ytPause,
  ytPlay,
  ytSeek,
  ytSetVolume,
  ytStop,
} from './youtube.js';

const BINS = 64;
const WAVE = 128;
const SIM_SECONDS = 30;

const audio = document.getElementById('audio');

const s = {
  queue: [],
  order: [],
  pos: -1,
  shuffle: getPrefs().shuffle,
  repeat: getPrefs().repeat, // 'off' | 'all' | 'one'
  volume: getPrefs().volume,
  muted: false,
  playing: false,
  loading: false,
  engine: 'audio', // 'youtube' | 'audio' | 'simulated'
  videoId: null,
  videoTitle: null,
  loadToken: 0,
  recorded: false,
  simTime: 0,
  simLast: 0,
  ctx: null,
  analyser: null,
  gain: null,
  freq: null,
  time: null,
};

const spectrum = new Float32Array(BINS);
const waveform = new Float32Array(WAVE);
const levels = {
  spectrum,
  waveform,
  bass: 0,
  mid: 0,
  treble: 0,
  energy: 0,
  playing: false,
  simulated: false,
  engine: 'audio',
};

// ── Web Audio graph (used for HTML5 <audio> previews) ──
function ensureGraph() {
  if (s.ctx) {
    if (s.ctx.state === 'suspended') s.ctx.resume();
    return;
  }
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  try {
    s.ctx = new Ctx();
    const src = s.ctx.createMediaElementSource(audio);
    s.analyser = s.ctx.createAnalyser();
    s.analyser.fftSize = 1024;
    s.analyser.smoothingTimeConstant = 0.8;
    s.gain = s.ctx.createGain();
    src.connect(s.analyser);
    s.analyser.connect(s.gain);
    s.gain.connect(s.ctx.destination);
    s.freq = new Uint8Array(s.analyser.frequencyBinCount);
    s.time = new Uint8Array(s.analyser.fftSize);
    audio.volume = 1;
    applyVolume();
  } catch (err) {
    console.warn('[envy] Web Audio unavailable, visuals will simulate.', err);
    s.ctx = null;
  }
}

function applyVolume() {
  const v = s.muted ? 0 : s.volume;
  if (s.gain) s.gain.gain.setTargetAtTime(v * v, s.ctx.currentTime, 0.02);
  else audio.volume = v;
  ytSetVolume(s.volume * 100, s.muted);
}

// ── Queue helpers ──
const current = () => (s.pos >= 0 ? s.queue[s.order[s.pos]] : null);

function buildOrder(startQueueIndex) {
  const idx = s.queue.map((_, i) => i);
  if (!s.shuffle) {
    s.order = idx;
    s.pos = Math.max(0, startQueueIndex);
    return;
  }
  const rest = idx.filter((i) => i !== startQueueIndex);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  s.order = startQueueIndex >= 0 ? [startQueueIndex, ...rest] : rest;
  s.pos = 0;
}

function emitState() {
  emit('player:state', getState());
}

export function getState() {
  return {
    track: current(),
    playing: s.playing,
    loading: s.loading,
    engine: s.engine,
    videoId: s.videoId,
    videoTitle: s.videoTitle,
    simulated: s.engine === 'simulated',
    shuffle: s.shuffle,
    repeat: s.repeat,
    volume: s.volume,
    muted: s.muted,
    hasNext: s.pos < s.order.length - 1 || s.repeat === 'all',
  };
}

export function getUpcoming() {
  return s.order.slice(s.pos + 1).map((qi) => ({ track: s.queue[qi], queueIndex: qi }));
}

export function getQueue() {
  return { current: current(), upcoming: getUpcoming() };
}

// ── Fallback to 30s HTML5 <audio> preview (or simulated if no previewUrl) ──
async function startAudioFallback(track, autoplay, token) {
  if (token !== s.loadToken) return;
  ytStop();
  s.videoId = null;
  s.videoTitle = null;
  s.loading = false;

  if (track.previewUrl) {
    s.engine = 'audio';
    audio.src = track.previewUrl;
    audio.load();
    emitState();
    emit('player:time', getTime());
    if (autoplay) {
      ensureGraph();
      if (!s.recorded) {
        s.recorded = true;
        pushRecent(track);
      }
      try {
        await audio.play();
      } catch (err) {
        if (err.name === 'NotAllowedError') {
          s.playing = false;
          emitState();
        } else {
          startSimulated(track, autoplay);
        }
      }
    }
  } else {
    startSimulated(track, autoplay);
  }
}

function startSimulated(track, autoplay) {
  ytStop();
  audio.pause();
  audio.removeAttribute('src');
  s.engine = 'simulated';
  s.videoId = null;
  s.videoTitle = null;
  s.loading = false;
  s.simTime = 0;
  s.simLast = performance.now();
  s.playing = !!autoplay;
  if (autoplay && !s.recorded) {
    s.recorded = true;
    pushRecent(track);
  }
  emitState();
  emit('player:time', getTime());
}

// ── Load & play a track (YouTube Full Track -> iTunes 30s Preview -> Simulated) ──
async function load(autoplay = true) {
  const track = current();
  if (!track) return;

  const token = ++s.loadToken;
  s.recorded = false;
  s.simTime = 0;
  s.simLast = performance.now();
  s.playing = false;
  audio.pause();
  ytStop();

  updateMediaSession(track);
  emit('player:track', track);

  // If cued without autoplay (initial page boot), just prepare preview state without burning YT quota
  if (!autoplay) {
    s.engine = track.previewUrl ? 'audio' : 'simulated';
    s.videoId = null;
    s.loading = false;
    if (track.previewUrl) {
      audio.src = track.previewUrl;
    }
    emitState();
    emit('player:time', getTime());
    return;
  }

  s.loading = true;
  emitState();

  // Try resolving full-length YouTube track first
  const ytMatch = await resolveVideo(track);
  if (token !== s.loadToken) return;

  if (ytMatch?.videoId) {
    s.engine = 'youtube';
    s.videoId = ytMatch.videoId;
    s.videoTitle = ytMatch.title;
    s.loading = false;
    if (!s.recorded) {
      s.recorded = true;
      pushRecent(track);
    }
    emitState();

    try {
      await playVideo(ytMatch.videoId, {
        autoplay: true,
        volume: s.volume * 100,
        muted: s.muted,
        handlers: {
          onState: (ytState) => {
            if (token !== s.loadToken || s.engine !== 'youtube') return;
            if (ytState === YT_STATE.PLAYING) {
              s.playing = true;
              s.loading = false;
              emitState();
              emit('player:time', getTime());
            } else if (ytState === YT_STATE.PAUSED) {
              s.playing = false;
              s.loading = false;
              emitState();
            } else if (ytState === YT_STATE.BUFFERING) {
              s.loading = true;
              emitState();
            } else if (ytState === YT_STATE.ENDED) {
              s.playing = false;
              next(true);
            }
          },
          onError: () => {
            if (token !== s.loadToken || s.engine !== 'youtube') return;
            console.info('[envy] YouTube video unavailable for embed — falling back to 30s preview.');
            toast('Full track restricted — playing 30s preview', { icon: 'music_note' });
            startAudioFallback(track, true, token);
          },
        },
      });
      return;
    } catch {
      /* fall through to iTunes 30s preview */
    }
  }

  // Graceful fallback to 30-second iTunes previewUrl
  await startAudioFallback(track, true, token);
}

export async function play() {
  const track = current();
  if (!track) return;

  // If track was only cued (never resolved to YouTube yet), trigger full load now
  if (!s.recorded && !s.videoId && s.engine !== 'youtube') {
    return load(true);
  }

  if (s.engine === 'youtube') {
    ytPlay();
    s.playing = true;
    emitState();
    return;
  }

  if (s.engine === 'simulated') {
    s.playing = true;
    s.simLast = performance.now();
    emitState();
    return;
  }

  ensureGraph();
  try {
    await audio.play();
  } catch (err) {
    if (err.name === 'NotAllowedError') {
      s.playing = false;
      emitState();
    } else {
      startSimulated(track, true);
    }
  }
}

export function pause() {
  if (s.engine === 'youtube') {
    ytPause();
    s.playing = false;
    emitState();
  } else if (s.engine === 'simulated') {
    s.playing = false;
    emitState();
  } else {
    audio.pause();
  }
}

export const toggle = () => (s.playing ? pause() : play());

/** Replace the queue with `list` and start at `index`. */
export function playList(list, index = 0) {
  if (!list?.length) return;
  s.queue = list.slice();
  buildOrder(index);
  load(true);
  emit('player:queue');
}

export function playTrack(track, context) {
  const list = context?.length ? context : [track];
  const i = Math.max(0, list.findIndex((t) => t.id === track.id));
  if (current()?.id === track.id) return toggle();
  playList(list, i);
}

export function next(auto = false) {
  if (!s.order.length) return;
  if (auto && s.repeat === 'one') {
    seek(0);
    return play();
  }
  if (s.pos < s.order.length - 1) {
    s.pos++;
  } else if (s.repeat === 'all' || !auto) {
    if (s.shuffle) buildOrder(-1);
    else s.pos = 0;
  } else {
    pause();
    seek(0);
    return;
  }
  load(true);
  emit('player:queue');
}

export function prev() {
  if (!s.order.length) return;
  if (getTime().current > 3) return seek(0);
  s.pos = s.pos > 0 ? s.pos - 1 : s.repeat === 'all' ? s.order.length - 1 : 0;
  load(true);
  emit('player:queue');
}

export function jumpTo(queueIndex) {
  const p = s.order.indexOf(queueIndex);
  if (p < 0) return;
  s.pos = p;
  load(true);
  emit('player:queue');
}

export function addToQueue(track, { playNext = false } = {}) {
  s.queue.push(track);
  const qi = s.queue.length - 1;
  if (s.pos < 0) {
    s.order = [qi];
    s.pos = 0;
    load(true);
  } else if (playNext) {
    s.order.splice(s.pos + 1, 0, qi);
  } else {
    s.order.push(qi);
  }
  emit('player:queue');
  emitState();
}

export function removeFromQueue(queueIndex) {
  const p = s.order.indexOf(queueIndex);
  if (p <= s.pos) return;
  s.order.splice(p, 1);
  emit('player:queue');
  emitState();
}

export function setShuffle(on) {
  s.shuffle = on;
  setPref('shuffle', on);
  if (s.queue.length) {
    const cur = s.order[s.pos];
    buildOrder(cur);
  }
  emit('player:queue');
  emitState();
}

export function cycleRepeat() {
  s.repeat = s.repeat === 'off' ? 'all' : s.repeat === 'all' ? 'one' : 'off';
  setPref('repeat', s.repeat);
  emitState();
}

export function setVolume(v) {
  s.volume = Math.min(1, Math.max(0, v));
  s.muted = s.volume === 0 ? s.muted : false;
  setPref('volume', s.volume);
  applyVolume();
  emitState();
}

export function toggleMute() {
  s.muted = !s.muted;
  applyVolume();
  emitState();
}

export function getTime() {
  const track = current();
  if (s.engine === 'youtube') {
    const yt = ytGetTime();
    const fallbackDur = (track?.durationMs || 180000) / 1000;
    return {
      current: yt.current,
      duration: yt.duration > 0 ? yt.duration : fallbackDur,
    };
  }
  if (s.engine === 'simulated') {
    const duration = Math.min(SIM_SECONDS, (track?.durationMs || SIM_SECONDS * 1000) / 1000);
    return { current: s.simTime, duration };
  }
  const d = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : (track?.durationMs || 30000) / 1000;
  return { current: audio.currentTime || 0, duration: d };
}

export function seek(sec) {
  const { duration } = getTime();
  const t = Math.min(Math.max(0, sec), duration);
  if (s.engine === 'youtube') ytSeek(t);
  else if (s.engine === 'simulated') s.simTime = t;
  else if (Number.isFinite(audio.duration)) audio.currentTime = t;
  emit('player:time', { current: t, duration });
}

export const seekRatio = (r) => seek(r * getTime().duration);

// ── HTML5 <audio> element events ──
audio.addEventListener('play', () => {
  if (s.engine !== 'audio') return;
  s.playing = true;
  emitState();
});
audio.addEventListener('pause', () => {
  if (s.engine !== 'audio') return;
  s.playing = false;
  emitState();
});
audio.addEventListener('ended', () => {
  if (s.engine !== 'audio') return;
  next(true);
});
audio.addEventListener('timeupdate', () => {
  if (s.engine === 'audio') emit('player:time', getTime());
});
audio.addEventListener('loadedmetadata', () => {
  if (s.engine === 'audio') emit('player:time', getTime());
});
audio.addEventListener('error', () => {
  if (s.engine === 'audio' && current()?.previewUrl && audio.getAttribute('src')) {
    startSimulated(current(), s.playing);
  }
});

// ── Visual level analysis + YouTube time polling (driven by rAF) ──
const noiseSeed = Math.random() * 1000;
const smooth = (prev, nextVal, k) => prev + (nextVal - prev) * k;

function generativeLevels(t) {
  const bpm = 118;
  const beat = (t * bpm) / 60;
  const kick = Math.pow(Math.max(0, Math.cos((beat % 1) * Math.PI * 2)), 10);
  for (let i = 0; i < BINS; i++) {
    const f = i / BINS;
    const n =
      0.5 +
      0.5 *
        Math.sin(t * (1.2 + f * 3.4) + i * 0.7 + noiseSeed) *
        Math.sin(t * 0.41 + i * 0.21 + noiseSeed * 0.5);
    const tilt = Math.pow(1 - f, 1.35);
    const v = (0.2 + 0.56 * n) * tilt + kick * (1 - f) * 0.55 + 0.05;
    spectrum[i] = smooth(spectrum[i], Math.min(1, v), 0.25);
  }
  for (let i = 0; i < WAVE; i++) {
    const x = i / WAVE;
    waveform[i] =
      0.38 * Math.sin(x * Math.PI * 6 + t * 7) * (0.5 + kick) +
      0.16 * Math.sin(x * Math.PI * 22 + t * 13) +
      0.08 * Math.sin(x * 71 + t * 3);
  }
}

function decay() {
  for (let i = 0; i < BINS; i++) spectrum[i] *= 0.9;
  for (let i = 0; i < WAVE; i++) waveform[i] *= 0.85;
}

function analyse() {
  s.analyser.getByteFrequencyData(s.freq);
  s.analyser.getByteTimeDomainData(s.time);
  const n = s.freq.length;
  for (let i = 0; i < BINS; i++) {
    const a = Math.floor(Math.pow(n, i / BINS)) - 1;
    const b = Math.max(a + 1, Math.floor(Math.pow(n, (i + 1) / BINS)) - 1);
    let sum = 0;
    for (let j = a; j < b; j++) sum += s.freq[j];
    spectrum[i] = sum / (b - a) / 255;
  }
  const step = s.time.length / WAVE;
  for (let i = 0; i < WAVE; i++) waveform[i] = (s.time[Math.floor(i * step)] - 128) / 128;
}

function avg(from, to) {
  let sum = 0;
  for (let i = from; i < to; i++) sum += spectrum[i];
  return sum / (to - from);
}

let lastTimeEmit = 0;
function tick(now) {
  const t = now / 1000;

  if (s.engine === 'youtube' && s.playing) {
    if (now - lastTimeEmit > 250) {
      lastTimeEmit = now;
      emit('player:time', getTime());
    }
  } else if (s.engine === 'simulated' && s.playing) {
    const dt = (now - s.simLast) / 1000;
    s.simLast = now;
    s.simTime += Math.min(dt, 0.25);
    const { duration } = getTime();
    if (s.simTime >= duration) {
      s.simTime = duration;
      next(true);
    }
    if (now - lastTimeEmit > 250) {
      lastTimeEmit = now;
      emit('player:time', getTime());
    }
  } else {
    s.simLast = now;
  }

  const realWebAudio = s.analyser && s.engine === 'audio' && s.playing;
  if (realWebAudio) analyse();
  else if (s.playing) generativeLevels(t);
  else decay();

  levels.bass = smooth(levels.bass, avg(0, 8), 0.35);
  levels.mid = smooth(levels.mid, avg(8, 32), 0.35);
  levels.treble = smooth(levels.treble, avg(32, BINS), 0.35);
  levels.energy = smooth(levels.energy, levels.bass * 0.5 + levels.mid * 0.35 + levels.treble * 0.15, 0.2);
  levels.playing = s.playing;
  levels.simulated = s.engine === 'simulated';
  levels.engine = s.engine;

  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

export const getLevels = () => levels;

// ── Media Session ──
function updateMediaSession(track) {
  if (!('mediaSession' in navigator) || !track) return;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: track.title,
    artist: track.artist,
    album: track.album?.title || '',
    artwork: track.album?.cover ? [{ src: track.album.cover, sizes: '600x600' }] : [],
  });
}
if ('mediaSession' in navigator) {
  const ms = navigator.mediaSession;
  ms.setActionHandler('play', play);
  ms.setActionHandler('pause', pause);
  ms.setActionHandler('previoustrack', prev);
  ms.setActionHandler('nexttrack', () => next());
}

/** Prime the queue without autoplay on first visit. */
export function cue(list, index = 0) {
  if (current() || !list?.length) return;
  s.queue = list.slice();
  buildOrder(index);
  load(false);
  emit('player:queue');
}
