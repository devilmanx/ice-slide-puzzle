// โลก 3D ด้วย three.js: กระดานน้ำแข็ง เพนกวิน ปลา หิมะตก และแอนิเมชันการเดิน
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { sfx } from './audio.js';
import { makePenguin, makeFish } from './characters.js';

const C = {
  ice: 0xe6f6fc,
  ice2: 0xd6eff9,
  bank: 0xf7f9ff,
  rock: 0xc9bfe3,
  water: 0x9fd8ee,
  snow: 0xffffff,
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

// สำเนา geometry ที่ย้าย/หมุน/ย่อขยายแล้ว (ไว้รวมเป็นเมชเดียว)
function placed(geo, pos, rot = [0, 0, 0], scl = [1, 1, 1]) {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(...pos),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
    new THREE.Vector3(...scl)
  );
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  return g.applyMatrix4(m);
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
  slot: () => canvasTex(128, (g, s) => {
    g.strokeStyle = 'rgba(160,130,230,0.85)';
    g.lineWidth = 7;
    g.setLineDash([14, 9]);
    g.lineJoin = 'round';
    g.strokeRect(10, 10, s - 20, s - 20);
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

// ---------- โลก ----------
export function createWorld(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  // ความละเอียดเริ่มที่ไม่เกิน 2x แล้วลดลงเองถ้า fps ไม่ถึง (ดู adaptQuality ในลูปหลัก)
  let pixelRatio = Math.min(window.devicePixelRatio, 2);
  renderer.setPixelRatio(pixelRatio);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // ของที่สร้างเงา (หิน หิมะ ขอบ) ไม่ขยับ → คำนวณเงาเฉพาะตอนสร้างด่าน
  renderer.shadowMap.autoUpdate = false;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; // แสงสะท้อนเฉพาะตัวละคร
  scene.fog = new THREE.Fog(0xece3f6, 20, 50);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);

  const hemi = new THREE.HemisphereLight(0xffffff, 0xb9e0f2, 1.6);
  scene.add(hemi);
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

  // แผ่นน้ำแข็งลอยรอบ ๆ — รวมเป็นเมชเดียว (วาดครั้งเดียว)
  const floeGeo = new RoundedBoxGeometry(1, 0.3, 1, 2, 0.1);
  const rnd = mulberry(42);
  const floeParts = [];
  for (let i = 0; i < 22; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 8 + rnd() * 14;
    const s = 0.5 + rnd() * 1.6;
    floeParts.push(placed(floeGeo, [Math.cos(a) * r, 0, Math.sin(a) * r], [0, rnd() * Math.PI, 0], [s, 1, s * (0.6 + rnd() * 0.6)]));
  }
  const floes = new THREE.Mesh(mergeGeometries(floeParts), std(C.ice, { roughness: 0.3 }));
  floeParts.forEach((g) => g.dispose());
  floes.position.y = -0.28;
  scene.add(floes);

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
  const arrowMat = new THREE.MeshBasicMaterial({ map: arrowTex, transparent: true, depthWrite: false });
  // ก้อนน้ำแข็ง / สวิตช์ / ประตู
  const blockGeo = new RoundedBoxGeometry(0.84, 0.7, 0.84, 3, 0.12);
  const blockColor = new THREE.Color(0x8fd3f7);
  const filledColor = new THREE.Color(0xd9f1fb);
  const buttonGeo = new THREE.CylinderGeometry(0.27, 0.3, 0.1, 32);
  const buttonRimGeo = new THREE.TorusGeometry(0.31, 0.03, 8, 40);
  const switchMat = new THREE.MeshPhysicalMaterial({ color: 0xffa8c8, roughness: 0.35, clearcoat: 1, emissive: 0xffa8c8, emissiveIntensity: 0.25 });
  const SWITCH_COLORS = [new THREE.Color(0xffa8c8), new THREE.Color(0x8fe3c9)];
  const gateGeo = new RoundedBoxGeometry(0.92, 0.56, 0.92, 3, 0.1);
  const gateMat = new THREE.MeshPhysicalMaterial({ color: 0xb39af0, roughness: 0.3, clearcoat: 1, emissive: 0x9c7fe8, emissiveIntensity: 0.18 });
  const slotMat = new THREE.MeshBasicMaterial({ map: TEX.slot(), transparent: true, depthWrite: false });
  for (const m of [switchMat, gateMat]) { m.envMap = envTex; m.envMapIntensity = 0.5; }
  const GATE_UP = 0.28;
  const GATE_DOWN = -0.32;
  const ringGeo = new THREE.TorusGeometry(0.33, 0.055, 12, 40);
  const discGeo = new THREE.CircleGeometry(0.3, 32);
  const warpMats = C.warps.map((col) => ({
    ringMat: std(col, { emissive: col, emissiveIntensity: 0.45, roughness: 0.3 }),
    discMat: new THREE.MeshBasicMaterial({ map: swirlTex, color: col, transparent: true, depthWrite: false }),
  }));

  const penguin = makePenguin();
  const fish = makeFish();
  fish.userData.inner.scale.setScalar(1.3);
  for (const ch of [penguin, fish]) {
    ch.traverse((o) => {
      if (o.material && o.material.isMeshStandardMaterial) { o.material.envMap = envTex; o.material.envMapIntensity = 0.55; }
      o.castShadow = false; // เงาแบบคำนวณครั้งเดียว — ตัวละครใช้เงานุ่มใต้ตัวแทน
    });
  }
  scene.add(penguin, fish);
  const flippers = { flipL: penguin.getObjectByName('flipL'), flipR: penguin.getObjectByName('flipR') };

  let board = null;
  let tileObjs = new Map(); // idx → { group, kind }
  let crackMats = [];
  const CRACK_DAY = new THREE.Color(0xcfe9f7);
  const CRACK_NIGHT = new THREE.Color(0x9cbbe4);
  let nightK = 0;
  let blockMeshes = []; // ก้อนน้ำแข็ง (userData.idx = ช่องที่อยู่, userData.filled = ถมหลุมแล้ว)
  let gates = []; // { mesh, kind: 'G'|'g' }
  let switches = []; // { button }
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

  let levelTrash = []; // geometry/material ที่สร้างเฉพาะด่าน — ทิ้งตอนเปลี่ยนด่าน
  function clearBoard() {
    for (const c of [...boardGroup.children]) boardGroup.remove(c);
    levelTrash.forEach((x) => x.dispose());
    levelTrash = [];
    tileObjs = new Map();
    blockMeshes = [];
    crackMats = [];
    gates = [];
    switches = [];
    animated.length = 0;
  }

  function buildLevel(b) {
    board = b;
    clearBoard();
    const rr = mulberry(b.w * 31 + b.h * 7 + b.tiles.join('').length);
    // ของที่ไม่ขยับ รวมเป็นเมชเดียวต่อวัสดุ → วาดไม่กี่ครั้งต่อเฟรมแทนหลายร้อยครั้ง
    const statics = new Map();
    const addStatic = (mat, geo, pos, rot, scl) => {
      if (!statics.has(mat)) statics.set(mat, []);
      statics.get(mat).push(placed(geo, pos, rot, scl));
    };
    for (let y = 0; y < b.h; y++) {
      for (let x = 0; x < b.w; x++) {
        const idx = y * b.w + x;
        const t = b.tiles[idx];
        if (t === 'W') continue;
        const c = cell(x, y);
        const at = (dx, dy, dz) => [c.x + dx, dy, c.z + dz];

        if (t === 'C') {
          // น้ำแข็งร้าวแยกชิ้นไว้ เพราะต้องแตกได้
          const g = new THREE.Group();
          g.position.copy(c);
          const mat = iceMats[0].clone();
          mat.color.lerpColors(CRACK_DAY, CRACK_NIGHT, nightK);
          crackMats.push(mat);
          const tile = new THREE.Mesh(tileGeo, mat);
          tile.position.y = -0.2;
          tile.receiveShadow = true;
          const dmat = new THREE.MeshBasicMaterial({ map: crackTex, transparent: true, depthWrite: false });
          const d = new THREE.Mesh(decalGeo, dmat);
          d.rotation.x = -Math.PI / 2;
          d.rotation.z = rr() * Math.PI * 2;
          d.position.y = 0.004;
          g.add(tile, d);
          levelTrash.push(mat, dmat);
          boardGroup.add(g);
          tileObjs.set(idx, { group: g, kind: t });
          continue;
        }

        addStatic(iceMats[(x + y) % 2], tileGeo, at(0, -0.2, 0));

        if (t === '#') {
          addStatic(rockMat, rockGeo, at(0, 0.2, 0), [rr() * 3, rr() * 3, rr() * 3], [1, 0.85 + rr() * 0.3, 1]);
          addStatic(snowMat, capGeo, at(0, 0.43, 0), [0, 0, 0], [1, 0.5, 1]);
        } else if (t === 'S') {
          addStatic(snowMat, moundGeo, at(0, 0, 0), [0, 0, 0], [1, 0.42, 1]);
          for (let i = 0; i < 3; i++) {
            const a = rr() * Math.PI * 2;
            const k = 0.6 + rr() * 0.4;
            addStatic(snowMat, capGeo, at(Math.cos(a) * 0.22, 0.05, Math.sin(a) * 0.22), [0, 0, 0], [k, k * 0.8, k]);
          }
        } else if (t === 'o') {
          const button = new THREE.Mesh(buttonGeo, switchMat);
          button.position.set(c.x, 0.05, c.z);
          const rim = new THREE.Mesh(buttonRimGeo, bankMat);
          rim.rotation.x = -Math.PI / 2;
          rim.position.set(c.x, 0.02, c.z);
          boardGroup.add(button, rim);
          switches.push({ button, idx });
        } else if (t === 'G' || t === 'g') {
          const slot = new THREE.Mesh(decalGeo, slotMat);
          slot.rotation.x = -Math.PI / 2;
          slot.position.set(c.x, 0.006, c.z);
          const gate = new THREE.Mesh(gateGeo, gateMat);
          gate.position.set(c.x, t === 'G' ? GATE_UP : GATE_DOWN, c.z);
          boardGroup.add(slot, gate);
          gates.push({ mesh: gate, kind: t });
        } else if (ARROW_CHAR[t]) {
          const g = new THREE.Group();
          g.position.copy(c);
          const holder = new THREE.Group();
          holder.rotation.y = ARROW_ANGLE[ARROW_CHAR[t]];
          const d = new THREE.Mesh(decalGeo, arrowMat);
          d.rotation.x = -Math.PI / 2;
          d.position.y = 0.005;
          d.scale.setScalar(0.8);
          holder.add(d);
          g.add(holder);
          boardGroup.add(g);
          tileObjs.set(idx, { group: g, kind: t });
          animated.push({ kind: 'arrow', obj: d, phase: x + y });
        } else if (/[1-9]/.test(t)) {
          const g = new THREE.Group();
          g.position.copy(c);
          const { ringMat, discMat } = warpMats[(+t - 1) % warpMats.length];
          const ring = new THREE.Mesh(ringGeo, ringMat);
          ring.rotation.x = -Math.PI / 2;
          ring.position.y = 0.06;
          const disc = new THREE.Mesh(discGeo, discMat);
          disc.rotation.x = -Math.PI / 2;
          disc.position.y = 0.01;
          g.add(ring, disc);
          boardGroup.add(g);
          tileObjs.set(idx, { group: g, kind: t });
          animated.push({ kind: 'warp', obj: disc, ring, phase: +t });
        }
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
    ]) addStatic(bankMat, geo, [x, -0.06, z]);
    sideX.dispose();
    sideZ.dispose();

    for (const [mat, parts] of statics) {
      const m = new THREE.Mesh(mergeGeometries(parts), mat);
      parts.forEach((g) => g.dispose());
      m.receiveShadow = true;
      m.castShadow = mat !== iceMats[0] && mat !== iceMats[1];
      boardGroup.add(m);
      levelTrash.push(m.geometry);
    }
    renderer.shadowMap.needsUpdate = true;

    for (let i = 0; i < b.blocks.length; i++) {
      const mat = new THREE.MeshPhysicalMaterial({ color: blockColor, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05, emissive: 0x6fc4f2, emissiveIntensity: 0.18 });
      mat.envMap = envTex;
      mat.envMapIntensity = 0.7;
      const m = new THREE.Mesh(blockGeo, mat);
      boardGroup.add(m);
      blockMeshes.push(m);
      levelTrash.push(mat);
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
    // ก้อนน้ำแข็ง: ก้อนที่ยังอยู่ก่อน แล้วตามด้วยก้อนที่ถมหลุมไปแล้ว
    const spots = [...state.blocks.map((i) => [i, false]), ...state.filled.map((i) => [i, true])];
    blockMeshes.forEach((m, k) => placeBlock(m, spots[k][0], spots[k][1]));
    setSwitch(state.sw, true);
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

  const idxCell = (i) => cell(i % board.w, Math.floor(i / board.w));

  function placeBlock(m, idx, filledHole) {
    m.userData.idx = idx;
    m.userData.filled = filledHole;
    m.position.copy(idxCell(idx)).setY(filledHole ? -0.35 : 0.35);
    m.material.color.copy(filledHole ? filledColor : blockColor);
    m.rotation.set(0, 0, 0);
  }

  function setSwitch(sw, instant = false) {
    for (const s of switches) s.button.material.color.copy(SWITCH_COLORS[sw]);
    switchMat.emissive.copy(SWITCH_COLORS[sw]);
    for (const g of gates) {
      const closed = (g.kind === 'G') !== !!sw;
      const y = closed ? GATE_UP : GATE_DOWN;
      if (instant) { g.mesh.position.y = y; continue; }
      const y0 = g.mesh.position.y;
      tween(0.3, (k) => { g.mesh.position.y = y0 + (y - y0) * k; }, easeInOut);
    }
  }

  async function pushBlock(s) {
    const m = blockMeshes.find((b) => b.userData.idx === s.from && !b.userData.filled);
    if (!m) return;
    const body = penguin.userData.body;
    sfx.push();
    tween(0.25, (k) => { body.rotation.x = Math.sin(k * Math.PI) * 0.35; }).then(() => { body.rotation.x = 0; });
    const from = m.position.clone();
    const to = idxCell(s.to).setY(0.35);
    const dist = from.distanceTo(to);
    await tween(0.1 + dist * 0.07, (k) => {
      m.position.lerpVectors(from, to, k);
      m.rotation.y = Math.sin(k * Math.PI) * 0.06;
    }, easeOut);
    m.userData.idx = s.to;
    if (s.fill) {
      sfx.splash();
      ripple(to);
      burst(to.clone().setY(0), { n: 14, color: 0xe8f8ff, speed: 1.4, up: 2.6, life: 0.8 });
      const c0 = m.material.color.clone();
      await tween(0.4, (k) => {
        m.position.y = 0.35 - 0.7 * k;
        m.material.color.lerpColors(c0, filledColor, k);
      }, easeIn);
      m.userData.filled = true;
    } else {
      sfx.bump();
      shake = 0.08;
    }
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
    const notMove = { crack: 1, warpOut: 1, push: 1 };
    const moveIdx = steps.map((s, i) => (notMove[s.kind] ? -1 : i)).filter((i) => i >= 0);
    const first = moveIdx[0];
    const last = moveIdx[moveIdx.length - 1];
    const body = penguin.userData.body;
    face(steps[0].dir);
    if (moveIdx.length) { leanTarget = 0.55; sfx.slideStart(); }

    for (let i = 0; i < steps.length; i++) {
      const s = steps[i];
      if (s.kind === 'crack') { breakTile(s.x, s.y); continue; }
      if (s.kind === 'push') continue; // เล่นหลังหยุดไถล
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
      } else if (s.kind === 'switch') {
        sfx.switchClick();
        const sb = switches.find((o) => o.idx === s.y * board.w + s.x);
        if (sb) tween(0.2, (k) => { sb.button.position.y = 0.05 - Math.sin(k * Math.PI) * 0.05; });
        setSwitch(s.sw);
        if (gates.length) setTimeout(() => sfx.gate(), 60);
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
    } else if (lastStep.kind === 'push') {
      await pushBlock(lastStep);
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
    const { flipL, flipR } = flippers;
    const flap = leanTarget > 0 ? 0.9 : 0.35 + Math.sin(idleT * 2.2) * 0.06;
    flipL.rotation.z += (-flap - flipL.rotation.z) * Math.min(1, dt * 10);
    flipR.rotation.z += (flap - flipR.rotation.z) * Math.min(1, dt * 10);

    // ปลา
    fish.userData.inner.position.y = 0.38 + Math.sin(t * 2.4) * 0.07;
    fish.userData.inner.rotation.y = t * 0.9;
    fish.userData.update(dt, t);
    penguin.userData.update(dt, t, leanTarget > 0);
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

    floes.position.y = -0.29 + Math.sin(t * 0.8) * 0.015;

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

    const cpu0 = performance.now();
    renderer.render(scene, camera);
    adaptQuality(cpu0);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // ---------- ปรับคุณภาพอัตโนมัติ + ตัววัด fps (เปิดด้วย ?fps ท้าย URL) ----------
  const fpsBox = /[?&]fps\b/.test(location.search) ? document.createElement('div') : null;
  if (fpsBox) {
    fpsBox.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:99;padding:6px 9px;border-radius:10px;' +
      'background:rgba(30,35,60,.75);color:#fff;font:12px/1.35 monospace;pointer-events:none;white-space:pre';
    document.body.appendChild(fpsBox);
  }
  let winStart = performance.now();
  let winFrames = 0;
  let renderMs = 0;
  let warmup = 3; // วินาทีแรกมีการคอมไพล์ shader — ยังไม่นับ
  function adaptQuality(cpu0) {
    const now = performance.now();
    renderMs += now - cpu0;
    winFrames++;
    const span = now - winStart;
    if (span < 1000) return;
    const fps = (winFrames * 1000) / span;
    if (fpsBox) {
      fpsBox.textContent = `${fps.toFixed(0)} fps\nrender ${(renderMs / winFrames).toFixed(1)} ms\n` +
        `calls ${renderer.info.render.calls}  dpr ${pixelRatio.toFixed(2)}`;
    }
    if (warmup > 0) warmup--;
    else if (fps < 50 && pixelRatio > 1 && !document.hidden) {
      // ลดความละเอียดทีละขั้นจนกว่าจะลื่น (ไม่ปรับกลับขึ้น เพื่อไม่ให้แกว่ง)
      pixelRatio = Math.max(1, pixelRatio - 0.25);
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(window.innerWidth, window.innerHeight, false);
      warmup = 1;
    }
    winStart = now;
    winFrames = 0;
    renderMs = 0;
  }

  // ---------- โหมดกลางคืน ----------
  // แต่ละรายการ: สีหรือค่าตัวเลขของกลางวัน → กลางคืน แล้วค่อย ๆ ไล่ระหว่างกัน
  const lantern = new THREE.PointLight(0xffd59a, 0, 5, 1.4); // ตะเกียงอุ่น ๆ ส่องตามเพนกวิน
  lantern.position.set(0, 1.4, 0.35);
  penguin.add(lantern);
  const col = (c, day, night) => ({ c, day: new THREE.Color(day), night: new THREE.Color(night) });
  const num = (o, k, day, night) => ({ o, k, day, night });
  const nightColors = [
    col(hemi.color, 0xffffff, 0x8f9ee0),
    col(hemi.groundColor, 0xb9e0f2, 0x1d2848),
    col(sun.color, 0xfff3ea, 0xbfd0ff),
    col(scene.fog.color, 0xece3f6, 0x1c2140),
    col(water.material.color, C.water, 0x1f3b63),
    col(floes.material.color, C.ice, 0x8fadd6),
    col(iceMats[0].color, C.ice, 0xa9c4ea),
    col(iceMats[1].color, C.ice2, 0x9bb8e0),
    col(rockMat.color, C.rock, 0x8f86bd),
    col(snowMat.color, C.snow, 0xe4eaff),
    col(bankMat.color, C.bank, 0xd2ddf6),
    col(filledColor, 0xd9f1fb, 0xa9c4ea),
    ...warpMats.map((w, i) => col(w.ringMat.emissive, C.warps[i], C.warps[i])),
  ];
  const nightNums = [
    num(hemi, 'intensity', 1.6, 1.05),
    num(sun, 'intensity', 1.7, 0.95),
    num(lantern, 'intensity', 0, 2.6),
    ...warpMats.map((w) => num(w.ringMat, 'emissiveIntensity', 0.45, 1.1)),
    num(gateMat, 'emissiveIntensity', 0.18, 0.5),
    num(switchMat, 'emissiveIntensity', 0.25, 0.7),
  ];
  function applyNight(k) {
    nightK = k;
    for (const e of nightColors) e.c.lerpColors(e.day, e.night, k);
    for (const e of nightNums) e.o[e.k] = e.day + (e.night - e.day) * k;
    for (const m of crackMats) m.color.lerpColors(CRACK_DAY, CRACK_NIGHT, k);
    for (const m of blockMeshes) if (m.userData.filled) m.material.color.copy(filledColor);
  }
  function setNight(on, instant = false) {
    const to = on ? 1 : 0;
    if (instant) { applyNight(to); return; }
    const from = nightK;
    tween(0.9, (k) => applyNight(from + (to - from) * k), easeInOut);
  }

  return {
    buildLevel,
    setNight,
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
