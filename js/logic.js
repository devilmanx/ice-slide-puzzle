// กติกาของเกม (ไม่มีการวาดภาพ) — ใช้ร่วมกันทั้งในเกมและใน tools/solve.mjs
//
// สัญลักษณ์ในแผนที่ด่าน:
//   .  น้ำแข็ง         #  ก้อนหิน (ชนแล้วหยุด)
//   P  จุดเริ่มเพนกวิน   F  ปลา (เป้าหมาย — ไถลผ่านก็กินเลย)
//   S  กองหิมะ (หยุดบนช่องนี้)
//   C  น้ำแข็งร้าว (ผ่านได้ครั้งเดียว ออกจากช่องแล้วจะแตกเป็นหลุมน้ำ)
//   W  หลุมน้ำ (ตกแล้วแพ้)
//   ^ v < >  ลูกศร (บังคับเปลี่ยนทิศ)
//   1-9  วาร์ป (เข้าช่องหนึ่ง โผล่อีกช่องที่เลขเดียวกัน แล้วไถลต่อในทิศเดิม)

export const DIRS = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
};

const ARROWS = { '^': 'up', v: 'down', '<': 'left', '>': 'right' };

export function parseLevel(level) {
  const rows = level.map;
  const h = rows.length;
  const w = rows[0].length;
  const tiles = [];
  let start = null;
  let fish = null;
  const warpCells = {};
  const cracked = []; // index ของช่องน้ำแข็งร้าว → bit ตำแหน่งที่เท่าไร

  for (let y = 0; y < h; y++) {
    if (rows[y].length !== w) throw new Error(`${level.name}: แถว ${y} ยาวไม่เท่ากัน`);
    for (let x = 0; x < w; x++) {
      let c = rows[y][x];
      if (c === 'P') { start = { x, y }; c = '.'; }
      if (c === 'F') { fish = { x, y }; c = '.'; }
      if (/[1-9]/.test(c)) (warpCells[c] ||= []).push(y * w + x);
      if (c === 'C') cracked.push(y * w + x);
      tiles.push(c);
    }
  }
  if (!start || !fish) throw new Error(`${level.name}: ต้องมี P และ F`);

  const warpPartner = new Map();
  for (const [k, cells] of Object.entries(warpCells)) {
    if (cells.length !== 2) throw new Error(`${level.name}: วาร์ป ${k} ต้องมีคู่`);
    warpPartner.set(cells[0], cells[1]);
    warpPartner.set(cells[1], cells[0]);
  }
  const crackBit = new Map(cracked.map((idx, i) => [idx, i]));
  return { w, h, tiles, start, fish, warpPartner, crackBit };
}

// สถานะ = { x, y, broken } โดย broken เป็น bitmask ของน้ำแข็งร้าวที่แตกแล้ว
export function initialState(board) {
  return { x: board.start.x, y: board.start.y, broken: 0 };
}

export function isWater(board, idx, broken) {
  const t = board.tiles[idx];
  if (t === 'W') return true;
  if (t === 'C') return (broken >> board.crackBit.get(idx)) & 1;
  return false;
}

// เดินหนึ่งครั้ง คืนค่า { moved, outcome, state, steps }
//   outcome: 'stop' | 'win' | 'fall'
//   steps: ลำดับเหตุการณ์สำหรับแอนิเมชัน { x, y, kind, dir }
//     kind: 'slide' | 'arrow' | 'warpIn' | 'warpOut' | 'crack'(ช่องที่เพิ่งแตก) | 'snow' | 'fish' | 'fall'
export function simulate(board, state, dir) {
  const { w, h, tiles } = board;
  let { x, y, broken } = state;
  let d = dir;
  const steps = [];
  let moved = false;
  let outcome = 'stop';
  const turns = new Set(); // กันวนไม่รู้จบระหว่างลูกศร/วาร์ป: เจอช่อง+ทิศซ้ำ → หยุด

  for (let guard = 0; guard < 400; guard++) {
    const [dx, dy] = DIRS[d];
    const nx = x + dx;
    const ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= w || ny >= h || tiles[ny * w + nx] === '#') break;

    // ออกจากช่องน้ำแข็งร้าว → แตก
    const here = y * w + x;
    if (tiles[here] === 'C' && !((broken >> board.crackBit.get(here)) & 1)) {
      broken |= 1 << board.crackBit.get(here);
      steps.push({ x, y, kind: 'crack', dir: d });
    }

    x = nx; y = ny; moved = true;
    const idx = y * w + x;
    const t = tiles[idx];

    if (isWater(board, idx, broken)) { steps.push({ x, y, kind: 'fall', dir: d }); outcome = 'fall'; break; }
    if (x === board.fish.x && y === board.fish.y) { steps.push({ x, y, kind: 'fish', dir: d }); outcome = 'win'; break; }
    if (t === 'S') { steps.push({ x, y, kind: 'snow', dir: d }); break; }
    if (ARROWS[t] || board.warpPartner.has(idx)) {
      const k = `${idx},${d}`;
      if (turns.has(k)) { steps.push({ x, y, kind: 'slide', dir: d }); break; }
      turns.add(k);
    }
    if (ARROWS[t]) { d = ARROWS[t]; steps.push({ x, y, kind: 'arrow', dir: d }); continue; }
    if (board.warpPartner.has(idx)) {
      steps.push({ x, y, kind: 'warpIn', dir: d });
      const p = board.warpPartner.get(idx);
      x = p % w; y = Math.floor(p / w);
      steps.push({ x, y, kind: 'warpOut', dir: d });
      continue;
    }
    steps.push({ x, y, kind: 'slide', dir: d });
  }

  return { moved, outcome, state: { x, y, broken }, steps };
}

// BFS หาจำนวนก้าวน้อยที่สุด (ใช้ทั้งใน solver และเป็นค่า par ในเกม)
export function solve(board) {
  const s0 = initialState(board);
  const key = (s) => `${s.x},${s.y},${s.broken}`;
  const seen = new Map([[key(s0), null]]);
  let frontier = [s0];
  for (let depth = 1; frontier.length && depth < 60; depth++) {
    const next = [];
    for (const s of frontier) {
      for (const dir of Object.keys(DIRS)) {
        const r = simulate(board, s, dir);
        if (!r.moved || r.outcome === 'fall') continue;
        const k = key(r.state);
        if (seen.has(k)) continue;
        seen.set(k, { prev: key(s), dir });
        if (r.outcome === 'win') {
          const path = [];
          for (let c = k; seen.get(c); c = seen.get(c).prev) path.unshift(seen.get(c).dir);
          return { moves: depth, path, states: seen.size };
        }
        next.push(r.state);
      }
    }
    frontier = next;
  }
  return null;
}
