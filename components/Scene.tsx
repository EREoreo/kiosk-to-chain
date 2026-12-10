'use client';

import { useEffect, useRef } from 'react';
import { productById, productsForStage } from '@/engine/data';
import type { Customer, GameState, StageId } from '@/engine/types';

/*
 * Изометрическая пиксельная сцена. Всё рисуется кодом, без внешних ассетов.
 * Сетка: x вправо-вниз, y влево-вниз. Тайл 2:1.
 */

const W = 480;
const H = 270;

type P = { x: number; y: number };

interface Layout {
  stage: StageId;
  tw: number;
  th: number;
  cols: number;
  rows: number;
  wall: number;
  ox: number;
  oy: number;
  pids: string[];
  aisleX: number;
  corridorY: number;
  entrance: P;
  exit: P;
  counter: { gx: number; gy: number; w: number; d: number; h: number };
  cashier: P;
}

const SKINS = ['#f6d1b0', '#e2a77a', '#b97a52', '#8a5536'];
const HAIRS = ['#3b2a20', '#6b3e26', '#d9a15b', '#e8d27a', '#8c8c8c', '#a33b2a'];
const SHIRTS = ['#e0604f', '#4f86c6', '#6fb55a', '#e89a3c', '#9466b8', '#3fa391', '#d6577e', '#f2c94c'];
const PANTS = ['#3d4a73', '#4a3b33', '#5c5c66', '#2f5d50'];

function makeLayout(stage: StageId): Layout {
  const pids = productsForStage(stage).map((p) => p.id);
  const kiosk = stage === 'kiosk';
  const tw = kiosk ? 48 : 40;
  const th = tw / 2;
  const cols = Math.max(pids.length + 1, 4);
  const rows = kiosk ? 4 : 6;
  const wall = kiosk ? 64 : 58;
  const ox = Math.round(W / 2 + ((rows - cols) * tw) / 4);
  const totalH = wall + ((cols + rows) * th) / 2;
  const oy = Math.round((H - totalH) / 2 + wall + (kiosk ? -6 : 2));
  return {
    stage,
    tw,
    th,
    cols,
    rows,
    wall,
    ox,
    oy,
    pids,
    aisleX: cols - 1.2,
    corridorY: 1.55,
    entrance: kiosk ? { x: cols + 1.5, y: rows + 1.2 } : { x: cols - 0.7, y: rows + 0.4 },
    exit: { x: cols + 6, y: rows + 0.6 },
    counter: kiosk ? { gx: 0.25, gy: rows - 0.85, w: cols - 0.9, d: 0.6, h: 18 } : { gx: 0.4, gy: rows - 2.7, w: 2.2, d: 0.75, h: 18 },
    cashier: kiosk ? { x: 1.6, y: rows - 1.45 } : { x: 1.5, y: rows - 3.15 },
  };
}

function iso(L: Layout, x: number, y: number, z = 0): P {
  return { x: L.ox + ((x - y) * L.tw) / 2, y: L.oy + ((x + y) * L.th) / 2 - z };
}

function slot(L: Layout, i: number): P {
  if (L.stage === 'kiosk') return { x: 1.3 + i * 0.75, y: L.rows + 0.55 };
  return { x: 1.5 + i * 0.72, y: L.rows - 1.25 };
}

function spot(L: Layout, pid: string, id: number): P {
  const i = Math.max(0, L.pids.indexOf(pid));
  const j = ((id * 37) % 7) / 7 - 0.5;
  if (L.stage === 'kiosk') {
    // У ларька лишние покупатели ждут снаружи, кучкой
    return { x: L.cols + 0.6 + j * 0.8, y: L.rows + 1.6 + (((id * 13) % 5) / 5) * 0.8 };
  }
  return { x: i + 0.5 + j * 0.35, y: 1.2 + Math.abs(j) * 0.3 };
}

/* ---------- примитивы ---------- */

function poly(ctx: CanvasRenderingContext2D, pts: P[], fill: string, stroke?: string) {
  ctx.beginPath();
  ctx.moveTo(Math.round(pts[0].x), Math.round(pts[0].y));
  for (let i = 1; i < pts.length; i++) ctx.lineTo(Math.round(pts[i].x), Math.round(pts[i].y));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

interface BoxColors { top: string; left: string; right: string }

function box(ctx: CanvasRenderingContext2D, L: Layout, gx: number, gy: number, w: number, d: number, h: number, c: BoxColors, z = 0) {
  const A = iso(L, gx, gy, z);
  const B = iso(L, gx + w, gy, z);
  const C = iso(L, gx + w, gy + d, z);
  const D = iso(L, gx, gy + d, z);
  const up = (p: P) => ({ x: p.x, y: p.y - h });
  poly(ctx, [D, C, up(C), up(D)], c.left);
  poly(ctx, [B, C, up(C), up(B)], c.right);
  poly(ctx, [up(A), up(B), up(C), up(D)], c.top);
  ctx.beginPath();
  for (const [i, p] of [up(A), up(B), B, C, D, up(D)].entries()) {
    if (i === 0) ctx.moveTo(Math.round(p.x) + 0.5, Math.round(p.y) + 0.5);
    else ctx.lineTo(Math.round(p.x) + 0.5, Math.round(p.y) + 0.5);
  }
  ctx.closePath();
  ctx.strokeStyle = 'rgba(52,32,20,0.65)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // светлое ребро
  ctx.beginPath();
  ctx.moveTo(Math.round(up(C).x) + 0.5, Math.round(up(C).y) + 0.5);
  ctx.lineTo(Math.round(C.x) + 0.5, Math.round(C.y) + 0.5);
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.stroke();
}

function shadow(ctx: CanvasRenderingContext2D, s: P, rx = 6, ry = 3) {
  ctx.fillStyle = 'rgba(40,25,15,0.22)';
  ctx.beginPath();
  ctx.ellipse(Math.round(s.x), Math.round(s.y), rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

interface PersonOpts {
  bag?: string | null;
  carry?: boolean;
  apron?: boolean;
  cap?: string;
  flip?: boolean;
  alpha?: number;
}

function drawPerson(ctx: CanvasRenderingContext2D, s: P, look: number, frame: number, moving: boolean, o: PersonOpts = {}) {
  ctx.globalAlpha = o.alpha ?? 1;
  shadow(ctx, s);
  const x = Math.round(s.x) - 5;
  const bob = moving ? frame % 2 : 0;
  const y = Math.round(s.y) - 24 - bob;
  const r = (xx: number, yy: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x + xx, y + yy, w, h);
  };
  const skin = SKINS[look % SKINS.length];
  const hair = HAIRS[(look >> 2) % HAIRS.length];
  const shirt = SHIRTS[(look >> 4) % SHIRTS.length];
  const pants = PANTS[(look >> 7) % PANTS.length];
  const step = moving ? frame % 2 : 0;
  // ноги
  r(2, 17, 3, step ? 6 : 7, pants);
  r(6, 17, 3, step ? 7 : 6, pants);
  r(2, 23 - (step ? 1 : 0), 3, 1, '#2b1d14');
  r(6, 23 - (step ? 0 : 1), 3, 1, '#2b1d14');
  // тело
  r(1, 9, 9, 9, shirt);
  r(1, 9, 9, 1, 'rgba(255,255,255,0.25)');
  r(0, 10, 1, 6, shirt);
  r(10, 10, 1, 6, shirt);
  r(0, 16, 1, 1, skin);
  r(10, 16, 1, 1, skin);
  if (o.apron) {
    r(3, 11, 5, 7, '#fff4dc');
    r(5, 9, 1, 2, '#fff4dc');
  }
  // голова
  r(2, 2, 7, 7, skin);
  r(2, 1, 7, 3, hair);
  r(o.flip ? 8 : 1, 2, 2, 4, hair);
  if (o.cap) {
    r(1, 0, 9, 2, o.cap);
    r(o.flip ? -1 : 8, 2, 3, 1, o.cap);
  }
  const ex = o.flip ? 3 : 4;
  r(ex, 5, 1, 1, '#2b1d14');
  r(ex + 3, 5, 1, 1, '#2b1d14');
  r(ex + 1, 7, 2, 1, 'rgba(150,60,50,0.5)');
  if (o.bag) {
    r(9, 12, 5, 6, '#e9c896');
    r(9, 12, 5, 1, '#c99c5e');
    r(10, 14, 3, 2, o.bag);
  }
  if (o.carry) {
    r(-1, 7, 13, 9, '#c28a52');
    r(-1, 7, 13, 1, '#e0b07a');
    r(4, 7, 3, 9, '#e8d6a8');
  }
  ctx.globalAlpha = 1;
}

/* ---------- акторы ---------- */

type ActorState = 'enter' | 'browse' | 'toQueue' | 'queue' | 'leave' | 'courierIn' | 'courierDrop' | 'courierOut';

interface Actor {
  id: number;
  kind: 'customer' | 'courier';
  look: number;
  pos: P;
  path: P[];
  state: ActorState;
  wait: number;
  delay: number;
  bag: string | null;
  carry: boolean;
  auto: boolean;
  productId: string;
  qty: number;
  slotIndex: number;
  flip: boolean;
  moving: boolean;
  t: number;
}

interface Floater { s: P; text: string; color: string; t: number }

const SPEED = 0.05;

function routeToShelf(L: Layout, from: P, to: P): P[] {
  if (L.stage === 'kiosk') return [to];
  return [{ x: L.aisleX, y: from.y > L.rows - 1 ? L.rows - 0.4 : from.y }, { x: L.aisleX, y: L.corridorY }, { x: to.x, y: L.corridorY }, to];
}

function routeToQueue(L: Layout, from: P, to: P): P[] {
  if (L.stage === 'kiosk') return [to];
  return [{ x: from.x, y: L.corridorY }, { x: L.aisleX, y: L.corridorY }, { x: L.aisleX, y: to.y }, to];
}

function routeOut(L: Layout, from: P): P[] {
  if (L.stage === 'kiosk') return [{ x: from.x, y: L.rows + 1.3 }, L.exit];
  return [{ x: from.x, y: L.rows - 0.4 }, L.entrance, { x: L.entrance.x + 1, y: L.rows + 1.2 }, L.exit];
}

/* ---------- окружение ---------- */

function noise(i: number) {
  const s = Math.sin(i * 12.9898) * 43758.5453;
  return s - Math.floor(s);
}

function drawGround(ctx: CanvasRenderingContext2D, L: Layout) {
  ctx.fillStyle = '#9cc96b';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#8cbb5e';
  for (let i = 0; i < 260; i++) ctx.fillRect(Math.floor(noise(i) * W), Math.floor(noise(i + 999) * H), 2, 1);
  ctx.fillStyle = '#b4da82';
  for (let i = 0; i < 120; i++) ctx.fillRect(Math.floor(noise(i + 333) * W), Math.floor(noise(i + 777) * H), 1, 1);
  // тротуар вокруг здания
  for (let gx = -2; gx < L.cols + 4; gx++) {
    for (let gy = -2; gy < L.rows + 3; gy++) {
      const inside = gx >= 0 && gx < L.cols && gy >= 0 && gy < L.rows;
      if (inside) continue;
      const near = gx >= -1 && gx <= L.cols + 1 && gy >= -1 && gy <= L.rows + 1;
      const road = gy >= L.rows + 2 || gx >= L.cols + 3;
      if (!near && !road) continue;
      const A = iso(L, gx, gy);
      const B = iso(L, gx + 1, gy);
      const C = iso(L, gx + 1, gy + 1);
      const D = iso(L, gx, gy + 1);
      const col = road ? ((gx + gy) % 2 ? '#7d7a7f' : '#86838a') : (gx + gy) % 2 ? '#d9cfbd' : '#cfc4b0';
      poly(ctx, [A, B, C, D], col);
    }
  }
}

function drawTree(ctx: CanvasRenderingContext2D, L: Layout, gx: number, gy: number, frame: number) {
  const s = iso(L, gx, gy);
  shadow(ctx, s, 12, 5);
  ctx.fillStyle = '#7a4d2c';
  ctx.fillRect(Math.round(s.x) - 2, Math.round(s.y) - 14, 4, 14);
  const sway = Math.sin(frame / 40 + gx) * 0.8;
  const cx = Math.round(s.x + sway);
  const cy = Math.round(s.y) - 22;
  const blob = (dx: number, dy: number, r: number, c: string) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(cx + dx, cy + dy, r, 0, Math.PI * 2);
    ctx.fill();
  };
  blob(0, 2, 11, '#4f8f3a');
  blob(-5, -2, 8, '#5fa346');
  blob(5, -4, 8, '#5fa346');
  blob(0, -8, 7, '#72b854');
  blob(-3, -9, 3, '#8fd06a');
}

function drawLamp(ctx: CanvasRenderingContext2D, L: Layout, gx: number, gy: number, lit: number) {
  const s = iso(L, gx, gy);
  shadow(ctx, s, 4, 2);
  ctx.fillStyle = '#3f3a44';
  ctx.fillRect(Math.round(s.x) - 1, Math.round(s.y) - 34, 2, 34);
  ctx.fillRect(Math.round(s.x) - 3, Math.round(s.y) - 36, 6, 3);
  ctx.fillStyle = lit > 0.3 ? '#ffe9a0' : '#d8d3c4';
  ctx.fillRect(Math.round(s.x) - 2, Math.round(s.y) - 33, 4, 3);
  if (lit > 0.3) {
    const g = ctx.createRadialGradient(s.x, s.y - 30, 1, s.x, s.y - 30, 26);
    g.addColorStop(0, `rgba(255,230,150,${0.45 * lit})`);
    g.addColorStop(1, 'rgba(255,230,150,0)');
    ctx.fillStyle = g;
    ctx.fillRect(s.x - 26, s.y - 56, 52, 52);
  }
}

const THEMES: Record<StageId, { floorA: string; floorB: string; wallL: string; wallR: string; trim: string; base: string; sign: string; signText: string }> = {
  kiosk: { floorA: '#d6a66e', floorB: '#c9965f', wallL: '#5f9c74', wallR: '#73b388', trim: '#e8f1d8', base: '#3f6b51', sign: '#2f3b4a', signText: '#ffd75e' },
  shop: { floorA: '#efe2c6', floorB: '#e2d1ae', wallL: '#e3bf8c', wallR: '#f1d3a4', trim: '#fff5e0', base: '#a8774a', sign: '#7a3f2a', signText: '#ffe7a8' },
  chain: { floorA: '#e8edf2', floorB: '#d6dee8', wallL: '#c9533c', wallR: '#e2694e', trim: '#fff3e8', base: '#7d2f22', sign: '#ffffff', signText: '#c9533c' },
};

function drawRoom(ctx: CanvasRenderingContext2D, L: Layout, signText: string, lit: number) {
  const T = THEMES[L.stage];
  // пол
  for (let gx = 0; gx < L.cols; gx++) {
    for (let gy = 0; gy < L.rows; gy++) {
      const A = iso(L, gx, gy);
      const B = iso(L, gx + 1, gy);
      const C = iso(L, gx + 1, gy + 1);
      const D = iso(L, gx, gy + 1);
      poly(ctx, [A, B, C, D], (gx + gy) % 2 ? T.floorA : T.floorB);
      if (L.stage === 'kiosk') {
        ctx.strokeStyle = 'rgba(120,70,30,0.25)';
        ctx.beginPath();
        ctx.moveTo(Math.round(D.x), Math.round(D.y));
        ctx.lineTo(Math.round(C.x), Math.round(C.y));
        ctx.stroke();
      }
    }
  }
  // коврик у входа
  if (L.stage !== 'kiosk') {
    const gx = L.cols - 1.2;
    const gy = L.rows - 0.9;
    poly(ctx, [iso(L, gx, gy), iso(L, gx + 0.9, gy), iso(L, gx + 0.9, gy + 0.8), iso(L, gx, gy + 0.8)], '#b5493b');
  }
  const O = iso(L, 0, 0);
  const R = iso(L, L.cols, 0);
  const Lf = iso(L, 0, L.rows);
  const up = (p: P, h: number) => ({ x: p.x, y: p.y - h });
  // левая стена
  poly(ctx, [O, Lf, up(Lf, L.wall), up(O, L.wall)], T.wallL);
  // правая стена
  poly(ctx, [O, R, up(R, L.wall), up(O, L.wall)], T.wallR);
  // обои / доски
  ctx.save();
  ctx.globalAlpha = 0.12;
  for (let i = 1; i < L.cols * 2; i++) {
    const a = iso(L, i / 2, 0);
    ctx.strokeStyle = '#000';
    ctx.beginPath();
    ctx.moveTo(Math.round(a.x) + 0.5, Math.round(a.y));
    ctx.lineTo(Math.round(a.x) + 0.5, Math.round(a.y - L.wall));
    ctx.stroke();
  }
  ctx.restore();
  // плинтус
  poly(ctx, [O, R, up(R, 4), up(O, 4)], T.base);
  poly(ctx, [O, Lf, up(Lf, 4), up(O, 4)], T.base);
  // верхняя кромка
  poly(ctx, [up(O, L.wall), up(R, L.wall), up(R, L.wall + 4), up(O, L.wall + 4)], T.trim);
  poly(ctx, [up(O, L.wall), up(Lf, L.wall), up(Lf, L.wall + 4), up(O, L.wall + 4)], T.trim);
  // окна на левой стене
  const winColor = lit > 0.45 ? '#ffe6a3' : '#bfe4f2';
  for (let gy = 1; gy < L.rows - 1; gy += 2) {
    const a = iso(L, 0, gy + 0.2);
    const b = iso(L, 0, gy + 1.3);
    const top = L.wall - 10;
    const bot = L.wall - 36;
    poly(ctx, [up(a, bot), up(b, bot), up(b, top), up(a, top)], '#fff5e0');
    const a2 = iso(L, 0, gy + 0.3);
    const b2 = iso(L, 0, gy + 1.2);
    poly(ctx, [up(a2, bot + 2), up(b2, bot + 2), up(b2, top - 2), up(a2, top - 2)], winColor);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    const m = iso(L, 0, gy + 0.55);
    ctx.fillRect(Math.round(m.x), Math.round(m.y - top + 3), 1, 8);
  }
  // навес у ларька
  if (L.stage === 'kiosk') {
    for (let i = 0; i < L.cols * 2; i++) {
      const a = iso(L, i / 2, 0);
      const b = iso(L, (i + 1) / 2, 0);
      const hTop = L.wall - 2;
      const hBot = L.wall - 14;
      poly(ctx, [up(a, hBot), up(b, hBot), up(b, hTop), up(a, hTop)], i % 2 ? '#fff3df' : '#e0604f');
    }
  }
  // вывеска на правой стене (текст по наклону стены)
  const sx0 = 0.5;
  const sx1 = L.cols - 0.5;
  const sTop = L.stage === 'kiosk' ? L.wall + 18 : L.wall - 4;
  const sBot = sTop - 13;
  const a = iso(L, sx0, 0);
  const b = iso(L, sx1, 0);
  poly(ctx, [up(a, sBot), up(b, sBot), up(b, sTop), up(a, sTop)], THEMES[L.stage].sign, 'rgba(40,20,10,0.7)');
  if (L.stage === 'kiosk') {
    ctx.fillStyle = '#3f3a44';
    ctx.fillRect(Math.round(a.x) + 6, Math.round(a.y - sBot), 2, sBot - L.wall + 2);
    ctx.fillRect(Math.round(b.x) - 8, Math.round(b.y - sBot), 2, sBot - L.wall + 2);
  }
  ctx.save();
  ctx.font = '8px "Press Start 2P", monospace';
  ctx.textBaseline = 'alphabetic';
  const slope = L.th / L.tw;
  const textW = ctx.measureText(signText).width;
  const mid = iso(L, (sx0 + sx1) / 2, 0);
  const startX = mid.x - textW / 2;
  const startY = mid.y - sBot - 3 - (textW / 2) * slope;
  ctx.setTransform(1, slope, 0, 1, Math.round(startX), Math.round(startY));
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillText(signText, 1, 1);
  ctx.fillStyle = T.signText;
  ctx.fillText(signText, 0, 0);
  ctx.restore();
}

function drawShelf(ctx: CanvasRenderingContext2D, L: Layout, i: number, pid: string, qty: number) {
  const gx = i + 0.08;
  const gy = 0.06;
  const w = 0.84;
  const d = 0.7;
  const h = 36;
  box(ctx, L, gx, gy, w, d, h, { top: '#c98d5a', left: '#a86d42', right: '#8a5532' });
  const D = iso(L, gx, gy + d);
  const C = iso(L, gx + w, gy + d);
  const ux = C.x - D.x;
  const uy = C.y - D.y;
  const color = productById(pid).color;
  const levels = [5, 16, 27];
  // полки
  ctx.strokeStyle = 'rgba(70,40,20,0.6)';
  for (const lv of levels) {
    ctx.beginPath();
    ctx.moveTo(Math.round(D.x) + 0.5, Math.round(D.y - lv) + 0.5);
    ctx.lineTo(Math.round(C.x) + 0.5, Math.round(C.y - lv) + 0.5);
    ctx.stroke();
  }
  const perLevel = 6;
  const shown = Math.min(qty, perLevel * levels.length);
  for (let k = 0; k < shown; k++) {
    const lv = levels[Math.floor(k / perLevel)];
    const t = ((k % perLevel) + 0.6) / (perLevel + 0.2);
    const px = Math.round(D.x + ux * t);
    const py = Math.round(D.y + uy * t - lv);
    ctx.fillStyle = 'rgba(40,20,10,0.55)';
    ctx.fillRect(px - 2, py - 7, 4, 7);
    ctx.fillStyle = color;
    ctx.fillRect(px - 1, py - 6, 3, 6);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillRect(px - 1, py - 6, 1, 2);
  }
  // ценник
  const tag = { x: Math.round(D.x + ux * 0.5) - 5, y: Math.round(D.y + uy * 0.5) + 1 };
  ctx.fillStyle = qty === 0 ? '#e0604f' : '#fff5e0';
  ctx.fillRect(tag.x, tag.y - 4, 10, 6);
  ctx.fillStyle = qty === 0 ? '#fff' : color === '#ffffff' ? '#9ab' : color;
  ctx.fillRect(tag.x + 2, tag.y - 3, 6, 4);
  if (qty === 0) {
    ctx.fillStyle = '#e0604f';
    ctx.fillRect(tag.x + 3, tag.y - 2, 4, 2);
  }
}

function drawCounter(ctx: CanvasRenderingContext2D, L: Layout) {
  const c = L.counter;
  box(ctx, L, c.gx, c.gy, c.w, c.d, c.h, { top: '#d9a066', left: '#9c5f36', right: '#7d4a2a' });
  // касса
  const rx = L.stage === 'kiosk' ? c.gx + 0.35 : c.gx + 0.3;
  box(ctx, L, rx, c.gy + 0.12, 0.45, 0.4, 8, { top: '#4a4f5c', left: '#3a3e49', right: '#2c2f38' }, c.h);
  const scr = iso(L, rx + 0.2, c.gy + 0.12, c.h + 8);
  ctx.fillStyle = '#8fe08a';
  ctx.fillRect(Math.round(scr.x) - 3, Math.round(scr.y) - 3, 6, 3);
}

function drawFridge(ctx: CanvasRenderingContext2D, L: Layout, gx: number) {
  box(ctx, L, gx + 0.1, 0.08, 0.8, 0.65, 46, { top: '#f2f5f8', left: '#dfe6ee', right: '#c3ccd8' });
  const D = iso(L, gx + 0.1, 0.73);
  const C = iso(L, gx + 0.9, 0.73);
  poly(ctx, [{ x: D.x + 2, y: D.y - 6 }, { x: C.x - 2, y: C.y - 6 }, { x: C.x - 2, y: C.y - 40 }, { x: D.x + 2, y: D.y - 40 }], '#9fd4ea');
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.fillRect(Math.round(D.x) + 4, Math.round(D.y) - 36, 1, 18);
}

function drawPlant(ctx: CanvasRenderingContext2D, L: Layout, gx: number, gy: number) {
  box(ctx, L, gx, gy, 0.4, 0.4, 9, { top: '#7a4a2c', left: '#c0643f', right: '#9e4f30' });
  const s = iso(L, gx + 0.2, gy + 0.2, 9);
  const leaf = (dx: number, dy: number, c: string) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.ellipse(s.x + dx, s.y + dy, 3, 6, dx / 10, 0, Math.PI * 2);
    ctx.fill();
  };
  leaf(-4, -6, '#4f8f3a');
  leaf(4, -6, '#4f8f3a');
  leaf(0, -9, '#6fb55a');
}

/* ---------- компонент ---------- */

export function Scene({ state, storeId }: { state: GameState; storeId: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef(state);
  const storeRef = useRef(storeId);
  stateRef.current = state;
  storeRef.current = storeId;

  const fx = useRef({
    actors: new Map<number, Actor>(),
    couriers: [] as Actor[],
    leaving: [] as Actor[],
    floaters: [] as Floater[],
    lastOp: state.ops.length ? state.ops[state.ops.length - 1].id : 0,
    queueIds: [] as number[],
    store: '',
    stage: '' as StageId | '',
    nextCourier: -1,
  });

  // Синхронизация акторов с очередью и новыми операциями
  useEffect(() => {
    const f = fx.current;
    const L = makeLayout(state.stage);
    const queue: Customer[] = state.queue.filter((c) => c.storeId === storeId);
    const fresh = state.ops.filter((o) => o.id > f.lastOp);
    f.lastOp = state.ops.length ? state.ops[state.ops.length - 1].id : 0;

    const rebuild = f.store !== storeId || f.stage !== state.stage || fresh.length > 40;
    if (rebuild) {
      if (fresh.length > 40 && f.store === storeId) {
        f.floaters.push({ s: { x: W / 2 - 40, y: 40 }, text: `+${fresh.length} ОПЕРАЦИЙ`, color: '#ffd75e', t: 0 });
      }
      f.store = storeId;
      f.stage = state.stage;
      f.actors.clear();
      f.couriers = [];
      f.leaving = [];
      queue.forEach((c, i) => {
        const a = newCustomer(L, c, 0);
        if (i < 6) {
          a.state = 'queue';
          a.pos = slot(L, i);
        } else {
          a.state = 'browse';
          a.pos = spot(L, c.productId, c.id);
          a.wait = 999999;
        }
        a.path = [];
        f.actors.set(c.id, a);
      });
      f.queueIds = queue.map((c) => c.id);
      return;
    }

    // ушедшие покупатели ↔ новые продажи этого магазина
    const sales = fresh.filter((o) => o.type === 'sale' && o.storeId === storeId);
    const current = new Set(queue.map((c) => c.id));
    const removed = f.queueIds.filter((id) => !current.has(id));
    removed.forEach((id, k) => {
      const a = f.actors.get(id);
      f.actors.delete(id);
      const op = sales[k];
      if (!a) return;
      if (removed.length > 14 && k >= 6) return; // при закрытии дня не устраиваем толпу
      a.state = 'leave';
      a.path = routeOut(L, a.pos);
      a.delay = removed.length > 1 ? k * 6 : 0;
      a.bag = op && op.status === 'done' ? productById(op.lines[0].productId).color : null;
      f.leaving.push(a);
      const head = iso(L, a.pos.x, a.pos.y);
      if (op) {
        f.floaters.push(
          op.status === 'done'
            ? { s: { x: head.x - 8, y: head.y - 30 }, text: `+${op.cashDelta}`, color: '#3f8f3a', t: -k * 6 }
            : { s: { x: head.x - 10, y: head.y - 30 }, text: 'НЕТ!', color: '#d0453a', t: -k * 6 },
        );
      }
    });

    // новые покупатели входят по очереди
    let k = 0;
    for (const c of queue) {
      if (!f.actors.has(c.id)) {
        f.actors.set(c.id, newCustomer(L, c, k * 18));
        k++;
      }
    }
    f.queueIds = queue.map((c) => c.id);

    // курьеры с поставками
    let ci = 0;
    for (const op of fresh) {
      if (op.storeId !== storeId) continue;
      if (op.type === 'supply') {
        if (op.status === 'done') {
          const pid = op.lines[0].productId;
          const target = L.stage === 'kiosk' ? { x: L.cols - 0.6, y: L.rows - 0.4 } : { x: L.pids.indexOf(pid) + 0.5, y: 1.15 };
          f.couriers.push({
            id: f.nextCourier--,
            kind: 'courier',
            look: 300 + ci * 77,
            pos: { ...L.entrance },
            path: routeToShelf(L, L.entrance, target),
            state: 'courierIn',
            wait: 0,
            delay: ci * 14,
            bag: null,
            carry: true,
            auto: op.source === 'auto',
            productId: pid,
            qty: op.lines[0].qty,
            slotIndex: -1,
            flip: false,
            moving: false,
            t: 0,
          });
          ci++;
        } else {
          const s = iso(L, L.entrance.x, L.entrance.y);
          f.floaters.push({ s: { x: s.x - 30, y: s.y - 30 }, text: 'НЕТ ДЕНЕГ', color: '#d0453a', t: 0 });
        }
      } else if (op.type === 'withdraw') {
        f.floaters.push({ s: { x: W / 2 - 50, y: 34 }, text: `ВЛАДЕЛЕЦ +${op.ownerDelta}`, color: '#2f78b5', t: 0 });
      } else if (op.type === 'rent') {
        f.floaters.push({ s: { x: 16, y: H - 20 }, text: `АРЕНДА ${op.cashDelta}`, color: '#d0453a', t: 0 });
      }
    }
    if (f.couriers.length > 6) f.couriers.splice(0, f.couriers.length - 6);
  }, [state, storeId]);

  // Цикл отрисовки
  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    let raf = 0;
    let last = 0;
    let frame = 0;

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - last < 33) return;
      last = now;
      frame++;
      const s = stateRef.current;
      const sid = storeRef.current;
      const store = s.stores.find((x) => x.id === sid) ?? s.stores[0];
      const L = makeLayout(s.stage);
      const f = fx.current;
      const queue = s.queue.filter((c) => c.storeId === store.id);
      const servedToday = s.ops.filter((o) => o.day === s.day && o.type === 'sale' && o.storeId === store.id).length;
      const progress = servedToday + queue.length > 0 ? servedToday / (servedToday + queue.length) : 1;
      const lit = Math.max(0, (progress - 0.55) / 0.45);

      // --- логика акторов ---
      const qIndex = new Map(queue.map((c, i) => [c.id, i]));
      const moveActor = (a: Actor) => {
        a.moving = false;
        if (a.delay > 0) {
          a.delay--;
          return;
        }
        const t = a.path[0];
        if (!t) return;
        const dx = t.x - a.pos.x;
        const dy = t.y - a.pos.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= SPEED) {
          a.pos = { ...t };
          a.path.shift();
        } else {
          a.pos = { x: a.pos.x + (dx / dist) * SPEED, y: a.pos.y + (dy / dist) * SPEED };
          a.moving = true;
          a.flip = dx - dy < 0;
        }
        a.t++;
      };

      for (const a of f.actors.values()) {
        const qi = qIndex.get(a.id) ?? 99;
        if (a.state === 'enter' && a.path.length === 0 && a.delay <= 0) {
          a.state = 'browse';
          a.wait = 30 + ((a.id * 17) % 40);
        }
        if (a.state === 'browse') {
          a.wait--;
          if (a.wait <= 0 && qi < 6) {
            a.state = 'toQueue';
            a.slotIndex = qi;
            a.path = routeToQueue(L, a.pos, slot(L, qi));
          }
        }
        if (a.state === 'toQueue' && a.path.length === 0) a.state = 'queue';
        if (a.state === 'queue') {
          if (a.slotIndex !== qi && qi < 99) {
            a.slotIndex = qi;
            a.path = [slot(L, Math.min(qi, 5))];
          }
        }
        moveActor(a);
      }
      for (const a of f.leaving) moveActor(a);
      f.leaving = f.leaving.filter((a) => a.path.length > 0);
      for (const a of f.couriers) {
        if (a.state === 'courierIn' && a.path.length === 0 && a.delay <= 0) {
          a.state = 'courierDrop';
          a.wait = 18;
          a.carry = false;
          const p = iso(L, a.pos.x, a.pos.y);
          f.floaters.push({
            s: { x: p.x - 14, y: p.y - 34 },
            text: `${a.auto ? 'АВТО ' : ''}+${a.qty}`,
            color: a.auto ? '#d8742a' : '#2f78b5',
            t: 0,
          });
        }
        if (a.state === 'courierDrop') {
          a.wait--;
          if (a.wait <= 0) {
            a.state = 'courierOut';
            a.path = routeOut(L, a.pos);
          }
        }
        moveActor(a);
      }
      f.couriers = f.couriers.filter((a) => a.state !== 'courierOut' || a.path.length > 0);

      // --- отрисовка ---
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      drawGround(ctx, L);
      const signText = s.stage === 'kiosk' ? 'ЛАРЁК' : s.stage === 'shop' ? 'МАГАЗИН' : `СЕТЬ №${store.id.slice(1)}`;
      drawRoom(ctx, L, signText, lit);

      const items: { depth: number; draw: () => void }[] = [];
      L.pids.forEach((pid, i) => {
        items.push({ depth: i + 0.5 + 0.4, draw: () => drawShelf(ctx, L, i, pid, store.inventory[pid] ?? 0) });
      });
      const extraX = L.pids.length;
      if (extraX < L.cols) {
        if (s.stage === 'kiosk') items.push({ depth: extraX + 0.9, draw: () => drawPlant(ctx, L, extraX + 0.3, 0.3) });
        else items.push({ depth: extraX + 0.9, draw: () => drawFridge(ctx, L, extraX) });
      }
      if (s.stage !== 'kiosk') {
        items.push({ depth: 0.2 + L.rows - 0.6, draw: () => drawPlant(ctx, L, 0.15, L.rows - 0.6) });
      }
      const c = L.counter;
      items.push({ depth: c.gx + c.w / 2 + c.gy + c.d / 2, draw: () => drawCounter(ctx, L) });
      items.push({ depth: L.cashier.x + L.cashier.y, draw: () => drawPerson(ctx, iso(L, L.cashier.x, L.cashier.y), 9001, 0, false, { apron: true }) });

      const all = [...f.actors.values(), ...f.leaving, ...f.couriers];
      for (const a of all) {
        if (a.delay > 0 && a.state === 'enter') continue;
        const screen = iso(L, a.pos.x, a.pos.y);
        const offscreen = screen.x > W + 12 || screen.y > H + 30;
        if (offscreen) continue;
        items.push({
          depth: a.pos.x + a.pos.y,
          draw: () =>
            drawPerson(ctx, screen, a.look, Math.floor(a.t / 5), a.moving, {
              bag: a.bag,
              carry: a.carry,
              flip: a.flip,
              cap: a.kind === 'courier' ? (a.auto ? '#e8862e' : '#3b78c2') : undefined,
            }),
        });
      }
      // деревья и фонарь снаружи
      items.push({ depth: -2 + L.rows + 0.5, draw: () => drawTree(ctx, L, -1.1, L.rows - 0.6, frame) });
      items.push({ depth: L.cols + 1.4 - 0.8, draw: () => drawTree(ctx, L, L.cols + 1.4, -0.8, frame) });
      items.push({ depth: L.cols + 1.3 + L.rows + 0.2, draw: () => drawLamp(ctx, L, L.cols + 1.3, L.rows + 0.2, lit) });

      items.sort((a, b) => a.depth - b.depth);
      for (const it of items) it.draw();

      // пузырь над первым в очереди
      const head = queue[0] ? f.actors.get(queue[0].id) : undefined;
      if (head && head.state === 'queue' && head.path.length === 0) {
        const p = productById(head.productId);
        const sp = iso(L, head.pos.x, head.pos.y);
        const bx = Math.round(sp.x) - 12;
        const by = Math.round(sp.y) - 46;
        ctx.fillStyle = 'rgba(52,32,20,0.75)';
        ctx.fillRect(bx - 1, by - 1, 26, 16);
        ctx.fillStyle = '#fffaf0';
        ctx.fillRect(bx, by, 24, 14);
        ctx.fillRect(bx + 10, by + 14, 4, 2);
        ctx.fillRect(bx + 11, by + 16, 2, 1);
        ctx.fillStyle = p.color === '#ffffff' ? '#c9d6e3' : p.color;
        ctx.fillRect(bx + 3, by + 3, 8, 8);
        ctx.fillStyle = 'rgba(52,32,20,0.6)';
        ctx.strokeRect(bx + 3.5, by + 3.5, 7, 7);
        ctx.fillStyle = '#3b2a20';
        ctx.font = '8px "Press Start 2P", monospace';
        ctx.textBaseline = 'top';
        ctx.fillText(`${head.qty}`, bx + 14, by + 4);
        if ((store.inventory[head.productId] ?? 0) < head.qty) {
          ctx.fillStyle = '#e0604f';
          ctx.fillRect(bx + 22, by - 5, 4, 9);
          ctx.fillRect(bx + 22, by + 6, 4, 3);
        }
      }

      // вечернее освещение
      if (progress > 0.5) {
        ctx.fillStyle = `rgba(255,140,60,${Math.min(0.16, (progress - 0.5) * 0.4)})`;
        ctx.fillRect(0, 0, W, H);
      }
      if (lit > 0.5) {
        ctx.fillStyle = `rgba(40,30,90,${(lit - 0.5) * 0.3})`;
        ctx.fillRect(0, 0, W, H);
      }

      // всплывающие надписи
      ctx.font = '8px "Press Start 2P", monospace';
      ctx.textBaseline = 'top';
      f.floaters = f.floaters.filter((fl) => fl.t < 55);
      for (const fl of f.floaters) {
        fl.t++;
        if (fl.t < 0) continue;
        const y = fl.s.y - fl.t * 0.45;
        ctx.globalAlpha = Math.max(0, 1 - fl.t / 55);
        ctx.fillStyle = '#fffaf0';
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) ctx.fillText(fl.text, Math.round(fl.s.x) + dx, Math.round(y) + dy);
        ctx.fillStyle = fl.color;
        ctx.fillText(fl.text, Math.round(fl.s.x), Math.round(y));
        ctx.globalAlpha = 1;
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      width={W}
      height={H}
      className="block h-auto w-full [image-rendering:pixelated]"
      aria-label="Изометрическая сцена магазина: стеллажи с остатками, очередь покупателей, поставки"
    />
  );
}

function newCustomer(L: Layout, c: Customer, delay: number): Actor {
  const target = spot(L, c.productId, c.id);
  return {
    id: c.id,
    kind: 'customer',
    look: c.look,
    pos: { ...L.entrance },
    path: routeToShelf(L, L.entrance, target),
    state: 'enter',
    wait: 0,
    delay,
    bag: null,
    carry: false,
    auto: false,
    productId: c.productId,
    qty: c.qty,
    slotIndex: -1,
    flip: false,
    moving: false,
    t: 0,
  };
}
