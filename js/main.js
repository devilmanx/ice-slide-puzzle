import { LEVELS } from './levels.js';
import { parseLevel, initialState, simulate } from './logic.js';
import { createWorld } from './scene.js';
import { initAudio, setMusic, setSfx, sfx } from './audio.js';

// ---------- บันทึกความคืบหน้า ----------
const SAVE_KEY = 'iceSlide.v1';
const save = Object.assign({ stars: {}, music: true, sfx: true, night: false }, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}'));
const persist = () => localStorage.setItem(SAVE_KEY, JSON.stringify(save));
setMusic(save.music);
setSfx(save.sfx);

const $ = (s) => document.querySelector(s);
const world = createWorld($('#scene'));

function applyNight(instant = false) {
  document.body.classList.toggle('night', save.night);
  document.querySelector('meta[name="theme-color"]').content = save.night ? '#2b2752' : '#f6e4f0';
  world.setNight(save.night, instant);
}
applyNight(true);

// ---------- สถานะเกม ----------
let screen = 'title';
let levelIdx = 0;
let board = null;
let state = null;
let history = [];
let moves = 0;
let busy = false;
let ended = false;
let queued = null;
let hintTimer = 0;

function starsFor(m, par) {
  if (m <= par) return 3;
  if (m <= par + 2) return 2;
  return 1;
}
const isUnlocked = (i) => i === 0 || (save.stars[i - 1] || 0) > 0;

// ---------- หน้าจอ ----------
function show(name) {
  screen = name;
  document.querySelectorAll('.screen').forEach((el) => el.classList.toggle('active', el.id === name));
  world.setMode(name === 'game' ? 'game' : 'orbit');
}

function showModal(id, on) {
  $(`#${id}`).classList.toggle('show', on);
}

const STAR_SVG = '<svg viewBox="0 0 24 24"><path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6L2.5 9.4l6.6-.8z"/></svg>';

function renderSelect() {
  const grid = $('#level-grid');
  grid.innerHTML = '';
  let total = 0;
  const nextIdx = LEVELS.findIndex((_, i) => isUnlocked(i) && !save.stars[i]);
  LEVELS.forEach((lv, i) => {
    const got = save.stars[i] || 0;
    total += got;
    const b = document.createElement('button');
    b.className = 'level-card' + (isUnlocked(i) ? '' : ' locked') + (i === nextIdx ? ' next' : '');
    b.style.animationDelay = `${Math.min(i, 12) * 30}ms`;
    b.innerHTML = `<span class="num">${i + 1}</span><span class="mini-stars">${[0, 1, 2]
      .map((k) => STAR_SVG.replace('<svg', `<svg class="${k < got ? 'on' : ''}"`))
      .join('')}</span>`;
    b.setAttribute('aria-label', `ด่าน ${i + 1} ${lv.name}`);
    b.addEventListener('click', () => {
      if (!isUnlocked(i)) { sfx.bump(); return; }
      sfx.click();
      startLevel(i);
    });
    grid.appendChild(b);
  });
  $('#star-total').textContent = `★ ${total}/${LEVELS.length * 3}`;
  // เลื่อนไปที่ด่านที่ต้องเล่นต่อ
  requestAnimationFrame(() => grid.querySelector('.next')?.scrollIntoView({ block: 'center' }));
}

function goSelect() {
  showModal('win', false);
  showModal('fail', false);
  renderSelect();
  show('select');
  // โชว์ด่านล่าสุดที่เล่นได้เป็นฉากหลัง
  const idx = Math.max(0, LEVELS.findIndex((_, i) => isUnlocked(i) && !save.stars[i]));
  previewLevel(idx === -1 ? 0 : idx);
}

function previewLevel(i) {
  const b = parseLevel(LEVELS[i]);
  world.buildLevel(b);
  world.sync(initialState(b), { faceDown: true });
}

// ---------- เล่นด่าน ----------
function startLevel(i) {
  levelIdx = i;
  board = parseLevel(LEVELS[i]);
  world.buildLevel(board);
  resetLevel();
  $('#lv-num').textContent = `ด่าน ${i + 1} / ${LEVELS.length}`;
  $('#lv-name').textContent = LEVELS[i].name;
  $('#par').textContent = LEVELS[i].par;
  show('game');
  showHint(LEVELS[i].hint);
}

function resetLevel() {
  state = initialState(board);
  history = [];
  moves = 0;
  ended = false;
  queued = null;
  world.sync(state, { faceDown: true });
  showModal('win', false);
  showModal('fail', false);
  updateHud();
}

function updateHud(bump = false) {
  $('#moves').textContent = moves;
  const pill = document.querySelector('.moves');
  if (bump) { pill.classList.remove('bump'); void pill.offsetWidth; pill.classList.add('bump'); }
  document.querySelector('[data-action="undo"]').disabled = history.length === 0;
}

function showHint(text) {
  const h = $('#hint');
  h.textContent = text;
  h.classList.add('show');
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => h.classList.remove('show'), 6000);
}

async function tryMove(dir) {
  if (screen !== 'game' || ended) return;
  if (busy) { queued = dir; return; }
  const r = simulate(board, state, dir);
  if (!r.moved) { world.nudge(dir); return; }

  busy = true;
  history.push(state);
  state = r.state;
  moves++;
  updateHud(true);
  if (moves === 1) setTimeout(() => $('#hint').classList.remove('show'), 1500);

  await world.playMove(r);
  busy = false;

  if (r.outcome === 'win') { ended = true; queued = null; onWin(); }
  else if (r.outcome === 'fall') { ended = true; queued = null; showModal('fail', true); }
  else if (queued) { const q = queued; queued = null; tryMove(q); }
}

function undo() {
  if (busy || !history.length) return;
  state = history.pop();
  moves--;
  ended = false;
  showModal('fail', false);
  showModal('win', false);
  world.sync(state);
  updateHud();
}

function onWin() {
  const par = LEVELS[levelIdx].par;
  const got = starsFor(moves, par);
  const isNewBest = got > (save.stars[levelIdx] || 0);
  if (isNewBest) { save.stars[levelIdx] = got; persist(); }

  const last = levelIdx === LEVELS.length - 1;
  $('#win-title').textContent = last ? 'ผ่านครบทุกด่านแล้ว!' : 'จับปลาได้แล้ว!';
  const msg = got === 3
    ? (moves < par ? `เก่งกว่าเป้าอีก! ใช้แค่ ${moves} ก้าว` : `สมบูรณ์แบบ! ${moves} ก้าว เท่ากับเป้าพอดี`)
    : `ใช้ ${moves} ก้าว — เป้าหมาย ${par} ก้าวเพื่อ 3 ดาว`;
  $('#win-text').textContent = msg;
  $('#next-btn').textContent = last ? 'เลือกด่าน' : 'ด่านถัดไป';

  const starEls = [...document.querySelectorAll('#win-stars svg')];
  starEls.forEach((s) => s.classList.remove('on'));
  setTimeout(() => {
    sfx.win();
    showModal('win', true);
    for (let k = 0; k < got; k++) {
      setTimeout(() => { starEls[k].classList.add('on'); sfx.star(k); }, 450 + k * 300);
    }
  }, 500);
}

// ---------- ปุ่มต่าง ๆ ----------
const actions = {
  play: goSelect,
  title: () => { show('title'); },
  select: goSelect,
  undo,
  restart: () => { if (!busy) resetLevel(); },
  next: () => (levelIdx < LEVELS.length - 1 ? startLevel(levelIdx + 1) : goSelect()),
  music: () => { save.music = !save.music; setMusic(save.music); persist(); syncToggles(); },
  sfx: () => { save.sfx = !save.sfx; setSfx(save.sfx); persist(); syncToggles(); },
  night: () => { save.night = !save.night; persist(); applyNight(); },
};

function syncToggles() {
  document.querySelector('[data-action="music"]').classList.toggle('off', !save.music);
  document.querySelector('[data-action="sfx"]').classList.toggle('off', !save.sfx);
}
syncToggles();

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (!el || el.disabled) return;
  initAudio();
  if (el.dataset.action !== 'sfx') sfx.click();
  actions[el.dataset.action]();
});

// ---------- ควบคุม ----------
const KEYS = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right',
};
window.addEventListener('keydown', (e) => {
  initAudio();
  if (KEYS[e.key]) { e.preventDefault(); tryMove(KEYS[e.key]); return; }
  if (screen !== 'game') return;
  if (e.key === 'z' || e.key === 'Z' || e.key === 'Backspace') undo();
  if (e.key === 'r' || e.key === 'R') actions.restart();
  if (e.key === 'Enter' && $('#win').classList.contains('show')) actions.next();
});

// ปัดนิ้ว (หรือลากเมาส์) บนฉาก
let touchStart = null;
const canvas = $('#scene');
canvas.addEventListener('pointerdown', (e) => {
  initAudio();
  touchStart = { x: e.clientX, y: e.clientY, used: false };
});
canvas.addEventListener('pointermove', (e) => {
  if (!touchStart || touchStart.used) return;
  const dx = e.clientX - touchStart.x;
  const dy = e.clientY - touchStart.y;
  if (Math.hypot(dx, dy) < 28) return;
  touchStart.used = true;
  tryMove(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
});
const endTouch = () => { touchStart = null; };
canvas.addEventListener('pointerup', endTouch);
canvas.addEventListener('pointercancel', endTouch);

// เริ่มต้น: ฉากหมุนช้า ๆ อยู่หลังหน้าแรก
previewLevel(0);
show('title');

// สำหรับทดสอบผ่านคอนโซล
window.__game = { tryMove, startLevel, get state() { return { levelIdx, state, moves, busy, ended, screen }; } };
