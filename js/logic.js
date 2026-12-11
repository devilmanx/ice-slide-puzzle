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
//   B  ก้อนน้ำแข็ง — ไถลไปชนแล้วก้อนจะไถลต่อไปเองจนชนอะไร (เพนกวินหยุดที่เดิม)
//      ก้อนตกหลุมน้ำ = ถมหลุมกลายเป็นทางเดิน · ก้อนหยุดบนกองหิมะ
//      ก้อนไปต่อไม่ได้ถ้าเจอ หิน ขอบ ก้อนอื่น ปลา วาร์ป หรือประตู (ไม่ว่าเปิดหรือปิด)
//   o  สวิตช์ — เพนกวินไถลผ่าน/หยุดบนสวิตช์ทีไร ประตูทุกบานสลับเปิด↔ปิด
//   G  ประตูที่เริ่มแบบปิด (เหมือนหิน)   g  ประตูที่เริ่มแบบเปิด (เหมือนน้ำแข็ง)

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
  const blocks = [];

  for (let y = 0; y < h; y++) {
    if (rows[y].length !== w) throw new Error(`${level.name}: แถว ${y} ยาวไม่เท่ากัน`);
    for (let x = 0; x < w; x++) {
      let c = rows[y][x];
      if (c === 'P') { start = { x, y }; c = '.'; }
      if (c === 'F') { fish = { x, y }; c = '.'; }
      if (c === 'B') { blocks.push(y * w + x); c = '.'; }
      if (/[1-9]/.test(c)) (warpCells[c] ||= []).push(y * w + x);
      if (c === 'C') cracked.push(y * w + x);
      tiles.push(c);
    }
  }
  if (!start || !fish) throw new Error(`${level.name}: ต้องมี P และ F`);
  if (cracked.length > 30) throw new Error(`${level.name}: น้ำแข็งร้าวได้ไม่เกิน 30 ช่อง`);

  const warpPartner = new Map();
  for (const [k, cells] of Object.entries(warpCells)) {
    if (cells.length !== 2) throw new Error(`${level.name}: วาร์ป ${k} ต้องมีคู่`);
    warpPartner.set(cells[0], cells[1]);
    warpPartner.set(cells[1], cells[0]);
  }
  const crackBit = new Map(cracked.map((idx, i) => [idx, i]));
  return { w, h, tiles, start, fish, warpPartner, crackBit, blocks };
}

// สถานะ = { x, y, broken, blocks, filled, sw }
//   broken: bitmask ของน้ำแข็งร้าวที่แตกแล้ว
//   blocks: index ของก้อนน้ำแข็ง (เรียงจากน้อยไปมาก)
//   filled: index ของหลุมน้ำที่ถูกก้อนน้ำแข็งถมแล้ว (เรียง)
//   sw: 0/1 — สวิตช์ถูกเหยียบเป็นจำนวนคี่หรือคู่
export function initialState(board) {
  return { x: board.start.x, y: board.start.y, broken: 0, blocks: [...board.blocks].sort((a, b) => a - b), filled: [], sw: 0 };
}

export const stateKey = (s) => `${s.x},${s.y},${s.broken},${s.blocks.join('.')},${s.filled.join('.')},${s.sw}`;

export function isWater(board, idx, broken, filled = null) {
  if (filled && filled.has(idx)) return false;
  const t = board.tiles[idx];
  if (t === 'W') return true;
  if (t === 'C') return (broken >> board.crackBit.get(idx)) & 1;
  return false;
}

export const isGateClosed = (t, sw) => (t === 'G' && !sw) || (t === 'g' && sw);

// เดินหนึ่งครั้ง คืนค่า { moved, outcome, state, steps }
//   outcome: 'stop' | 'win' | 'fall'
//   steps: ลำดับเหตุการณ์สำหรับแอนิเมชัน { x, y, kind, dir, ... }
//     kind: 'slide' | 'arrow' | 'warpIn' | 'warpOut' | 'crack'(ช่องที่เพิ่งแตก) | 'snow' | 'fish' | 'fall'
//           'switch' (ไถลผ่านสวิตช์ — มี sw ใหม่) | 'push' (ผลักก้อน — มี from, to, fill)
export function simulate(board, state, dir) {
  const { w, h, tiles } = board;
  let { x, y, broken, sw } = state;
  const blocks = new Set(state.blocks);
  const filled = new Set(state.filled);
  let d = dir;
  const steps = [];
  let moved = false;
  let outcome = 'stop';
  const turns = new Set(); // กันวนไม่รู้จบระหว่างลูกศร/วาร์ป: เจอช่อง+ทิศ+สวิตช์ซ้ำ → หยุด
  const inside = (cx, cy) => cx >= 0 && cy >= 0 && cx < w && cy < h;

  // ก้อนน้ำแข็งไถลจาก from ไปทาง d — คืน { to, fill } หรือ null ถ้าขยับไม่ได้
  const push = (from) => {
    const [dx, dy] = DIRS[d];
    let cx = from % w;
    let cy = Math.floor(from / w);
    for (;;) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!inside(nx, ny)) break;
      const n = ny * w + nx;
      const t = tiles[n];
      if (t === '#' || t === 'G' || t === 'g' || board.warpPartner.has(n) || blocks.has(n)) break;
      if (nx === board.fish.x && ny === board.fish.y) break;
      if (isWater(board, n, broken, filled)) {
        blocks.delete(from);
        filled.add(n);
        return { to: n, fill: true };
      }
      cx = nx; cy = ny;
      if (t === 'S') break;
    }
    const to = cy * w + cx;
    if (to === from) return null;
    blocks.delete(from);
    blocks.add(to);
    return { to, fill: false };
  };

  for (let guard = 0; guard < 400; guard++) {
    const [dx, dy] = DIRS[d];
    const nx = x + dx;
    const ny = y + dy;
    if (!inside(nx, ny)) break;
    const nidx = ny * w + nx;
    if (tiles[nidx] === '#' || isGateClosed(tiles[nidx], sw)) break;
    if (blocks.has(nidx)) {
      const r = push(nidx);
      if (r) { moved = true; steps.push({ x, y, kind: 'push', dir: d, from: nidx, to: r.to, fill: r.fill }); }
      break;
    }

    // ออกจากช่องน้ำแข็งร้าว → แตก
    const here = y * w + x;
    if (tiles[here] === 'C' && !filled.has(here) && !((broken >> board.crackBit.get(here)) & 1)) {
      broken |= 1 << board.crackBit.get(here);
      steps.push({ x, y, kind: 'crack', dir: d });
    }

    x = nx; y = ny; moved = true;
    const idx = nidx;
    const t = tiles[idx];

    if (isWater(board, idx, broken, filled)) { steps.push({ x, y, kind: 'fall', dir: d }); outcome = 'fall'; break; }
    if (x === board.fish.x && y === board.fish.y) { steps.push({ x, y, kind: 'fish', dir: d }); outcome = 'win'; break; }
    if (t === 'S') { steps.push({ x, y, kind: 'snow', dir: d }); break; }
    if (t === 'o') { sw ^= 1; steps.push({ x, y, kind: 'switch', dir: d, sw }); continue; }
    if (ARROWS[t] || board.warpPartner.has(idx)) {
      const k = `${idx},${d},${sw}`;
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

  const sorted = (set) => [...set].sort((a, b) => a - b);
  return { moved, outcome, state: { x, y, broken, blocks: sorted(blocks), filled: sorted(filled), sw }, steps };
}

// BFS หาจำนวนก้าวน้อยที่สุด (ใช้ทั้งใน solver และเป็นค่า par ในเกม)
export function solve(board) {
  const s0 = initialState(board);
  const key = stateKey;
  const seen = new Map([[key(s0), null]]);
  let frontier = [s0];
  for (let depth = 1; frontier.length && depth < 80; depth++) {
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
