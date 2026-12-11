// ตัวละคร: เพนกวินและปลา — ปั้นด้วยโค้ดทั้งหมด (ไม่มีไฟล์โมเดล)
// ตัวหลักเป็นทรงหมุน (LatheGeometry) ชิ้นเดียว แล้ววาดลายลง texture ด้วย canvas
import * as THREE from 'three';

function canvasTex(w, h, draw) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// วาดวงรีบน texture ของทรงหมุน (u = รอบตัว, v = ความสูงจากล่างขึ้นบน)
function ellipseUV(g, w, h, u, v, ru, rv, fill) {
  g.fillStyle = fill;
  g.beginPath();
  g.ellipse(u * w, (1 - v) * h, ru * w, rv * h, 0, 0, Math.PI * 2);
  g.fill();
}

function softDot(g, w, h, u, v, r, rgb, a) {
  const x = u * w;
  const y = (1 - v) * h;
  const grd = g.createRadialGradient(x, y, 0, x, y, r * w);
  grd.addColorStop(0, `rgba(${rgb},${a})`);
  grd.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = grd;
  g.fillRect(x - r * w, y - r * w, r * w * 2, r * w * 2);
}

// รัศมีของทรงหมุนที่ความสูง y (ไว้วางตา จะงอยปาก ผ้าพันคอให้แนบผิว)
function radiusAt(points, y) {
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if ((a.y - y) * (b.y - y) <= 0 && a.y !== b.y) return a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x);
  }
  return 0;
}

// จุดบนผิวด้านหน้าที่มุม a (เรเดียน จากแนวหน้า) และความสูง y
function surface(points, y, a, out = 0) {
  const r = radiusAt(points, y) + out;
  return new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r);
}

function glossyEye({ r, irisColor = 0x232842 }) {
  const eye = new THREE.Group();
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(r, 32, 24),
    new THREE.MeshPhysicalMaterial({ color: irisColor, roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05 })
  );
  ball.scale.set(1, 1.12, 0.55);
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const g1 = new THREE.Mesh(new THREE.SphereGeometry(r * 0.34, 16, 12), glintMat);
  g1.position.set(r * 0.32, r * 0.42, r * 0.42);
  g1.scale.z = 0.4;
  const g2 = new THREE.Mesh(new THREE.SphereGeometry(r * 0.16, 12, 10), glintMat);
  g2.position.set(-r * 0.3, -r * 0.35, r * 0.45);
  g2.scale.z = 0.4;
  eye.add(ball, g1, g2);
  return eye;
}

function contactShadow(radius, opacity) {
  const tex = canvasTex(64, 64, (g, w) => {
    const grd = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    grd.addColorStop(0, 'rgba(40,50,90,1)');
    grd.addColorStop(1, 'rgba(40,50,90,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, w);
  });
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2, radius * 2),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity, depthWrite: false })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.006;
  return m;
}

// ================= เพนกวิน =================
export function makePenguin() {
  const root = new THREE.Group();
  const body = new THREE.Group(); // ใช้เอน/ยุบตัว (จุดหมุนอยู่ที่เท้า)
  root.add(body);
  root.add(contactShadow(0.42, 0.35));

  // โปรไฟล์ทรงไข่อวบ ๆ คอคอดนิดเดียว
  const profile = new THREE.SplineCurve([
    new THREE.Vector2(0.0, 0.03),
    new THREE.Vector2(0.2, 0.04),
    new THREE.Vector2(0.32, 0.14),
    new THREE.Vector2(0.355, 0.3),
    new THREE.Vector2(0.33, 0.46),
    new THREE.Vector2(0.305, 0.58),
    new THREE.Vector2(0.31, 0.7),
    new THREE.Vector2(0.27, 0.86),
    new THREE.Vector2(0.15, 0.97),
    new THREE.Vector2(0.0, 1.0),
  ]).getPoints(60);
  profile[0].x = 0;
  profile[profile.length - 1].x = 0;

  const skin = canvasTex(1024, 512, (g, w, h) => {
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#4a5a88');
    bg.addColorStop(1, '#36416a');
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    const white = '#fffaf2';
    // พุง
    ellipseUV(g, w, h, 0.5, 0.31, 0.155, 0.3, white);
    // หน้ารูปหัวใจ (วงกลมสองวง + สะพานเชื่อมลงมาที่พุง)
    ellipseUV(g, w, h, 0.5 - 0.058, 0.735, 0.072, 0.15, white);
    ellipseUV(g, w, h, 0.5 + 0.058, 0.735, 0.072, 0.15, white);
    ellipseUV(g, w, h, 0.5, 0.6, 0.1, 0.16, white);
    // แก้มชมพู
    softDot(g, w, h, 0.5 - 0.085, 0.655, 0.028, '255,150,180', 0.85);
    softDot(g, w, h, 0.5 + 0.085, 0.655, 0.028, '255,150,180', 0.85);
    // ไล่เงาที่พุงเบา ๆ ให้ดูกลม
    softDot(g, w, h, 0.5, 0.22, 0.12, '190,205,235', 0.25);
  });

  const lathe = new THREE.LatheGeometry(profile, 96, Math.PI);
  const torso = new THREE.Mesh(
    lathe,
    new THREE.MeshPhysicalMaterial({
      map: skin,
      roughness: 0.62,
      sheen: 1,
      sheenRoughness: 0.45,
      sheenColor: new THREE.Color(0xbfd2ff),
    })
  );
  torso.castShadow = true;
  torso.receiveShadow = true;
  body.add(torso);

  // ตาโต ๆ
  const eyes = [];
  for (const s of [-1, 1]) {
    const e = glossyEye({ r: 0.058 });
    const p = surface(profile, 0.715, s * 0.3, -0.012);
    e.position.copy(p);
    e.lookAt(p.clone().multiplyScalar(2).setY(p.y + 0.05));
    body.add(e);
    eyes.push(e);
  }

  // จะงอยปากมนเล็ก ๆ
  const beakMat = new THREE.MeshPhysicalMaterial({ color: 0xffa54a, roughness: 0.35, clearcoat: 0.6, sheen: 0.4, sheenColor: new THREE.Color(0xffe0a0) });
  const beak = new THREE.Mesh(new THREE.SphereGeometry(0.06, 24, 16), beakMat);
  beak.scale.set(1.05, 0.62, 0.9);
  beak.position.copy(surface(profile, 0.635, 0, 0.012));
  beak.castShadow = true;
  body.add(beak);

  // ผมจุก 3 เส้นบนหัว
  const navyMat = new THREE.MeshPhysicalMaterial({ color: 0x3e4b78, roughness: 0.6, sheen: 1, sheenColor: new THREE.Color(0xbfd2ff) });
  [-0.35, 0, 0.4].forEach((a, i) => {
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.13 - i * 0.015, 10), navyMat);
    tuft.position.set(Math.sin(a) * 0.03, 1.02, Math.cos(a) * 0.02 - 0.01);
    tuft.rotation.set(-0.35, 0, -a * 0.9);
    body.add(tuft);
  });

  // ครีบ (จุดหมุนที่ไหล่) — ชื่อ flipL/flipR ให้ scene.js ใช้กระพือ
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.315, 0.5, -0.01);
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.1, 24, 16), navyMat);
    f.scale.set(0.32, 1.15, 0.72);
    f.position.set(s * 0.01, -0.1, 0);
    f.castShadow = true;
    pivot.add(f);
    pivot.name = s < 0 ? 'flipL' : 'flipR';
    body.add(pivot);
  }

  // เท้า 3 นิ้ว
  const footMat = new THREE.MeshPhysicalMaterial({ color: 0xffa54a, roughness: 0.45, clearcoat: 0.3 });
  for (const s of [-1, 1]) {
    const foot = new THREE.Group();
    foot.position.set(s * 0.12, 0.025, 0.1);
    foot.rotation.y = s * 0.25;
    for (const t of [-1, 0, 1]) {
      const toe = new THREE.Mesh(new THREE.SphereGeometry(0.042, 16, 12), footMat);
      toe.scale.set(0.9, 0.55, 1.3);
      toe.position.set(t * 0.042, 0, 0.03 - Math.abs(t) * 0.012);
      toe.castShadow = true;
      foot.add(toe);
    }
    body.add(foot);
  }

  // ผ้าพันคอถักลายทาง
  const knit = canvasTex(256, 32, (g, w, h) => {
    for (let i = 0; i < 16; i++) {
      g.fillStyle = i % 2 ? '#8fe3c9' : '#d8f7ec';
      g.fillRect((i * w) / 16, 0, w / 16, h);
    }
  });
  const scarfMat = new THREE.MeshPhysicalMaterial({ map: knit, roughness: 0.9, sheen: 1, sheenColor: new THREE.Color(0xffffff) });
  const neckY = 0.575;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(radiusAt(profile, neckY) - 0.004, 0.036, 16, 64), scarfMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = neckY;
  ring.scale.set(1, 1, 1.15); // หนาขึ้นตามแนวตั้งนิดหน่อยให้ดูเป็นผ้า
  ring.castShadow = true;
  body.add(ring);
  const tailMat = new THREE.MeshPhysicalMaterial({ color: 0x8fe3c9, roughness: 0.9, sheen: 1, sheenColor: new THREE.Color(0xffffff) });
  const tail = new THREE.Group();
  tail.position.copy(surface(profile, neckY - 0.02, 0.55, 0.03));
  tail.rotation.set(0.15, 0.55, 0.12);
  const strip = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.14, 6, 12), tailMat);
  strip.scale.set(1.25, 1, 0.5);
  strip.position.y = -0.08;
  strip.castShadow = true;
  tail.add(strip);
  for (const t of [-1, 0, 1]) {
    const fr = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.006, 0.05, 6), tailMat);
    fr.position.set(t * 0.022, -0.2, 0);
    tail.add(fr);
  }
  body.add(tail);

  // ---------- อนิเมชันเล็ก ๆ: กะพริบตา + หายใจ + ผ้าพันคอปลิว ----------
  let blinkIn = 2 + Math.random() * 2;
  let blinkT = -1;
  root.userData = {
    body,
    update(dt, t, sliding) {
      blinkIn -= dt;
      if (blinkIn <= 0 && blinkT < 0) { blinkT = 0; blinkIn = 2.5 + Math.random() * 3; }
      let sy = 1;
      if (blinkT >= 0) {
        blinkT += dt;
        const k = blinkT / 0.16;
        sy = k < 1 ? Math.max(0.08, Math.abs(1 - 2 * k)) : 1;
        if (k >= 1) blinkT = -1;
      }
      for (const e of eyes) e.scale.y = sy;
      const breathe = sliding ? 0 : Math.sin(t * 2.4) * 0.012;
      torso.scale.set(1 + breathe, 1 - breathe * 0.6, 1 + breathe);
      tail.rotation.x = 0.15 + (sliding ? -0.9 : Math.sin(t * 1.8) * 0.06);
    },
  };
  return root;
}

// ================= ปลา =================
export function makeFish() {
  const g = new THREE.Group();
  const inner = new THREE.Group(); // ลอย/หมุน
  g.add(inner);
  const fishBody = new THREE.Group(); // ส่ายตัว
  inner.add(fishBody);

  // ตัวปลาเป็นทรงหมุนตามแกน x (หัวอยู่ทาง +x)
  const profile = new THREE.SplineCurve([
    new THREE.Vector2(0.0, -0.22),
    new THREE.Vector2(0.045, -0.2),
    new THREE.Vector2(0.1, -0.12),
    new THREE.Vector2(0.142, -0.02),
    new THREE.Vector2(0.15, 0.06),
    new THREE.Vector2(0.125, 0.15),
    new THREE.Vector2(0.07, 0.21),
    new THREE.Vector2(0.0, 0.235),
  ]).getPoints(40);
  profile[0].x = 0;
  profile[profile.length - 1].x = 0;

  // u=0.25 → หลัง, u=0.75 → ท้อง (หลังหมุนทรงให้นอน)
  const skin = canvasTex(512, 512, (c, w, h) => {
    const grd = c.createLinearGradient(0, 0, w, 0);
    grd.addColorStop(0, '#ff8a6e');
    grd.addColorStop(0.25, '#ff7a64');
    grd.addColorStop(0.5, '#ff9d7a');
    grd.addColorStop(0.75, '#fff0dc');
    grd.addColorStop(1, '#ff8a6e');
    c.fillStyle = grd;
    c.fillRect(0, 0, w, h);
    // แถบสีขาวสองแถบรอบตัว
    for (const [v, bw] of [[0.62, 0.07], [0.36, 0.055]]) {
      c.fillStyle = '#fff7ee';
      c.fillRect(0, (1 - v - bw / 2) * h, w, bw * h);
      c.fillStyle = 'rgba(214,90,80,0.55)';
      c.fillRect(0, (1 - v - bw / 2) * h - 3, w, 3);
      c.fillRect(0, (1 - v + bw / 2) * h, w, 3);
    }
    // เกล็ดจุด ๆ บนหลัง
    c.fillStyle = 'rgba(255,220,190,0.45)';
    for (let i = 0; i < 90; i++) {
      const u = 0.08 + Math.random() * 0.4;
      const v = 0.15 + Math.random() * 0.75;
      c.beginPath();
      c.arc(u * w, (1 - v) * h, 3 + Math.random() * 3, 0, Math.PI * 2);
      c.fill();
    }
    // แก้ม
    softDot(c, w, h, 0.5, 0.78, 0.045, '255,120,150', 0.7);
    softDot(c, w, h, 0.0, 0.78, 0.045, '255,120,150', 0.7);
    softDot(c, w, h, 1.0, 0.78, 0.045, '255,120,150', 0.7);
  });
  const lathe = new THREE.LatheGeometry(profile, 64, Math.PI);
  lathe.rotateZ(-Math.PI / 2);
  const bodyMat = new THREE.MeshPhysicalMaterial({
    map: skin,
    roughness: 0.32,
    clearcoat: 1,
    clearcoatRoughness: 0.12,
    emissive: 0xff8a6e,
    emissiveIntensity: 0.06,
  });
  const fbody = new THREE.Mesh(lathe, bodyMat);
  fbody.scale.z = 0.66;
  fbody.castShadow = true;
  fishBody.add(fbody);

  const finMat = new THREE.MeshPhysicalMaterial({
    color: 0xffc46b,
    roughness: 0.3,
    clearcoat: 1,
    side: THREE.DoubleSide,
  });
  const thinExtrude = (shape) => new THREE.ExtrudeGeometry(shape, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 3, curveSegments: 24 });

  // หางรูปหัวใจกลับหัว
  const tailShape = new THREE.Shape();
  tailShape.moveTo(0, 0);
  tailShape.bezierCurveTo(-0.06, 0.02, -0.16, 0.16, -0.2, 0.12);
  tailShape.bezierCurveTo(-0.22, 0.06, -0.15, 0.02, -0.13, 0);
  tailShape.bezierCurveTo(-0.15, -0.02, -0.22, -0.06, -0.2, -0.12);
  tailShape.bezierCurveTo(-0.16, -0.16, -0.06, -0.02, 0, 0);
  const tailPivot = new THREE.Group();
  tailPivot.position.x = -0.19;
  const tailM = new THREE.Mesh(thinExtrude(tailShape), finMat);
  tailM.position.z = -0.006;
  tailM.castShadow = true;
  tailPivot.add(tailM);
  fishBody.add(tailPivot);

  // ครีบหลัง
  const dorsal = new THREE.Shape();
  dorsal.moveTo(-0.09, 0);
  dorsal.bezierCurveTo(-0.06, 0.1, 0.02, 0.12, 0.06, 0.0);
  dorsal.lineTo(-0.09, 0);
  const dm = new THREE.Mesh(thinExtrude(dorsal), finMat);
  dm.position.set(-0.01, 0.12, -0.006);
  fishBody.add(dm);

  // ครีบข้าง
  const pecShape = new THREE.Shape();
  pecShape.moveTo(0, 0);
  pecShape.bezierCurveTo(-0.03, 0.04, -0.09, 0.03, -0.09, 0);
  pecShape.bezierCurveTo(-0.09, -0.03, -0.03, -0.03, 0, 0);
  const pecs = [];
  for (const s of [-1, 1]) {
    const pv = new THREE.Group();
    pv.position.set(0.05, -0.04, s * 0.09);
    const pm = new THREE.Mesh(thinExtrude(pecShape), finMat);
    pm.rotation.x = Math.PI / 2;
    pv.add(pm);
    fishBody.add(pv);
    pecs.push({ pv, s });
  }

  // ตาโต + ปากยิ้ม
  for (const s of [-1, 1]) {
    const e = glossyEye({ r: 0.042 });
    e.position.set(0.12, 0.035, s * 0.083);
    e.lookAt(new THREE.Vector3(0.2, 0.05, s * 0.6));
    fishBody.add(e);
  }
  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(0.025, 0.006, 8, 20, Math.PI),
    new THREE.MeshStandardMaterial({ color: 0xb8404f, roughness: 0.5 })
  );
  smile.position.set(0.225, -0.025, 0);
  smile.rotation.set(0, Math.PI / 2, Math.PI);
  fishBody.add(smile);

  // แสงวิบวับใต้ปลา
  const glow = new THREE.Mesh(
    new THREE.CircleGeometry(0.32, 40),
    new THREE.MeshBasicMaterial({ color: 0xfff1c9, transparent: true, opacity: 0.55, depthWrite: false })
  );
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.01;
  g.add(glow);
  g.add(contactShadow(0.26, 0.25));

  g.userData = {
    inner,
    glow,
    update(dt, t) {
      tailPivot.rotation.y = Math.sin(t * 9) * 0.45;
      fishBody.rotation.y = -Math.sin(t * 9) * 0.08;
      for (const { pv, s } of pecs) pv.rotation.y = s * (0.4 + Math.sin(t * 12) * 0.3);
    },
  };
  return g;
}
