// โลก 3D ด้วย three.js: กระดานน้ำแข็ง เพนกวิน ปลา หิมะตก และแอนิเมชันการเดิน
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { sfx } from './audio.js';

const C = {
  ice: 0xe6f6fc,
  ice2: 0xd6eff9,
  bank: 0xf7f9ff,
  rock: 0xc9bfe3,
  water: 0x9fd8ee,
  snow: 0xffffff,
  navy: 0x3f4d74,
  belly: 0xfffaf5,
  beak: 0xffb35c,
  scarf: 0x8fe3c9,
  cheek: 0xffa8c5,
  fish: 0xff9d85,
  fishFin: 0xffc36b,
  warps: [0x8fe3c9, 0xc8a8f5, 0xffb3cf],
};
const YAW = { down: 0, right: Math.PI / 2, left: -Math.PI / 2, up: Math.PI };
const ARROW_ANGLE = { up: 0, right: -Math.PI / 2, left: Math.PI / 2, down: Math.PI };
const ARROW_CHAR = { '^': 'up', v: 'down', '<': 'left', '>': 'right' };

const easeOut = (k) => 1 - (1 - k) * (1 - k);
const easeIn = (k) => k * k;
const easeInOut = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);

function std(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0, ...opts });
}

function canvasTex(size, draw) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  draw(cv.getContext('2d'), size);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// ---------- พื้นผิวที่วาดด้วย canvas ----------
const TEX = {
  arrow: () => canvasTex(128, (g, s) => {
    g.translate(s / 2, s / 2);
    g.beginPath();
    g.moveTo(0, -44); g.lineTo(38, 2); g.lineTo(14, 2); g.lineTo(14, 42);
    g.lineTo(-14, 42); g.lineTo(-14, 2); g.lineTo(-38, 2); g.closePath();
    g.lineJoin = 'round';
    g.lineWidth = 10;
    g.strokeStyle = '#ffffff';
    g.stroke();
    g.fillStyle = '#f590b4';
    g.fill();
  }),
  crack: () => canvasTex(256, (g, s) => {
    const rnd = mulberry(7);
    g.lineCap = 'round';
    const branch = (x, y, a, len, w) => {
      if (len < 10 || w < 0.6) return;
      const nx = x + Math.cos(a) * len;
      const ny = y + Math.sin(a) * len;
      g.lineWidth = w;
      g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke();
      branch(nx, ny, a + (rnd() - 0.5) * 0.9, len * 0.72, w * 0.75);
      if (rnd() < 0.5) branch(nx, ny, a + (rnd() < 0.5 ? 1 : -1) * (0.6 + rnd() * 0.5), len * 0.5, w * 0.6);
    };
    for (const pass of [['rgba(90,140,190,0.55)', 1.6], ['rgba(255,255,255,0.95)', 1]]) {
      g.strokeStyle = pass[0];
      g.save();
      g.translate(s / 2 + (pass[1] > 1 ? 1.5 : 0), s / 2 + (pass[1] > 1 ? 1.5 : 0));
      for (let i = 0; i < 6; i++) branch(0, 0, (i / 6) * Math.PI * 2 + 0.3, 40, 5 * pass[1]);
      g.restore();
    }
  }),
  swirl: () => canvasTex(128, (g, s) => {
    const grd = g.createRadialGradient(s / 2, s / 2, 4, s / 2, s / 2, s / 2);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.5, 'rgba(255,255,255,0.55)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, s, s);
    g.strokeStyle = 'rgba(255,255,255,0.9)';
    g.lineWidth = 5;
    g.lineCap = 'round';
    for (let k = 0; k < 3; k++) {
      g.beginPath();
      for (let i = 0; i < 40; i++) {
        const a = (i / 40) * Math.PI * 1.6 + (k * Math.PI * 2) / 3;
        const r = 6 + i * 1.2;
        const x = s / 2 + Math.cos(a) * r;
        const y = s / 2 + Math.sin(a) * r;
        i ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.stroke();
    }
  }),
  flake: () => canvasTex(64, (g, s) => {
    const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.4, 'rgba(255,255,255,0.8)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, s, s);
  }),
};

function mulberry(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- ตัวละคร ----------
function makePenguin() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const model = new THREE.Group(); // ตัวโมเดลจริง ขยายให้เด่นขึ้นนิดหน่อย
  model.scale.setScalar(1.15);
  body.add(model);
  const navy = std(C.navy, { roughness: 0.5 });
  const white = std(C.belly, { roughness: 0.7 });
  const orange = std(C.beak, { roughness: 0.5 });
  const add = (geo, mat, pos, scale = [1, 1, 1], rot = [0, 0, 0]) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...pos);
    m.scale.set(...scale);
    m.rotation.set(...rot);
    m.castShadow = true;
    model.add(m);
    return m;
  };
  const sph = (r) => new THREE.SphereGeometry(r, 24, 18);

  add(sph(0.3), navy, [0, 0.36, 0], [1, 1.15, 0.95]);
  add(sph(0.25), white, [0, 0.32, 0.12], [0.88, 1.0, 0.62]);
  add(sph(0.23), navy, [0, 0.7, 0]);
  add(sph(0.18), white, [0, 0.69, 0.1], [1.0, 0.82, 0.62]);
  for (const s of [-1, 1]) {
    add(sph(0.036), std(0x1d2235, { roughness: 0.2 }), [s * 0.075, 0.73, 0.21]);
    add(sph(0.012), std(0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.5 }), [s * 0.075 + 0.012, 0.745, 0.243]);
    add(sph(0.035), std(C.cheek, { roughness: 0.9 }), [s * 0.125, 0.665, 0.18], [1, 0.6, 0.4]);
    add(sph(0.1), navy, [s * 0.29, 0.36, 0], [0.32, 1, 0.6], [0, 0, s * 0.35]).name = s < 0 ? 'flipL' : 'flipR';
    add(sph(0.07), orange, [s * 0.11, 0.025, 0.08], [1.2, 0.4, 1.6]);
  }
  add(new THREE.ConeGeometry(0.055, 0.13, 12), orange, [0, 0.665, 0.29], [1, 1, 0.8], [Math.PI / 2, 0, 0]);
  const scarfMat = std(C.scarf, { roughness: 0.8 });
  add(new THREE.TorusGeometry(0.2, 0.055, 10, 24), scarfMat, [0, 0.54, 0], [1, 1, 0.95], [Math.PI / 2, 0, 0]);
  add(new RoundedBoxGeometry(0.09, 0.2, 0.04, 2, 0.02), scarfMat, [0.1, 0.43, 0.2], [1, 1, 1], [0.2, 0, 0.25]);

  root.userData.body = body;
  return root;
}

function makeFish() {
  const g = new THREE.Group();
  const inner = new THREE.Group();
  g.add(inner);
  const mat = std(C.fish, { roughness: 0.35, emissive: C.fish, emissiveIntensity: 0.12 });
  const fin = std(C.fishFin, { roughness: 0.4 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 14), mat);
  body.scale.set(1.45, 0.85, 0.55);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.18, 4), fin);
  tail.rotation.z = Math.PI / 2;
  tail.position.x = -0.28;
  tail.scale.set(1, 1, 0.35);
  const top = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.12, 4), fin);
  top.position.set(0.02, 0.15, 0);
  top.scale.set(1, 1, 0.35);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), std(0x1d2235, { roughness: 0.2 }));
  eye.position.set(0.15, 0.04, 0.075);
  const eye2 = eye.clone();
  eye2.position.z = -0.075;
  for (const m of [body, tail, top]) m.castShadow = true;
  inner.add(body, tail, top, eye, eye2);
  // แสงวิบวับใต้ปลา
  const glow = new THREE.Mesh(
    new THREE.CircleGeometry(0.38, 32),
    new THREE.MeshBasicMaterial({ color: 0xfff1c9, transparent: true, opacity: 0.55, depthWrite: false })
  );
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.01;
  g.add(glow);
  g.userData = { inner, glow };
  return g;
}

// ---------- โลก ----------
export function createWorld(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xece3f6, 20, 50);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);

  scene.add(new THREE.HemisphereLight(0xffffff, 0xb9e0f2, 1.6));
  const sun = new THREE.DirectionalLight(0xfff3ea, 1.7);
  sun.position.set(-4, 10, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = sun.shadow.camera.bottom = -8;
  sun.shadow.camera.right = sun.shadow.camera.top = 8;
  sun.shadow.radius = 4;
  sun.shadow.bias = -0.0015;
  scene.add(sun, sun.target);

  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(300, 300),
    std(C.water, { roughness: 0.18, metalness: 0.05 })
  );
  water.rotation.x = -Math.PI / 2;
  water.position.y = -0.32;
  water.receiveShadow = true;
  scene.add(water);

  // แผ่นน้ำแข็งลอยรอบ ๆ
  const floes = [];
  const floeGeo = new RoundedBoxGeometry(1, 0.3, 1, 2, 0.1);
  const floeMat = std(C.ice, { roughness: 0.3 });
  const rnd = mulberry(42);
  for (let i = 0; i < 22; i++) {
    const m = new THREE.Mesh(floeGeo, floeMat);
    const a = rnd() * Math.PI * 2;
    const r = 8 + rnd() * 14;
    m.position.set(Math.cos(a) * r, -0.28, Math.sin(a) * r);
    const s = 0.5 + rnd() * 1.6;
    m.scale.set(s, 1, s * (0.6 + rnd() * 0.6));
    m.rotation.y = rnd() * Math.PI;
    m.userData.phase = rnd() * 10;
    m.receiveShadow = true;
    scene.add(m);
    floes.push(m);
  }

  // หิมะตก
  const SNOW_N = 450;
  const snowGeo = new THREE.BufferGeometry();
  const sp = new Float32Array(SNOW_N * 3);
  const sv = new Float32Array(SNOW_N);
  for (let i = 0; i < SNOW_N; i++) {
    sp[i * 3] = (rnd() - 0.5) * 30;
    sp[i * 3 + 1] = rnd() * 14;
    sp[i * 3 + 2] = (rnd() - 0.5) * 30;
    sv[i] = 0.4 + rnd() * 0.8;
  }
  snowGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const snow = new THREE.Points(
    snowGeo,
    new THREE.PointsMaterial({ size: 0.13, map: TEX.flake(), transparent: true, depthWrite: false, opacity: 0.95 })
  );
  scene.add(snow);

  // ---------- กระดาน ----------
  const boardGroup = new THREE.Group();
  scene.add(boardGroup);
  const tileGeo = new RoundedBoxGeometry(0.96, 0.4, 0.96, 3, 0.07);
  const iceMats = [std(C.ice, { roughness: 0.22, metalness: 0.04 }), std(C.ice2, { roughness: 0.22, metalness: 0.04 })];
  const rockGeo = new THREE.DodecahedronGeometry(0.34, 0);
  const rockMat = std(C.rock, { flatShading: true, roughness: 0.8 });
  const capGeo = new THREE.SphereGeometry(0.2, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  const snowMat = std(C.snow, { roughness: 1 });
  const moundGeo = new THREE.SphereGeometry(0.42, 22, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  const decalGeo = new THREE.PlaneGeometry(0.86, 0.86);
  const arrowTex = TEX.arrow();
  const crackTex = TEX.crack();
  const swirlTex = TEX.swirl();
  const bankMat = std(C.bank, { roughness: 1 });

  const penguin = makePenguin();
  const fish = makeFish();
  fish.userData.inner.scale.setScalar(1.35);
  scene.add(penguin, fish);

  let board = null;
  let tileObjs = new Map(); // idx → { group, kind }
  const animated = []; // ของที่ขยับตลอด (ลูกศร วาร์ป)
  const particles = [];
  const tweens = [];
  let camFit = { dist: 14, target: new THREE.Vector3() };
  let mode = 'orbit';
  let azimuth = 0.5;
  let shake = 0;
  let yawTarget = 0;
  let leanTarget = 0;
  let idleT = 0;

  const cell = (x, y) => new THREE.Vector3(x - (board.w - 1) / 2, 0, y - (board.h - 1) / 2);

  function tween(dur, fn, ease = (k) => k) {
    return new Promise((res) => tweens.push({ t: 0, dur, fn, ease, res }));
  }

  function clearBoard() {
    for (const c of [...boardGroup.children]) boardGroup.remove(c);
    tileObjs = new Map();
    animated.length = 0;
  }

  function buildLevel(b) {
    board = b;
    clearBoard();
    const rr = mulberry(b.w * 31 + b.h * 7 + b.tiles.join('').length);
    for (let y = 0; y < b.h; y++) {
      for (let x = 0; x < b.w; x++) {
        const idx = y * b.w + x;
        const t = b.tiles[idx];
        if (t === 'W') continue;
        const g = new THREE.Group();
        g.position.copy(cell(x, y));
        const tile = new THREE.Mesh(tileGeo, t === 'C' ? iceMats[0].clone() : iceMats[(x + y) % 2]);
        tile.position.y = -0.2;
        tile.receiveShadow = true;
        g.add(tile);

        if (t === '#') {
          const r = new THREE.Mesh(rockGeo, rockMat);
          r.position.y = 0.2;
          r.rotation.set(rr() * 3, rr() * 3, rr() * 3);
          r.scale.set(1, 0.85 + rr() * 0.3, 1);
          r.castShadow = true;
          r.receiveShadow = true;
          const cap = new THREE.Mesh(capGeo, snowMat);
          cap.position.y = 0.43;
          cap.scale.set(1, 0.5, 1);
          cap.castShadow = true;
          g.add(r, cap);
        } else if (t === 'S') {
          const m = new THREE.Mesh(moundGeo, snowMat);
          m.scale.set(1, 0.42, 1);
          m.castShadow = true;
          m.receiveShadow = true;
          g.add(m);
          for (let i = 0; i < 3; i++) {
            const lump = new THREE.Mesh(capGeo, snowMat);
            const a = rr() * Math.PI * 2;
            lump.position.set(Math.cos(a) * 0.22, 0.05, Math.sin(a) * 0.22);
            lump.scale.setScalar(0.6 + rr() * 0.4);
            lump.scale.y *= 0.8;
            g.add(lump);
          }
        } else if (t === 'C') {
          const d = new THREE.Mesh(decalGeo, new THREE.MeshBasicMaterial({ map: crackTex, transparent: true, depthWrite: false }));
          d.rotation.x = -Math.PI / 2;
          d.rotation.z = rr() * Math.PI * 2;
          d.position.y = 0.004;
          g.add(d);
          tile.material.color.set(0xcfe9f7);
        } else if (ARROW_CHAR[t]) {
          const holder = new THREE.Group();
          holder.rotation.y = ARROW_ANGLE[ARROW_CHAR[t]];
          const d = new THREE.Mesh(decalGeo, new THREE.MeshBasicMaterial({ map: arrowTex, transparent: true, depthWrite: false }));
          d.rotation.x = -Math.PI / 2;
          d.position.y = 0.005;
          d.scale.setScalar(0.8);
          holder.add(d);
          g.add(holder);
          animated.push({ kind: 'arrow', obj: d, phase: x + y });
        } else if (/[1-9]/.test(t)) {
          const col = C.warps[(+t - 1) % C.warps.length];
          const ring = new THREE.Mesh(
            new THREE.TorusGeometry(0.33, 0.055, 12, 40),
            std(col, { emissive: col, emissiveIntensity: 0.45, roughness: 0.3 })
          );
          ring.rotation.x = -Math.PI / 2;
          ring.position.y = 0.06;
          ring.castShadow = true;
          const disc = new THREE.Mesh(
            new THREE.CircleGeometry(0.3, 32),
            new THREE.MeshBasicMaterial({ map: swirlTex, color: col, transparent: true, depthWrite: false })
          );
          disc.rotation.x = -Math.PI / 2;
          disc.position.y = 0.01;
          g.add(ring, disc);
          animated.push({ kind: 'warp', obj: disc, ring, phase: +t });
        }
        boardGroup.add(g);
        tileObjs.set(idx, { group: g, tile, kind: t });
      }
    }

    // ขอบหิมะรอบกระดาน (กำแพง)
    const bw = b.w + 0.7;
    const bh = b.h + 0.7;
    const sideX = new RoundedBoxGeometry(bw, 0.34, 0.3, 3, 0.12);
    const sideZ = new RoundedBoxGeometry(0.3, 0.34, bh, 3, 0.12);
    for (const [geo, x, z] of [
      [sideX, 0, -bh / 2 + 0.15], [sideX, 0, bh / 2 - 0.15],
      [sideZ, -bw / 2 + 0.15, 0], [sideZ, bw / 2 - 0.15, 0],
    ]) {
      const m = new THREE.Mesh(geo, bankMat);
      m.position.set(x, -0.06, z);
      m.castShadow = true;
      m.receiveShadow = true;
      boardGroup.add(m);
    }

    fish.position.copy(cell(b.fish.x, b.fish.y));
    fitCamera();
  }

  function sync(state, { faceDown = false } = {}) {
    for (const [idx, o] of tileObjs) {
      if (o.kind !== 'C') continue;
      const broken = (state.broken >> board.crackBit.get(idx)) & 1;
      o.group.visible = !broken;
      o.group.position.y = 0;
      o.group.scale.setScalar(1);
    }
    penguin.visible = true;
    penguin.position.copy(cell(state.x, state.y));
    penguin.scale.setScalar(1);
    const body = penguin.userData.body;
    body.rotation.set(0, 0, 0);
    body.scale.setScalar(1);
    leanTarget = 0;
    if (faceDown) { yawTarget = 0; penguin.rotation.y = 0; }
    fish.visible = true;
    fish.scale.setScalar(1);
  }

  // ---------- เอฟเฟกต์อนุภาค ----------
  const partGeo = new THREE.SphereGeometry(0.05, 8, 6);
  const shardGeo = new THREE.TetrahedronGeometry(0.09, 0);
  function burst(pos, { n = 10, color = 0xffffff, speed = 2, up = 2, life = 0.7, geo = partGeo, size = 1 }) {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.6, transparent: true }));
      m.position.copy(pos);
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.5 + Math.random() * 0.7);
      m.userData = {
        v: new THREE.Vector3(Math.cos(a) * s, up * (0.6 + Math.random() * 0.8), Math.sin(a) * s),
        life, t: 0, size: size * (0.7 + Math.random() * 0.6), spin: (Math.random() - 0.5) * 12,
      };
      m.scale.setScalar(m.userData.size);
      scene.add(m);
      particles.push(m);
    }
  }

  function ripple(pos, color = 0xffffff) {
    const m = new THREE.Mesh(
      new THREE.RingGeometry(0.2, 0.28, 40),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false })
    );
    m.rotation.x = -Math.PI / 2;
    m.position.set(pos.x, -0.3, pos.z);
    scene.add(m);
    tween(0.9, (k) => { m.scale.setScalar(1 + k * 3.5); m.material.opacity = 0.9 * (1 - k); }, easeOut).then(() => scene.remove(m));
  }

  function breakTile(x, y) {
    const o = tileObjs.get(y * board.w + x);
    if (!o) return;
    const p = cell(x, y);
    burst(p.clone().setY(0.05), { n: 9, color: 0xdff3fb, speed: 1.6, up: 2.2, life: 0.8, geo: shardGeo });
    sfx.crack();
    setTimeout(() => sfx.shatter(), 120);
    tween(0.45, (k) => {
      o.group.position.y = -0.55 * k;
      o.group.scale.setScalar(1 - 0.25 * k);
    }, easeIn).then(() => { o.group.visible = false; ripple(p, 0xeaf7fd); });
  }

  // ---------- การเดิน ----------
  function face(dir, instant = false) {
    let target = YAW[dir];
    const cur = penguin.rotation.y;
    while (target - cur > Math.PI) target -= Math.PI * 2;
    while (target - cur < -Math.PI) target += Math.PI * 2;
    yawTarget = target;
    if (instant) penguin.rotation.y = target;
  }

  async function playMove(res) {
    const steps = res.steps;
    const moveIdx = steps.map((s, i) => (s.kind === 'crack' || s.kind === 'warpOut' ? -1 : i)).filter((i) => i >= 0);
    const first = moveIdx[0];
    const last = moveIdx[moveIdx.length - 1];
    const body = penguin.userData.body;
    face(steps[0].dir);
    leanTarget = 0.55;
    sfx.slideStart();

    for (let i = 0; i < steps.length; i++) {
      const s = steps[i];
      if (s.kind === 'crack') { breakTile(s.x, s.y); continue; }
      if (s.kind === 'warpOut') {
        penguin.position.copy(cell(s.x, s.y));
        burst(penguin.position.clone().setY(0.2), { n: 10, color: 0xf3eaff, speed: 1.2, up: 1.5, life: 0.5 });
        await tween(0.18, (k) => penguin.scale.setScalar(Math.max(0.001, k)), easeOut);
        continue;
      }
      const from = penguin.position.clone();
      const to = cell(s.x, s.y);
      const isLast = i === last;
      let dur = 0.075;
      let ease = (k) => k;
      if (isLast) { dur = i === first ? 0.24 : 0.17; ease = i === first ? easeInOut : easeOut; }
      else if (i === first) { dur = 0.11; ease = easeIn; }
      await tween(dur, (k) => penguin.position.lerpVectors(from, to, ease(k)));

      if (s.kind === 'arrow') {
        face(s.dir);
        sfx.arrow();
        const a = animated.find((o) => o.kind === 'arrow' && o.obj.parent.parent === tileObjs.get(s.y * board.w + s.x)?.group);
        if (a) a.kick = 1;
      } else if (s.kind === 'warpIn') {
        sfx.warp();
        await tween(0.16, (k) => penguin.scale.setScalar(Math.max(0.001, 1 - k)), easeIn);
      } else if (s.kind === 'snow') {
        sfx.snow();
        burst(to.clone().setY(0.15), { n: 14, color: 0xffffff, speed: 1.3, up: 1.6, life: 0.6 });
      }
    }
    sfx.slideStop();
    leanTarget = 0;
    const lastStep = steps[steps.length - 1];

    if (res.outcome === 'win') {
      sfx.chomp();
      burst(fish.position.clone().setY(0.35), { n: 22, color: 0xffc9a8, speed: 2.2, up: 3, life: 0.9 });
      tween(0.25, (k) => fish.scale.setScalar(Math.max(0.001, 1 - k)), easeIn).then(() => { fish.visible = false; });
      yawTarget = penguin.rotation.y + Math.PI * 2;
      const y0 = penguin.position.y;
      await tween(0.6, (k) => { penguin.position.y = y0 + Math.sin(k * Math.PI) * 0.7; }, (k) => k);
      yawTarget = YAW.down + Math.round((penguin.rotation.y - YAW.down) / (Math.PI * 2)) * Math.PI * 2;
      await squash(body, 0.25);
      for (let i = 0; i < 3; i++) {
        const cols = [0xffb3cf, 0x8fe3c9, 0xc8a8f5, 0xffe08a];
        burst(penguin.position.clone().setY(1), { n: 12, color: cols[i % 4], speed: 2.5, up: 3.5, life: 1.2 });
      }
    } else if (res.outcome === 'fall') {
      sfx.splash();
      const p = penguin.position.clone();
      ripple(p);
      setTimeout(() => ripple(p), 180);
      burst(p.clone().setY(-0.2), { n: 18, color: 0xe8f8ff, speed: 1.5, up: 3.2, life: 0.9 });
      await tween(0.6, (k) => {
        penguin.position.y = -1.1 * k;
        body.rotation.z = Math.sin(k * 14) * 0.3 * (1 - k);
      }, easeIn);
      penguin.visible = false;
    } else if (lastStep.kind === 'snow') {
      await squash(body, 0.18);
    } else {
      sfx.bump();
      shake = 0.12;
      await squash(body, 0.3);
    }
  }

  function squash(body, amt) {
    return tween(0.32, (k) => {
      const s = Math.sin(k * Math.PI) * amt * (1 - k * 0.5);
      body.scale.set(1 + s * 0.6, 1 - s, 1 + s * 0.6);
    }).then(() => body.scale.setScalar(1));
  }

  // เดินไม่ได้ — หันไปทางนั้นแล้วสะดุ้งเบา ๆ
  function nudge(dir) {
    face(dir);
    const body = penguin.userData.body;
    tween(0.25, (k) => { body.rotation.x = Math.sin(k * Math.PI) * 0.25; }).then(() => { body.rotation.x = 0; });
  }

  // ---------- กล้อง ----------
  function fitCamera() {
    if (!board) return;
    const aspect = window.innerWidth / window.innerHeight;
    camera.aspect = aspect;
    camera.fov = aspect < 0.8 ? 42 : 36;
    const hw = (board.w + 0.8) / 2;
    const hh = (board.h + 0.8) / 2;
    const elev = 0.9; // มุมเงยของกล้อง (เรเดียน)
    const corners = [[-hw, 0, -hh], [hw, 0, -hh], [-hw, 0, hh], [hw, 0, hh], [-hw, 0.9, -hh], [hw, 0.9, -hh]]
      .map((c) => new THREE.Vector3(...c));
    // พื้นที่ว่างสำหรับ HUD บน/ล่าง
    const topLim = 0.66;
    const botLim = -0.74;
    const xLim = 0.9;
    let dist = 12;
    const target = new THREE.Vector3(0, 0, 0);
    for (let it = 0; it < 30; it++) {
      camera.position.set(0, Math.sin(elev) * dist, Math.cos(elev) * dist).add(target);
      camera.lookAt(target);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      let maxX = 0, maxY = -9, minY = 9;
      for (const c of corners) {
        const p = c.clone().project(camera);
        maxX = Math.max(maxX, Math.abs(p.x));
        maxY = Math.max(maxY, p.y);
        minY = Math.min(minY, p.y);
      }
      // เลื่อนจุดมองให้กระดานอยู่กลางช่องว่าง แล้วปรับระยะ
      const midErr = (maxY + minY) / 2 - (topLim + botLim) / 2;
      target.z -= midErr * dist * 0.25;
      const scale = Math.max(maxX / xLim, (maxY - minY) / (topLim - botLim));
      dist *= 1 + (scale - 1) * 0.6;
    }
    camFit = { dist, target, elev };
    scene.fog.near = dist + 4;
    scene.fog.far = dist + 32;
  }

  function resize() {
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    fitCamera();
  }
  window.addEventListener('resize', resize);
  resize();

  // ---------- ลูปหลัก ----------
  const clock = new THREE.Clock();
  function frame() {
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;

    for (let i = tweens.length - 1; i >= 0; i--) {
      const tw = tweens[i];
      tw.t += dt;
      const k = Math.min(1, tw.t / tw.dur);
      tw.fn(tw.ease(k));
      if (k >= 1) { tweens.splice(i, 1); tw.res(); }
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const m = particles[i];
      const u = m.userData;
      u.t += dt;
      u.v.y -= 7 * dt;
      m.position.addScaledVector(u.v, dt);
      m.rotation.x += u.spin * dt;
      m.rotation.y += u.spin * dt;
      const k = u.t / u.life;
      m.material.opacity = 1 - k * k;
      if (k >= 1) { scene.remove(m); m.material.dispose(); particles.splice(i, 1); }
    }

    // เพนกวิน: หันตัว เอนตัว หายใจ
    penguin.rotation.y += (yawTarget - penguin.rotation.y) * Math.min(1, dt * 14);
    const body = penguin.userData.body;
    body.rotation.x += (leanTarget - body.rotation.x) * Math.min(1, dt * 12);
    idleT += dt;
    const flipL = body.getObjectByName('flipL');
    const flipR = body.getObjectByName('flipR');
    const flap = leanTarget > 0 ? 0.9 : 0.35 + Math.sin(idleT * 2.2) * 0.06;
    flipL.rotation.z += (-flap - flipL.rotation.z) * Math.min(1, dt * 10);
    flipR.rotation.z += (flap - flipR.rotation.z) * Math.min(1, dt * 10);

    // ปลา
    fish.userData.inner.position.y = 0.38 + Math.sin(t * 2.4) * 0.07;
    fish.userData.inner.rotation.y = t * 1.3;
    fish.userData.inner.rotation.z = Math.sin(t * 5) * 0.15;
    fish.userData.glow.material.opacity = 0.4 + Math.sin(t * 3) * 0.15;

    for (const a of animated) {
      if (a.kind === 'warp') {
        a.obj.rotation.z = -t * 2.2 * (a.phase % 2 ? 1 : -1);
        a.ring.position.y = 0.06 + Math.sin(t * 2 + a.phase) * 0.03;
      } else if (a.kind === 'arrow') {
        a.kick = Math.max(0, (a.kick || 0) - dt * 3);
        const s = 0.8 + Math.sin(t * 3 + a.phase) * 0.04 + a.kick * 0.25;
        a.obj.scale.setScalar(s);
      }
    }

    for (const f of floes) {
      f.position.y = -0.3 + Math.sin(t * 0.8 + f.userData.phase) * 0.04;
      f.rotation.y += dt * 0.02;
    }

    const pos = snowGeo.attributes.position.array;
    for (let i = 0; i < SNOW_N; i++) {
      pos[i * 3 + 1] -= sv[i] * dt;
      pos[i * 3] += Math.sin(t * 0.7 + i) * dt * 0.15;
      if (pos[i * 3 + 1] < -0.3) pos[i * 3 + 1] = 13;
    }
    snowGeo.attributes.position.needsUpdate = true;

    // กล้อง
    if (mode === 'orbit') azimuth += dt * 0.12;
    else azimuth += (0 - azimuth) * Math.min(1, dt * 3);
    if (mode !== 'orbit' && Math.abs(azimuth) < 1e-4) azimuth = 0;
    const { dist, target, elev } = camFit;
    const d = mode === 'orbit' ? dist * 1.08 : dist;
    const horiz = Math.cos(elev) * d;
    camera.position.set(
      target.x + Math.sin(azimuth) * horiz,
      target.y + Math.sin(elev) * d,
      target.z + Math.cos(azimuth) * horiz
    );
    camera.lookAt(target);
    if (shake > 0) {
      shake = Math.max(0, shake - dt);
      camera.position.x += (Math.random() - 0.5) * shake * 0.5;
      camera.position.y += (Math.random() - 0.5) * shake * 0.5;
    }

    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  return {
    buildLevel,
    sync,
    playMove,
    nudge,
    face,
    setMode(m) {
      // ตอนออกจากโหมดหมุน ให้หมุนกลับทางที่สั้นที่สุด
      if (m !== 'orbit') azimuth = Math.atan2(Math.sin(azimuth), Math.cos(azimuth));
      mode = m;
    },
    get busyTweens() { return tweens.length; },
  };
}
