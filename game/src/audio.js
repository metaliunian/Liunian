// Synthesized sound: granite clack, ice rumble, brush swish and a
// small porcelain chime for scoring. No audio files, works offline.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensureContext() {
  if (muted) return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

function noiseBuffer(ac, seconds) {
  const buffer = ac.createBuffer(1, Math.max(1, ac.sampleRate * seconds), ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

export function playClack(strength) {
  const ac = ensureContext();
  if (!ac) return;
  const t = ac.currentTime;
  const gain = ac.createGain();
  gain.gain.setValueAtTime(Math.min(0.5, 0.08 + strength / 420), t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
  const osc = ac.createOscillator();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(1180 + Math.random() * 240, t);
  osc.frequency.exponentialRampToValueAtTime(520, t + 0.12);
  osc.connect(gain).connect(ac.destination);
  osc.start(t); osc.stop(t + 0.18);
}

export function playSweep() {
  const ac = ensureContext();
  if (!ac) return;
  const t = ac.currentTime;
  const src = ac.createBufferSource();
  src.buffer = noiseBuffer(ac, 0.22);
  const filter = ac.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(900, t);
  filter.frequency.linearRampToValueAtTime(1700, t + 0.18);
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.05, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
  src.connect(filter).connect(gain).connect(ac.destination);
  src.start(t);
}

export function playRelease() {
  const ac = ensureContext();
  if (!ac) return;
  const t = ac.currentTime;
  const src = ac.createBufferSource();
  src.buffer = noiseBuffer(ac, 0.7);
  const filter = ac.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(420, t);
  filter.frequency.exponentialRampToValueAtTime(120, t + 0.65);
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.09, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
  src.connect(filter).connect(gain).connect(ac.destination);
  src.start(t);
}

export function playChime(good) {
  const ac = ensureContext();
  if (!ac) return;
  const notes = good ? [784, 988, 1319] : [523, 440];
  notes.forEach((freq, i) => {
    const t = ac.currentTime + i * 0.11;
    const osc = ac.createOscillator();
    osc.type = "sine";
    osc.frequency.value = freq;
    const gain = ac.createGain();
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    osc.connect(gain).connect(ac.destination);
    osc.start(t); osc.stop(t + 0.55);
  });
}
