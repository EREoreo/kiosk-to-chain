import { box, drawItem, drawPerson, ellipse, floorShadow, iso, line, noise, poly, wallText, type P } from './draw';
import type { Layout } from './layout';

export interface Light {
  x: number;
  y: number;
  r: number;
  color: string; // с плейсхолдером ALPHA
  a: number;
}

const B = { gx: 0.6, gy: 0.3, w: 3.6, d: 1.7, h: 66 };

function mix(a: string, b: string, k: number) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const c = pa.map((v, i) => Math.round(v + (pb[i] - v) * Math.max(0, Math.min(1, k))));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

export function drawKioskSky(ctx: CanvasRenderingContext2D, L: Layout, evening: number) {
  const top = evening < 0.5 ? mix('#5f9be8', '#3d63c9', evening * 2) : mix('#3d63c9', '#1b2557', (evening - 0.5) * 2);
  const bot = evening < 0.5 ? mix('#bfe0f7', '#8fa9e8', evening * 2) : mix('#8fa9e8', '#3a3f7a', (evening - 0.5) * 2);
  const g = ctx.createLinearGradient(0, 0, 0, L.vh);
  g.addColorStop(0, top);
  g.addColorStop(1, bot);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, L.vw, L.vh);
  if (evening > 0.55) {
    ctx.fillStyle = `rgba(255,255,255,${(evening - 0.55) * 1.6})`;
    for (let i = 0; i < 70; i++) ctx.fillRect(Math.floor(noise(i + 40) * L.vw), Math.floor(noise(i + 90) * L.vh * 0.45), 1, 1);
  }
  // облака
  ctx.fillStyle = `rgba(255,255,255,${0.35 - evening * 0.25})`;
  for (const [x, y, w] of [[40, 30, 60], [330, 22, 70], [420, 60, 40]]) {
    ctx.fillRect(x, y, w, 6);
    ctx.fillRect(x + 10, y - 4, w - 30, 4);
  }
}

export function drawKioskGround(ctx: CanvasRenderingContext2D, L: Layout) {
  const slabH = 16;
  const Lf = iso(L, -0.4, L.rows);
  const F = iso(L, L.cols, L.rows);
  const R = iso(L, L.cols, -0.4);
  const down = (p: P, h: number) => ({ x: p.x, y: p.y + h });
  poly(ctx, [Lf, F, down(F, slabH), down(Lf, slabH)], '#5b4a3e');
  poly(ctx, [R, F, down(F, slabH), down(R, slabH)], '#463a30');
  poly(ctx, [down(Lf, 5), down(F, 5), down(F, 7), down(Lf, 7)], '#6d5a4b');
  // тротуар
  for (let gx = -0.4; gx < L.cols - 0.01; gx += 0.5) {
    for (let gy = -0.4; gy < 3.5; gy += 0.5) {
      const k = Math.round((gx + gy) * 2) % 2;
      poly(ctx, [iso(L, gx, gy), iso(L, gx + 0.5, gy), iso(L, gx + 0.5, gy + 0.5), iso(L, gx, gy + 0.5)], k ? '#b9b1a6' : '#aea698', 'rgba(80,70,60,0.15)');
    }
  }
  // бордюр и дорога
  poly(ctx, [iso(L, -0.4, 3.5), iso(L, L.cols, 3.5), iso(L, L.cols, 3.62), iso(L, -0.4, 3.62)], '#d9d3c8');
  poly(ctx, [iso(L, -0.4, 3.62), iso(L, L.cols, 3.62), iso(L, L.cols, L.rows), iso(L, -0.4, L.rows)], '#4a4a55');
  for (let gx = 0; gx < L.cols; gx += 0.9) {
    poly(ctx, [iso(L, gx, 4.3), iso(L, gx + 0.45, 4.3), iso(L, gx + 0.45, 4.38), iso(L, gx, 4.38)], '#e8d27a');
  }
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (let i = 0; i < 90; i++) {
    const p = iso(L, noise(i) * L.cols, 3.7 + noise(i + 7) * 1.2);
    ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
  }
}

export function drawTreeBack(ctx: CanvasRenderingContext2D, L: Layout, frame: number) {
  const base = iso(L, -0.1, 0.2);
  const sway = Math.sin(frame / 50) * 1;
  const blobs: [number, number, number, string][] = [
    [-40, -110, 28, '#24432f'],
    [-12, -132, 30, '#2b4f37'],
    [-58, -78, 24, '#2b4f37'],
    [12, -100, 24, '#335c40'],
    [-28, -150, 20, '#335c40'],
    [-34, -125, 10, '#40704d'],
  ];
  for (const [dx, dy, r, c] of blobs) {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(base.x + dx + sway, base.y + dy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  for (let i = 0; i < 40; i++) ctx.fillRect(Math.round(base.x - 70 + noise(i) * 90), Math.round(base.y - 165 + noise(i + 3) * 110), 2, 2);
}

/** Ларёк: двухэтажный домик с навесом, вывеской и окошком выдачи. */
export function drawKioskBuilding(
  ctx: CanvasRenderingContext2D,
  L: Layout,
  inventory: Record<string, number>,
  evening: number,
  lights: Light[],
) {
  floorShadow(ctx, L, B.gx, B.gy, B.w, B.d, 0.25);
  const wood = { top: '#5a4436', left: '#8a6446', right: '#6c4d36' };
  const { C, D } = box(ctx, L, B.gx, B.gy, B.w, B.d, B.h, wood);
  const ux = C.x - D.x;
  const uy = C.y - D.y;
  const at = (t: number, z: number) => ({ x: D.x + ux * t, y: D.y + uy * t - z });
  // доски
  for (let t = 0.04; t < 1; t += 0.04) line(ctx, at(t, 0), at(t, B.h), 'rgba(0,0,0,0.12)');
  const Rb = iso(L, B.gx + B.w, B.gy);
  const Rc = C;
  for (let k = 0.08; k < 1; k += 0.08) {
    const p = { x: Rb.x + (Rc.x - Rb.x) * k, y: Rb.y + (Rc.y - Rb.y) * k };
    line(ctx, p, { x: p.x, y: p.y - B.h }, 'rgba(0,0,0,0.12)');
  }
  // кондиционер на правой стене
  const ac = { x: Rb.x + (Rc.x - Rb.x) * 0.35, y: Rb.y + (Rc.y - Rb.y) * 0.35 - 40 };
  poly(ctx, [ac, { x: ac.x + 14, y: ac.y + 7 }, { x: ac.x + 14, y: ac.y + 19 }, { x: ac.x, y: ac.y + 12 }], '#cfd3d8', 'rgba(0,0,0,0.4)');
  for (let i = 0; i < 4; i++) line(ctx, { x: ac.x + 2, y: ac.y + 4 + i * 3 }, { x: ac.x + 12, y: ac.y + 9 + i * 3 }, 'rgba(0,0,0,0.2)');

  // окно выдачи
  const win = [at(0.07, 12), at(0.58, 12), at(0.58, 46), at(0.07, 46)];
  ctx.save();
  ctx.beginPath();
  win.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  ctx.clip();
  poly(ctx, win, '#4a3020');
  poly(ctx, [at(0.07, 12), at(0.58, 12), at(0.58, 46), at(0.07, 46)], 'rgba(255,200,120,0.25)');
  // полки с товаром
  const rows: [string, number][] = [
    ['water', 40],
    ['chips', 30],
    ['gum', 20],
  ];
  for (const [pid, z] of rows) {
    line(ctx, at(0.07, z - 1), at(0.58, z - 1), '#7a5236', 2);
    const qty = inventory[pid] ?? 0;
    const per = pid === 'chips' ? 9 : 14;
    const shown = Math.min(qty, per);
    const step = 0.48 / per;
    for (let k = 0; k < shown; k++) {
      const p = at(0.09 + k * step, z);
      drawItem(ctx, pid, p.x, p.y, k);
    }
  }
  // продавец в окошке
  const sp = at(0.36, 8);
  drawPerson(ctx, { x: sp.x, y: sp.y + 6 }, 4242, 0, false, { apron: '#f4ead5' });
  ctx.restore();
  // рама окна и подоконник-прилавок
  poly(ctx, win, 'rgba(0,0,0,0)', '#3a2618');
  line(ctx, at(0.325, 12), at(0.325, 46), '#3a2618');
  box(ctx, L, B.gx + B.w * 0.05, B.gy + B.d, B.w * 0.55, 0.28, 3, { top: '#c98d5a', left: '#8a5532', right: '#6c4029' }, 10);
  // мелочи на прилавке
  const tray = iso(L, B.gx + B.w * 0.2, B.gy + B.d + 0.12, 13);
  ctx.fillStyle = '#e0604f';
  ctx.fillRect(Math.round(tray.x), Math.round(tray.y) - 3, 4, 3);
  ctx.fillStyle = '#f2c94c';
  ctx.fillRect(Math.round(tray.x) + 6, Math.round(tray.y) - 1, 4, 3);

  // стеклянная дверь со свечением (как холодильник)
  const door = [at(0.64, 1), at(0.92, 1), at(0.92, 47), at(0.64, 47)];
  poly(ctx, door, '#2a3550');
  poly(ctx, [at(0.66, 3), at(0.9, 3), at(0.9, 45), at(0.66, 45)], evening > 0.4 ? '#9fb6e8' : '#8fa6d0');
  for (let i = 0; i < 18; i++) {
    const p = at(0.67 + noise(i) * 0.22, 6 + noise(i + 9) * 36);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
  }
  // плакат на двери
  const pst = [at(0.7, 18), at(0.8, 18), at(0.8, 38), at(0.7, 38)];
  poly(ctx, pst, '#2f4fb0');
  poly(ctx, [at(0.71, 30), at(0.79, 30), at(0.79, 36), at(0.71, 36)], '#f2c94c');
  line(ctx, at(0.78, 10), at(0.78, 30), '#c9cfd8');
  lights.push({ ...at(0.78, 24), r: 30, color: 'rgba(150,190,255,ALPHA)', a: 0.15 + evening * 0.25 });

  // навес с фестонами
  const zIn = 52;
  const zOut = 43;
  const out = 0.55;
  const aw = (t: number, o: number, z: number) => ({ x: D.x + ux * t, y: D.y + uy * t + (o * L.th) / 2 - z });
  const n = 14;
  for (let i = 0; i < n; i++) {
    const t0 = 0.02 + (i / n) * 0.94;
    const t1 = 0.02 + ((i + 1) / n) * 0.94;
    const col = i % 2 ? '#e8d9b8' : '#c94a44';
    poly(ctx, [aw(t0, 0, zIn), aw(t1, 0, zIn), aw(t1, out, zOut), aw(t0, out, zOut)], col);
    const mid = (t0 + t1) / 2;
    poly(ctx, [aw(t0, out, zOut), aw(t1, out, zOut), aw(mid, out, zOut - 6)], i % 2 ? '#d33d3a' : '#e8d9b8');
  }
  line(ctx, aw(0.02, out, zOut), aw(0.96, out, zOut), 'rgba(0,0,0,0.3)');
  poly(ctx, [aw(0.02, 0, zIn), aw(0.96, 0, zIn), aw(0.96, out, zOut), aw(0.02, out, zOut)], `rgba(255,180,120,${0.05 + evening * 0.08})`);

  // вывеска
  const sg = [at(0.04, 55), at(0.95, 55), at(0.95, 72), at(0.04, 72)];
  poly(ctx, sg, '#e6ddc8', '#4a3a30');
  for (let i = 0; i < 26; i++) {
    const p = at(0.06 + noise(i + 3) * 0.86, 57 + noise(i + 11) * 13);
    ctx.fillStyle = 'rgba(150,110,70,0.25)';
    ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 3);
  }
  const sc = at(0.5, 63.5);
  wallText(ctx, 'У ДОМА', sc, uy / ux, '8px "Press Start 2P", monospace', '#2b5a7a', 'rgba(255,255,255,0.4)');

  // второй этаж
  const F2 = { gx: B.gx + 0.15, gy: B.gy + 0.1, w: B.w - 0.3, d: B.d - 0.25, h: 44 };
  const s2 = box(ctx, L, F2.gx, F2.gy, F2.w, F2.d, F2.h, { top: '#4a3f38', left: '#9a8a78', right: '#7e705f' }, B.h);
  const u2x = s2.C.x - s2.D.x;
  const u2y = s2.C.y - s2.D.y;
  const at2 = (t: number, z: number) => ({ x: s2.D.x + u2x * t, y: s2.D.y + u2y * t - z });
  for (let t = 0.05; t < 1; t += 0.05) line(ctx, at2(t, 0), at2(t, F2.h), 'rgba(0,0,0,0.1)');
  const w2 = [at2(0.48, 10), at2(0.86, 10), at2(0.86, 34), at2(0.48, 34)];
  poly(ctx, w2, '#3a2c22');
  const litCol = evening > 0.3 ? '#ffe27a' : '#cfe3f0';
  poly(ctx, [at2(0.5, 12), at2(0.84, 12), at2(0.84, 32), at2(0.5, 32)], litCol);
  line(ctx, at2(0.67, 12), at2(0.67, 32), '#3a2c22');
  line(ctx, at2(0.53, 14), at2(0.6, 30), 'rgba(255,255,255,0.45)');
  line(ctx, at2(0.7, 14), at2(0.77, 30), 'rgba(255,255,255,0.45)');
  if (evening > 0.3) lights.push({ ...at2(0.67, 22), r: 40, color: 'rgba(255,220,120,ALPHA)', a: 0.15 + evening * 0.3 });
  // крыша
  box(ctx, L, B.gx - 0.12, B.gy - 0.12, B.w + 0.24, B.d + 0.24, 5, { top: '#3a3330', left: '#2c2624', right: '#221d1b' }, B.h + F2.h);
  // водосток
  const gp = iso(L, B.gx + B.w + 0.05, B.gy + B.d + 0.05);
  line(ctx, { x: gp.x, y: gp.y - B.h - F2.h }, { x: gp.x, y: gp.y }, '#8a8f96', 2);

  // свет из окна выдачи на тротуар
  const wc = at(0.32, 30);
  lights.push({ x: wc.x, y: wc.y, r: 44, color: 'rgba(255,200,110,ALPHA)', a: 0.2 + evening * 0.3 });
  const spill = iso(L, B.gx + B.w * 0.3, B.gy + B.d + 0.6);
  lights.push({ x: spill.x, y: spill.y, r: 50, color: 'rgba(255,190,100,ALPHA)', a: 0.05 + evening * 0.18 });
}

export function drawFreezer(ctx: CanvasRenderingContext2D, L: Layout) {
  const gx = 4.35;
  const gy = 1.7;
  floorShadow(ctx, L, gx, gy, 0.9, 0.6, 0.22);
  const { C, D } = box(ctx, L, gx, gy, 0.9, 0.6, 17, { top: '#cfe6f2', left: '#e9edf2', right: '#cfd6df' });
  const ux = C.x - D.x;
  const uy = C.y - D.y;
  poly(ctx, [{ x: D.x, y: D.y - 4 }, { x: C.x, y: C.y - 4 }, { x: C.x, y: C.y - 9 }, { x: D.x, y: D.y - 9 }], '#2f6fd0');
  const tt = { x: D.x + ux * 0.5, y: D.y + uy * 0.5 - 13 };
  ctx.font = '5px "Press Start 2P", monospace';
  wallText(ctx, 'ПЛОМБИР', tt, uy / ux, '5px "Press Start 2P", monospace', '#2f6fd0', '');
  // мороженое под стеклом
  for (let i = 0; i < 6; i++) {
    const p = iso(L, gx + 0.15 + (i % 3) * 0.25, gy + 0.15 + Math.floor(i / 3) * 0.25, 17);
    ctx.fillStyle = ['#f2c94c', '#f07ab4', '#ffffff'][i % 3];
    ctx.fillRect(Math.round(p.x) - 2, Math.round(p.y) - 1, 4, 2);
  }
}

export function drawVending(ctx: CanvasRenderingContext2D, L: Layout, lights: Light[], evening: number) {
  const gx = 4.45;
  const gy = 0.45;
  floorShadow(ctx, L, gx, gy, 0.75, 0.65, 0.25);
  const { C, D } = box(ctx, L, gx, gy, 0.75, 0.65, 44, { top: '#e8ecf0', left: '#f4f6f8', right: '#c8d0da' });
  const ux = C.x - D.x;
  const uy = C.y - D.y;
  const at = (t: number, z: number) => ({ x: D.x + ux * t, y: D.y + uy * t - z });
  poly(ctx, [at(0.08, 16), at(0.92, 16), at(0.92, 40), at(0.08, 40)], '#dff1ff');
  const cols = ['#e0604f', '#4f86c6', '#6fb55a', '#f2c94c', '#f08a2e', '#9466b8'];
  for (let r = 0; r < 3; r++) {
    for (let k = 0; k < 5; k++) {
      const p = at(0.14 + k * 0.16, 19 + r * 7);
      ctx.fillStyle = cols[(k + r * 2) % cols.length];
      ctx.fillRect(Math.round(p.x), Math.round(p.y) - 5, 3, 5);
    }
  }
  poly(ctx, [at(0.08, 4), at(0.92, 4), at(0.92, 10), at(0.08, 10)], '#2c3038');
  poly(ctx, [at(0, 41), at(1, 41), at(1, 44), at(0, 44)], '#d8473b');
  const c = at(0.5, 28);
  lights.push({ x: c.x, y: c.y, r: 30, color: 'rgba(200,235,255,ALPHA)', a: 0.15 + evening * 0.3 });
}

export function drawGacha(ctx: CanvasRenderingContext2D, L: Layout) {
  const gx = 0.02;
  const gy = 2.12;
  floorShadow(ctx, L, gx, gy, 0.5, 0.45, 0.22);
  for (let lvl = 0; lvl < 2; lvl++) {
    const { C, D } = box(ctx, L, gx, gy, 0.5, 0.45, 14, { top: '#d23d2e', left: '#e0473a', right: '#b8332a' }, lvl * 14);
    const ux = C.x - D.x;
    const uy = C.y - D.y;
    const p = { x: D.x + ux * 0.2, y: D.y + uy * 0.2 - lvl * 14 - 11 };
    ctx.fillStyle = '#d9e6f0';
    ctx.fillRect(Math.round(p.x), Math.round(p.y), 8, 7);
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = ['#f2c94c', '#4f86c6', '#6fb55a', '#f07ab4'][(i + lvl) % 4];
      ctx.fillRect(Math.round(p.x) + 1 + (i % 3) * 2, Math.round(p.y) + 1 + Math.floor(i / 3) * 3, 2, 2);
    }
  }
}

export function drawPole(ctx: CanvasRenderingContext2D, L: Layout) {
  const p = iso(L, 6.4, 0.2);
  const top = p.y - 210;
  ctx.fillStyle = '#6b5e52';
  ctx.fillRect(Math.round(p.x) - 3, top, 6, p.y - top);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(Math.round(p.x) + 1, top, 2, p.y - top);
  ctx.fillStyle = '#4a4038';
  ctx.fillRect(Math.round(p.x) - 18, top + 14, 36, 3);
  ctx.fillRect(Math.round(p.x) - 12, top + 30, 24, 3);
  // провода
  ctx.strokeStyle = 'rgba(30,30,40,0.7)';
  ctx.lineWidth = 1;
  for (const [dx, dy] of [[-18, 14], [18, 14], [-12, 30], [12, 30]]) {
    ctx.beginPath();
    ctx.moveTo(p.x + dx, top + dy);
    ctx.quadraticCurveTo(p.x + dx - 160, top + dy + 40, -10, top + dy + 20 + dx);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(p.x + dx, top + dy);
    ctx.quadraticCurveTo(p.x + dx + 60, top + dy + 20, L.vw + 10, top + dy - 10);
    ctx.stroke();
  }
  ellipse(ctx, p.x, p.y, 6, 3, 'rgba(0,0,0,0.25)');
}

export function drawStreetLamp(ctx: CanvasRenderingContext2D, L: Layout, lights: Light[], evening: number) {
  const p = iso(L, 6.5, 3.2);
  ellipse(ctx, p.x, p.y, 5, 2, 'rgba(0,0,0,0.25)');
  ctx.fillStyle = '#3f3a44';
  ctx.fillRect(Math.round(p.x) - 1, Math.round(p.y) - 70, 3, 70);
  ctx.fillRect(Math.round(p.x) - 10, Math.round(p.y) - 72, 12, 3);
  ctx.fillStyle = evening > 0.35 ? '#fff0b0' : '#d8d3c4';
  ctx.fillRect(Math.round(p.x) - 10, Math.round(p.y) - 69, 8, 3);
  if (evening > 0.35) {
    lights.push({ x: p.x - 6, y: p.y - 66, r: 22, color: 'rgba(255,235,160,ALPHA)', a: 0.5 * evening });
    lights.push({ x: p.x - 10, y: p.y - 4, r: 46, color: 'rgba(255,225,150,ALPHA)', a: 0.22 * evening });
  }
}

export function drawSign(ctx: CanvasRenderingContext2D, L: Layout) {
  const p = iso(L, 0.1, 3.3);
  ctx.fillStyle = '#9aa0a8';
  ctx.fillRect(Math.round(p.x), Math.round(p.y) - 46, 2, 46);
  const cx = Math.round(p.x) + 1;
  const cy = Math.round(p.y) - 50;
  poly(ctx, [{ x: cx - 9, y: cy - 6 }, { x: cx + 9, y: cy - 6 }, { x: cx, y: cy + 9 }], '#d23d2e');
  poly(ctx, [{ x: cx - 6, y: cy - 4 }, { x: cx + 6, y: cy - 4 }, { x: cx, y: cy + 5 }], '#ffffff');
}

export function kioskDepths() {
  return {
    building: B.gx + B.w / 2 + B.gy + B.d / 2,
    freezer: 4.35 + 0.45 + 1.7 + 0.3,
    vending: 4.45 + 0.37 + 0.45 + 0.32,
    gacha: 0.27 + 2.35,
    pole: 6.6,
    lamp: 6.5 + 3.2,
    sign: 0.1 + 3.3,
  };
}
