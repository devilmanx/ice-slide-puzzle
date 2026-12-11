// เสียงทั้งหมดสร้างด้วย Web Audio — ไม่มีไฟล์เสียง
let ctx = null;
let master, sfxBus, musicBus, noiseBuf;
let sfxOn = true;
let musicOn = true;
let slideNode = null;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.9;
  master.connect(ctx.destination);
  sfxBus = ctx.createGain();
  sfxBus.gain.value = sfxOn ? 0.8 : 0;
  sfxBus.connect(master);
  musicBus = ctx.createGain();
  musicBus.gain.value = 0;
  musicBus.connect(master);

  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

  startMusic();
  setMusic(musicOn);
}

export function setSfx(on) {
  sfxOn = on;
  if (sfxBus) sfxBus.gain.setTargetAtTime(on ? 0.8 : 0, ctx.currentTime, 0.05);
}

export function setMusic(on) {
  musicOn = on;
  if (musicBus) musicBus.gain.setTargetAtTime(on ? 0.32 : 0, ctx.currentTime, 0.6);
}

// ---------- ตัวช่วย ----------
function tone({ freq, type = 'sine', t = 0, dur = 0.2, vol = 0.3, attack = 0.005, to = null, bus = sfxBus, filter = null }) {
  if (!ctx) return;
  const t0 = ctx.currentTime + t;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  let node = o;
  if (filter) {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = filter;
    o.connect(f);
    node = f;
  }
  node.connect(g).connect(bus);
  o.start(t0);
  o.stop(t0 + dur + 0.05);
}

function noise({ t = 0, dur = 0.2, vol = 0.3, type = 'bandpass', freq = 1000, q = 1, to = null, bus = sfxBus, attack = 0.005 }) {
  if (!ctx) return;
  const t0 = ctx.currentTime + t;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, t0);
  if (to) f.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(g).connect(bus);
  src.start(t0, Math.random() * 1.5);
  src.stop(t0 + dur + 0.05);
}

// ---------- เอฟเฟกต์ ----------
export const sfx = {
  click() { tone({ freq: 880, to: 1320, dur: 0.08, vol: 0.15, type: 'triangle' }); },

  slideStart() {
    if (!ctx || slideNode) return;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 2600;
    f.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.linearRampToValueAtTime(0.12, ctx.currentTime + 0.05);
    src.connect(f).connect(g).connect(sfxBus);
    src.start();
    f.frequency.linearRampToValueAtTime(1800, ctx.currentTime + 0.6);
    slideNode = { src, g };
  },

  slideStop() {
    if (!slideNode) return;
    const { src, g } = slideNode;
    g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05);
    src.stop(ctx.currentTime + 0.3);
    slideNode = null;
  },

  bump() {
    tone({ freq: 140, to: 60, dur: 0.18, vol: 0.5 });
    noise({ dur: 0.08, vol: 0.15, type: 'lowpass', freq: 600 });
  },

  snow() {
    noise({ dur: 0.25, vol: 0.35, type: 'lowpass', freq: 1400, to: 300 });
    noise({ t: 0.04, dur: 0.15, vol: 0.2, type: 'bandpass', freq: 3000, q: 2 });
  },

  crack() {
    for (let i = 0; i < 5; i++) noise({ t: i * 0.025 + Math.random() * 0.01, dur: 0.04, vol: 0.35, type: 'highpass', freq: 2500 + Math.random() * 2000 });
    tone({ freq: 1900, to: 900, dur: 0.12, vol: 0.06, type: 'square', filter: 3000 });
  },

  shatter() {
    noise({ dur: 0.5, vol: 0.18, type: 'bandpass', freq: 4000, to: 1200, q: 1.5 });
    noise({ t: 0.05, dur: 0.6, vol: 0.12, type: 'lowpass', freq: 600, to: 150 });
  },

  splash() {
    noise({ dur: 0.7, vol: 0.45, type: 'lowpass', freq: 2400, to: 200 });
    tone({ freq: 600, to: 180, dur: 0.25, vol: 0.2 });
    for (let i = 0; i < 4; i++) tone({ t: 0.15 + i * 0.09, freq: 900 + Math.random() * 600, to: 1800, dur: 0.06, vol: 0.06 });
  },

  arrow() {
    tone({ freq: 660, to: 990, dur: 0.1, vol: 0.18, type: 'triangle' });
  },

  warp() {
    tone({ freq: 300, to: 1400, dur: 0.35, vol: 0.18, type: 'sine' });
    tone({ freq: 450, to: 2100, dur: 0.35, vol: 0.08, type: 'triangle', t: 0.03 });
  },

  win() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      tone({ freq: f, t: i * 0.09, dur: 0.5, vol: 0.22, type: 'triangle' });
      tone({ freq: f * 2, t: i * 0.09, dur: 0.3, vol: 0.05 });
    });
  },

  star(i) {
    const f = [880, 1108.73, 1318.51][i] || 1318.51;
    tone({ freq: f, dur: 0.6, vol: 0.2, type: 'sine' });
    tone({ freq: f * 1.5, dur: 0.35, vol: 0.06, type: 'triangle' });
  },

  push() {
    noise({ dur: 0.35, vol: 0.28, type: 'bandpass', freq: 900, to: 400, q: 1.2 });
    tone({ freq: 180, to: 110, dur: 0.15, vol: 0.25 });
  },

  switchClick() {
    tone({ freq: 1200, dur: 0.05, vol: 0.18, type: 'square', filter: 3000 });
    tone({ t: 0.05, freq: 1600, dur: 0.08, vol: 0.14, type: 'triangle' });
  },

  gate() {
    tone({ freq: 220, to: 440, dur: 0.3, vol: 0.12, type: 'triangle' });
    noise({ dur: 0.3, vol: 0.08, type: 'lowpass', freq: 800 });
  },

  chomp() {
    tone({ freq: 420, to: 260, dur: 0.07, vol: 0.25, type: 'square', filter: 1500 });
    tone({ t: 0.1, freq: 420, to: 260, dur: 0.07, vol: 0.25, type: 'square', filter: 1500 });
  },
};

// ---------- เพลง lo-fi ----------
const BPM = 72;
const BEAT = 60 / BPM;
// Fmaj7 – Em7 – Dm7 – Cmaj7 (ใช้ MIDI note)
const CHORDS = [
  [53, 57, 60, 64],
  [52, 55, 59, 62],
  [50, 53, 57, 60],
  [48, 52, 55, 59],
];
const PENTA = [72, 74, 76, 79, 81, 84];
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

let musicFilter;
let nextTime = 0;
let step = 0; // นับเป็นโน้ตเขบ็ต (8 ต่อห้อง)

function startMusic() {
  musicFilter = ctx.createBiquadFilter();
  musicFilter.type = 'lowpass';
  musicFilter.frequency.value = 2200;
  musicFilter.connect(musicBus);

  // เสียงแผ่นเสียงแตก ๆ เบา ๆ
  const crackle = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
  const c = crackle.getChannelData(0);
  for (let i = 0; i < c.length; i++) c[i] = Math.random() < 0.0007 ? (Math.random() * 2 - 1) * 0.6 : (Math.random() * 2 - 1) * 0.008;
  const cs = ctx.createBufferSource();
  cs.buffer = crackle;
  cs.loop = true;
  const cg = ctx.createGain();
  cg.gain.value = 0.35;
  cs.connect(cg).connect(musicFilter);
  cs.start();

  nextTime = ctx.currentTime + 0.1;
  setInterval(schedule, 50);
}

function schedule() {
  if (!musicOn) { nextTime = ctx.currentTime + 0.1; return; }
  while (nextTime < ctx.currentTime + 0.25) {
    playStep(step, nextTime);
    // swing เล็กน้อย
    nextTime += (BEAT / 2) * (step % 2 === 0 ? 1.12 : 0.88);
    step++;
  }
}

function keys(freq, t, dur, vol) {
  const o1 = ctx.createOscillator();
  const o2 = ctx.createOscillator();
  o1.type = 'sine';
  o2.type = 'triangle';
  o1.frequency.value = freq;
  o2.frequency.value = freq * 1.003;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.03);
  g.gain.exponentialRampToValueAtTime(vol * 0.35, t + 0.5);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o1.connect(g);
  const g2 = ctx.createGain();
  g2.gain.value = 0.3;
  o2.connect(g2).connect(g);
  g.connect(musicFilter);
  o1.start(t); o2.start(t);
  o1.stop(t + dur + 0.1); o2.stop(t + dur + 0.1);
}

function playStep(s, t) {
  const bar = Math.floor(s / 8) % CHORDS.length;
  const pos = s % 8;
  const chord = CHORDS[bar];

  if (pos === 0) {
    chord.forEach((n, i) => keys(midi(n), t + i * 0.018, BEAT * 3.8, 0.06));
    keys(midi(chord[0] - 12), t, BEAT * 1.8, 0.09);
  }
  if (pos === 5) keys(midi(chord[0] - 12), t, BEAT * 1.2, 0.07);

  // กลองนุ่ม ๆ
  if (pos === 0 || pos === 5) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.18);
    g.gain.setValueAtTime(0.32, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.connect(g).connect(musicFilter);
    o.start(t); o.stop(t + 0.35);
  }
  if (pos === 2 || pos === 6) noiseAt(t, 0.16, 0.08, 1800, 'bandpass');
  noiseAt(t, 0.04, pos % 2 ? 0.015 : 0.025, 7000, 'highpass');

  // กล่องดนตรีเสียงหิมะ
  if (Math.random() < 0.22) {
    const n = PENTA[Math.floor(Math.random() * PENTA.length)];
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = midi(n);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.035, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
    o.connect(g).connect(musicFilter);
    o.start(t); o.stop(t + 1.3);
  }
}

function noiseAt(t, dur, vol, freq, type) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(musicFilter);
  src.start(t, Math.random());
  src.stop(t + dur + 0.02);
}
