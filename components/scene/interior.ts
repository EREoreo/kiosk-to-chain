import { ITEM_W, box, drawItem, ellipse, floorShadow, glow, iso, line, noise, poly, wallText, type P } from './draw';
import type { Fixture, Layout } from './layout';

interface Theme {
  bgIn: string;
  bgOut: string;
  floorA: string;
  floorB: string;
  grout: string;
  slab: string;
  slabDark: string;
  wallUpL: string;
  wallUpR: string;
  wallLowL: string;
  wallLowR: string;
  stripe: string;
  cap: string;
  tiles: boolean;
}

const THEMES: Record<'shop' | 'chain', Theme> = {
  shop: {
    bgIn: '#2f4436',
    bgOut: '#121b16',
    floorA: '#f1e3c4',
    floorB: '#e4d0a8',
    grout: 'rgba(150,110,60,0.25)',
    slab: '#8c6a4a',
    slabDark: '#6b4f36',
    wallUpL: '#e9d2a4',
    wallUpR: '#f5e2b8',
    wallLowL: '#9c6a42',
    wallLowR: '#b47c4d',
    stripe: '#5f8f4e',
    cap: '#fff6e2',
    tiles: false,
  },
  chain: {
    bgIn: '#2b3a46',
    bgOut: '#10161c',
    floorA: '#f3eee8',
    floorB: '#d8473b',
    grout: 'rgba(0,0,0,0.08)',
    slab: '#7a3a30',
    slabDark: '#5a2a22',
    wallUpL: '#e9e5df',
    wallUpR: '#f6f3ee',
    wallLowL: '#b83a2f',
    wallLowR: '#d8473b',
    stripe: '#d8473b',
    cap: '#ffffff',
    tiles: true,
  },
};

export function drawBackdrop(ctx: CanvasRenderingContext2D, L: Layout) {
  const T = THEMES[L.stage as 'shop' | 'chain'];
  const g = ctx.createRadialGradient(L.vw / 2, L.vh / 2, 40, L.vw / 2, L.vh / 2, L.vw * 0.7);
  g.addColorStop(0, T.bgIn);
  g.addColorStop(1, T.bgOut);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, L.vw, L.vh);
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  for (let i = 0; i < 160; i++) ctx.fillRect(Math.floor(noise(i) * L.vw), Math.floor(noise(i + 500) * L.vh), 1, 1);
}

export function drawRoomShell(ctx: CanvasRenderingContext2D, L: Layout, signText: string) {
  const T = THEMES[L.stage as 'shop' | 'chain'];
  const O = iso(L, 0, 0);
  const R = iso(L, L.cols, 0);
  const Lf = iso(L, 0, L.rows);
  const F = iso(L, L.cols, L.rows);
  const down = (p: P, h: number) => ({ x: p.x, y: p.y + h });
  const up = (p: P, h: number) => ({ x: p.x, y: p.y - h });
  const slabH = 12;

  // толщина основания-диорамы
  poly(ctx, [Lf, F, down(F, slabH), down(Lf, slabH)], T.slab);
  poly(ctx, [R, F, down(F, slabH), down(R, slabH)], T.slabDark);
  line(ctx, Lf, F, 'rgba(255,255,255,0.25)');
  line(ctx, R, F, 'rgba(255,255,255,0.15)');

  // пол
  for (let gx = 0; gx < L.cols; gx++) {
    for (let gy = 0; gy < L.rows; gy++) {
      const pts = [iso(L, gx, gy), iso(L, gx + 1, gy), iso(L, gx + 1, gy + 1), iso(L, gx, gy + 1)];
      poly(ctx, pts, (gx + gy) % 2 ? T.floorA : T.floorB);
      if (!T.tiles) {
        // плитка 2×2 внутри клетки
        line(ctx, iso(L, gx + 0.5, gy), iso(L, gx + 0.5, gy + 1), T.grout);
        line(ctx, iso(L, gx, gy + 0.5), iso(L, gx + 1, gy + 0.5), T.grout);
      }
    }
  }
  // мягкое затенение пола у стен (ambient occlusion)
  poly(ctx, [O, R, iso(L, L.cols, 0.8), iso(L, 0.8, 0.8), iso(L, 0.8, L.rows), Lf], 'rgba(40,20,10,0.07)');

  // коврик у входа
  const mx = L.cols - 1.35;
  const my = L.rows - 1.05;
  poly(ctx, [iso(L, mx, my), iso(L, mx + 1.1, my), iso(L, mx + 1.1, my + 0.9), iso(L, mx, my + 0.9)], '#6b3b2e');
  poly(ctx, [iso(L, mx + 0.1, my + 0.1), iso(L, mx + 1.0, my + 0.1), iso(L, mx + 1.0, my + 0.8), iso(L, mx + 0.1, my + 0.8)], '#8f4a3a');

  // стены: нижняя панель + верхняя часть
  const low = 30;
  poly(ctx, [O, Lf, up(Lf, low), up(O, low)], T.wallLowL);
  poly(ctx, [O, R, up(R, low), up(O, low)], T.wallLowR);
  poly(ctx, [up(O, low), up(Lf, low), up(Lf, L.wall), up(O, L.wall)], T.wallUpL);
  poly(ctx, [up(O, low), up(R, low), up(R, L.wall), up(O, L.wall)], T.wallUpR);

  if (T.tiles) {
    // белая плитка
    ctx.save();
    for (let i = 0; i <= L.cols * 4; i++) line(ctx, up(iso(L, i / 4, 0), low), up(iso(L, i / 4, 0), L.wall), 'rgba(0,0,0,0.07)');
    for (let i = 0; i <= L.rows * 4; i++) line(ctx, up(iso(L, 0, i / 4), low), up(iso(L, 0, i / 4), L.wall), 'rgba(0,0,0,0.07)');
    for (let h = low; h <= L.wall; h += 7) {
      line(ctx, up(O, h), up(R, h), 'rgba(0,0,0,0.07)');
      line(ctx, up(O, h), up(Lf, h), 'rgba(0,0,0,0.07)');
    }
    ctx.restore();
    // красная полоса сверху
    poly(ctx, [up(O, L.wall - 6), up(R, L.wall - 6), up(R, L.wall), up(O, L.wall)], T.stripe);
    poly(ctx, [up(O, L.wall - 6), up(Lf, L.wall - 6), up(Lf, L.wall), up(O, L.wall)], '#b83a2f');
  } else {
    // обои в мелкий узор
    ctx.fillStyle = 'rgba(160,110,60,0.18)';
    for (let i = 1; i < L.cols * 3; i++) {
      for (let h = low + 6; h < L.wall - 4; h += 9) {
        const p = up(iso(L, i / 3, 0), h + (i % 2) * 4);
        ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
      }
    }
    for (let i = 1; i < L.rows * 3; i++) {
      for (let h = low + 6; h < L.wall - 4; h += 9) {
        const p = up(iso(L, 0, i / 3), h + (i % 2) * 4);
        ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
      }
    }
    // зелёная рейка
    poly(ctx, [up(O, low), up(R, low), up(R, low + 3), up(O, low + 3)], T.stripe);
    poly(ctx, [up(O, low), up(Lf, low), up(Lf, low + 3), up(O, low + 3)], '#4f7a40');
  }
  // вертикальные доски на нижней панели
  for (let i = 1; i < L.cols * 3; i++) line(ctx, iso(L, i / 3, 0), up(iso(L, i / 3, 0), low), 'rgba(0,0,0,0.12)');
  for (let i = 1; i < L.rows * 3; i++) line(ctx, iso(L, 0, i / 3), up(iso(L, 0, i / 3), low), 'rgba(0,0,0,0.12)');
  // плинтус
  poly(ctx, [O, R, up(R, 3), up(O, 3)], 'rgba(30,15,8,0.45)');
  poly(ctx, [O, Lf, up(Lf, 3), up(O, 3)], 'rgba(30,15,8,0.45)');
  // угол
  line(ctx, O, up(O, L.wall), 'rgba(0,0,0,0.18)');

  // толщина стен (срез диорамы)
  const t = 0.16;
  const capL = [up(O, L.wall), up(Lf, L.wall), up(iso(L, -t, L.rows), L.wall), up(iso(L, -t, -t), L.wall)];
  const capR = [up(O, L.wall), up(R, L.wall), up(iso(L, L.cols, -t), L.wall), up(iso(L, -t, -t), L.wall)];
  poly(ctx, capL, T.cap, 'rgba(40,20,10,0.6)');
  poly(ctx, capR, T.cap, 'rgba(40,20,10,0.6)');
  // торцы стен
  poly(ctx, [Lf, up(Lf, L.wall), up(iso(L, -t, L.rows), L.wall), down(iso(L, -t, L.rows), slabH), down(Lf, slabH)], T.slabDark);
  poly(ctx, [R, up(R, L.wall), up(iso(L, L.cols, -t), L.wall), down(iso(L, L.cols, -t), slabH), down(R, slabH)], T.slab);

  // вывеска / баннер на правой стене
  const sx0 = 1.0;
  const sx1 = L.stage === 'chain' ? L.cols - 1.6 : Math.min(L.cols - 1.0, 6.5);
  const sTop = L.wall - 10;
  const sBot = sTop - 20;
  const a = iso(L, sx0, 0);
  const b = iso(L, sx1, 0);
  if (L.stage === 'chain') {
    poly(ctx, [up(a, sBot), up(b, sBot), up(b, sTop), up(a, sTop)], '#d8473b', 'rgba(60,15,10,0.8)');
    poly(ctx, [up(a, sBot), up(b, sBot), up(b, sBot + 3), up(a, sBot + 3)], '#f2a33a');
    const lc = iso(L, sx0 + 0.55, 0);
    ellipse(ctx, lc.x, lc.y - (sBot + sTop) / 2 + 1, 8, 8, '#ffffff');
    wallText(ctx, 'У', { x: lc.x, y: lc.y - (sBot + sTop) / 2 + 1 }, 0.5, '8px "Press Start 2P", monospace', '#d8473b', '');
    const mid = iso(L, (sx0 + 1.2 + sx1) / 2, 0);
    wallText(ctx, signText, { x: mid.x, y: mid.y - (sBot + sTop) / 2 + 1 }, 0.5, '8px "Press Start 2P", monospace', '#ffffff');
  } else {
    poly(ctx, [up(a, sBot), up(b, sBot), up(b, sTop), up(a, sTop)], '#3f6b3a', 'rgba(20,30,15,0.8)');
    poly(ctx, [up(a, sBot + 2), up(b, sBot + 2), up(b, sTop - 2), up(a, sTop - 2)], '#4f8a46');
    const mid = iso(L, (sx0 + sx1) / 2, 0);
    wallText(ctx, signText, { x: mid.x, y: mid.y - (sBot + sTop) / 2 }, 0.5, '8px "Press Start 2P", monospace', '#fff2c4');
  }
  // табличка «НАПИТКИ» над холодильниками
  const fr = L.fixtures.filter((f) => f.kind === 'fridge');
  if (fr.length) {
    const y0 = fr[0].gy;
    const y1 = fr[fr.length - 1].gy + fr[fr.length - 1].d;
    const p0 = iso(L, 0, y0 + 0.1);
    const p1 = iso(L, 0, y1 - 0.1);
    const hT = L.wall - 10;
    const hB = hT - 12;
    poly(ctx, [up(p0, hB), up(p1, hB), up(p1, hT), up(p0, hT)], '#2f6fb0', 'rgba(10,20,40,0.8)');
    const mid = iso(L, 0, (y0 + y1) / 2);
    wallText(ctx, 'НАПИТКИ', { x: mid.x, y: mid.y - (hB + hT) / 2 }, -0.5, '8px "Press Start 2P", monospace', '#eaf6ff');
  }
  // вентиляция / часы
  const clock = up(iso(L, L.cols - 0.6, 0), L.wall - 26);
  ellipse(ctx, clock.x, clock.y, 6, 6, '#3b2a20');
  ellipse(ctx, clock.x, clock.y, 5, 5, '#fffaf0');
  line(ctx, clock, { x: clock.x, y: clock.y - 4 }, '#3b2a20');
  line(ctx, clock, { x: clock.x + 3, y: clock.y }, '#3b2a20');
}

export function drawGondola(ctx: CanvasRenderingContext2D, L: Layout, f: Fixture, qty: number) {
  const h = 46;
  floorShadow(ctx, L, f.gx, f.gy, f.w, f.d, 0.2);
  const { C, D } = box(ctx, L, f.gx, f.gy, f.w, f.d, h, { top: '#d9dde3', left: '#4a4f5a', right: '#9aa1ad' });
  const ux = C.x - D.x;
  const uy = C.y - D.y;
  // боковины
  line(ctx, D, { x: D.x, y: D.y - h }, '#c8cdd5', 2);
  const levels = [3, 14, 25, 36];
  for (const lv of levels) {
    poly(ctx, [{ x: D.x, y: D.y - lv }, { x: C.x, y: C.y - lv }, { x: C.x, y: C.y - lv + 2 }, { x: D.x, y: D.y - lv + 2 }], '#e8ebef');
  }
  const iw = ITEM_W[f.pid] ?? 4;
  const per = Math.max(3, Math.floor((ux - 4) / (iw + 1)));
  const shown = Math.min(qty, per * levels.length);
  for (let k = 0; k < shown; k++) {
    const lv = levels[Math.floor(k / per)];
    const t = ((k % per) * (iw + 1) + 3) / ux;
    drawItem(ctx, f.pid, D.x + ux * t, D.y + uy * t - lv, k);
  }
  // ценник
  const tag = { x: Math.round(D.x + ux * 0.45), y: Math.round(D.y + uy * 0.45) + 1 };
  ctx.fillStyle = qty === 0 ? '#e0604f' : '#fff7c2';
  ctx.fillRect(tag.x - 4, tag.y - 3, 9, 5);
  ctx.fillStyle = qty === 0 ? '#ffffff' : '#3b2a20';
  ctx.fillRect(tag.x - 2, tag.y - 2, 5, 1);
  ctx.fillRect(tag.x - 2, tag.y, 3, 1);
}

export function drawFridge(ctx: CanvasRenderingContext2D, L: Layout, f: Fixture, qty: number, lit: number) {
  const h = 58;
  floorShadow(ctx, L, f.gx, f.gy, f.w, f.d, 0.22);
  const { B, C } = box(ctx, L, f.gx, f.gy, f.w, f.d, h, { top: '#eef1f5', left: '#c9cfd8', right: '#e3e7ee' });
  // стеклянная дверь на правой грани
  const ux = C.x - B.x;
  const uy = C.y - B.y;
  const at = (t: number, z: number) => ({ x: B.x + ux * t, y: B.y + uy * t - z });
  poly(ctx, [at(0.08, 4), at(0.92, 4), at(0.92, h - 10), at(0.08, h - 10)], '#5b6573');
  poly(ctx, [at(0.12, 6), at(0.88, 6), at(0.88, h - 12), at(0.12, h - 12)], '#bfe6f5');
  // шапка
  poly(ctx, [at(0, h - 9), at(1, h - 9), at(1, h - 2), at(0, h - 2)], '#2f6fb0');
  const levels = [8, 19, 30, 41];
  for (const lv of levels) line(ctx, at(0.12, lv - 1), at(0.88, lv - 1), 'rgba(90,110,130,0.6)');
  const iw = ITEM_W[f.pid] ?? 3;
  const span = Math.abs(ux) * 0.76;
  const per = Math.max(3, Math.floor(span / (iw + 1)));
  const shown = Math.min(qty, per * levels.length);
  for (let k = 0; k < shown; k++) {
    const lv = levels[Math.floor(k / per)];
    const t = 0.14 + ((k % per) * (iw + 1)) / Math.abs(ux);
    const p = at(t, lv);
    drawItem(ctx, f.pid, p.x - iw, p.y, k);
  }
  // блик и ручка
  line(ctx, at(0.2, 10), at(0.3, h - 16), 'rgba(255,255,255,0.55)');
  line(ctx, at(0.5, 14), at(0.5, h - 18), '#8a94a3', 1);
  // свечение
  const c = at(0.5, h / 2);
  glow(ctx, c.x, c.y, 26, 'rgba(160,220,255,ALPHA)', 0.18 + lit * 0.15);
}

export function drawCounter(ctx: CanvasRenderingContext2D, L: Layout) {
  const c = L.counter;
  floorShadow(ctx, L, c.gx, c.gy, c.w, c.d, 0.22);
  const chain = L.stage === 'chain';
  const col = chain ? { top: '#f4efe9', left: '#d8473b', right: '#b83a2f' } : { top: '#e0b07a', left: '#9c5f36', right: '#7d4a2a' };
  const { C, D } = box(ctx, L, c.gx, c.gy, c.w, c.d, c.h, col);
  // дверцы на фасаде
  const ux = C.x - D.x;
  const uy = C.y - D.y;
  for (const t of [0.25, 0.5, 0.75]) line(ctx, { x: D.x + ux * t, y: D.y + uy * t - 2 }, { x: D.x + ux * t, y: D.y + uy * t - c.h + 4 }, 'rgba(0,0,0,0.25)');
  // касса
  box(ctx, L, c.gx + 1.45, c.gy + 0.15, 0.5, 0.45, 7, { top: '#3a3f4a', left: '#2c3038', right: '#22252c' }, c.h);
  const scr = iso(L, c.gx + 1.6, c.gy + 0.2, c.h + 14);
  ctx.fillStyle = '#2c3038';
  ctx.fillRect(Math.round(scr.x) - 4, Math.round(scr.y) - 2, 8, 7);
  ctx.fillStyle = '#8fe08a';
  ctx.fillRect(Math.round(scr.x) - 3, Math.round(scr.y) - 1, 6, 4);
  // витрина со сладким / стенд
  if (chain) {
    box(ctx, L, c.gx + 0.15, c.gy + 0.1, 0.9, 0.6, 12, { top: 'rgba(210,235,245,0.75)', left: 'rgba(190,225,240,0.8)', right: 'rgba(170,210,230,0.8)' }, c.h);
    for (let i = 0; i < 6; i++) {
      const p = iso(L, c.gx + 0.3 + (i % 3) * 0.25, c.gy + 0.25 + Math.floor(i / 3) * 0.25, c.h + 3);
      ellipse(ctx, p.x, p.y, 2, 1.5, i % 2 ? '#d9963a' : '#a85a2a');
    }
  } else {
    box(ctx, L, c.gx + 0.2, c.gy + 0.15, 0.6, 0.45, 9, { top: '#f2c94c', left: '#d6577e', right: '#b8456a' }, c.h);
    for (let i = 0; i < 5; i++) {
      const p = iso(L, c.gx + 0.28 + i * 0.1, c.gy + 0.2, c.h + 9);
      ctx.fillStyle = ['#e0604f', '#4f86c6', '#6fb55a', '#f2c94c', '#9466b8'][i];
      ctx.fillRect(Math.round(p.x), Math.round(p.y) - 3, 2, 3);
    }
  }
  // табличка «КАССА»
  const sp = iso(L, c.gx + 1.7, c.gy + 0.4, c.h + 46);
  line(ctx, { x: sp.x, y: 0 }, sp, 'rgba(60,40,30,0.7)');
  ctx.fillStyle = '#3b2a20';
  ctx.fillRect(Math.round(sp.x) - 19, Math.round(sp.y), 38, 11);
  ctx.fillStyle = chain ? '#d8473b' : '#e0802e';
  ctx.fillRect(Math.round(sp.x) - 18, Math.round(sp.y) + 1, 36, 9);
  ctx.font = '6px "Press Start 2P", monospace';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('КАССА', Math.round(sp.x) - 15, Math.round(sp.y) + 3);
}

export function drawPlant(ctx: CanvasRenderingContext2D, L: Layout, gx: number, gy: number, big = true) {
  floorShadow(ctx, L, gx, gy, 0.45, 0.45, 0.2);
  box(ctx, L, gx, gy, 0.45, 0.45, 10, { top: '#5a3a24', left: '#c0643f', right: '#9e4f30' });
  const s = iso(L, gx + 0.22, gy + 0.22, 10);
  const leaf = (dx: number, dy: number, rx: number, ry: number, c: string) => ellipse(ctx, s.x + dx, s.y + dy, rx, ry, c);
  const k = big ? 1.4 : 1;
  leaf(-5 * k, -7 * k, 3 * k, 7 * k, '#3f7a31');
  leaf(5 * k, -7 * k, 3 * k, 7 * k, '#3f7a31');
  leaf(0, -11 * k, 3 * k, 8 * k, '#58a043');
  leaf(-2 * k, -13 * k, 1.5 * k, 3 * k, '#86cc62');
}

export function drawCrates(ctx: CanvasRenderingContext2D, L: Layout, gx: number, gy: number) {
  floorShadow(ctx, L, gx, gy, 0.9, 0.7, 0.2);
  box(ctx, L, gx, gy, 0.9, 0.7, 12, { top: '#c99a62', left: '#a8773f', right: '#8a5f30' });
  box(ctx, L, gx + 0.1, gy + 0.05, 0.6, 0.55, 10, { top: '#d9aa72', left: '#b8874f', right: '#9a6f40' }, 12);
  const p = iso(L, gx + 0.4, gy + 0.6, 6);
  ctx.fillStyle = '#e8d6a8';
  ctx.fillRect(Math.round(p.x) - 1, Math.round(p.y) - 4, 3, 6);
}

export function drawLamps(ctx: CanvasRenderingContext2D, L: Layout, lit: number) {
  for (const l of L.lamps) {
    const f = iso(L, l.x, l.y);
    const lamp = { x: f.x, y: f.y - 96 };
    // свет на полу
    glow(ctx, f.x, f.y, 46, 'rgba(255,214,140,ALPHA)', 0.1 + lit * 0.12);
    line(ctx, { x: lamp.x, y: 0 }, { x: lamp.x, y: lamp.y - 4 }, 'rgba(30,20,15,0.8)');
    ctx.fillStyle = '#2b2b30';
    ctx.fillRect(Math.round(lamp.x) - 5, Math.round(lamp.y) - 5, 10, 4);
    ctx.fillStyle = '#ffe3a0';
    ctx.fillRect(Math.round(lamp.x) - 4, Math.round(lamp.y) - 1, 8, 3);
    glow(ctx, lamp.x, lamp.y + 1, 14, 'rgba(255,220,150,ALPHA)', 0.35 + lit * 0.2);
  }
}

export function drawVignette(ctx: CanvasRenderingContext2D, L: Layout, evening: number) {
  const g = ctx.createRadialGradient(L.vw / 2, L.vh / 2, L.vh * 0.35, L.vw / 2, L.vh / 2, L.vw * 0.65);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(0,0,0,${0.35 + evening * 0.15})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, L.vw, L.vh);
}
