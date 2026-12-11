// ตรวจว่าทุกด่านเล่นผ่านได้ และหาจำนวนก้าวน้อยที่สุด (par)
//   node tools/solve.mjs
import { LEVELS } from '../js/levels.js';
import { parseLevel, solve } from '../js/logic.js';

const ARROW = { up: '↑', down: '↓', left: '←', right: '→' };
let ok = true;

LEVELS.forEach((lv, i) => {
  const r = solve(parseLevel(lv));
  if (!r) {
    ok = false;
    console.log(`ด่าน ${i + 1} "${lv.name}": ❌ เล่นไม่ผ่าน`);
    return;
  }
  const parMsg = lv.par === r.moves ? '' : `  ⚠ par ในไฟล์ = ${lv.par} (ควรเป็น ${r.moves})`;
  if (lv.par !== r.moves) ok = false;
  console.log(`ด่าน ${i + 1} "${lv.name}": ${r.moves} ก้าว  ${r.path.map((d) => ARROW[d]).join(' ')}  (สถานะ ${r.states})${parMsg}`);
});

process.exit(ok ? 0 : 1);
