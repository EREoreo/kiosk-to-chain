/* Общие примитивы для изометрической пиксельной сцены. */

export type P = { x: number; y: number };

export interface IsoView {
  tw: number;
  th: number;
  ox: number;
  oy: number;
}

export function iso(v: IsoView, x: number, y: number, z = 0): P {
  return { x: v.ox + ((x - y) * v.tw) / 2, y: v.oy + ((x + y) * v.th) / 2 - z };
}

export function poly(ctx: CanvasRenderingContext2D, pts: P[], fill: string, stroke?: string) {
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

export function line(ctx: CanvasRenderingContext2D, a: P, b: P, color: string, w = 1) {
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.beginPath();
  ctx.moveTo(Math.round(a.x) + 0.5, Math.round(a.y) + 0.5);
  ctx.lineTo(Math.round(b.x) + 0.5, Math.round(b.y) + 0.5);
  ctx.stroke();
}

export interface BoxColors {
  top: string;
  left: string;
  right: string;
  outline?: string;
}

/** Параллелепипед: основание (gx,gy)-(gx+w,gy+d), высота h, приподнят на z. */
export function box(ctx: CanvasRenderingContext2D, v: IsoView, gx: number, gy: number, w: number, d: number, h: number, c: BoxColors, z = 0) {
  const A = iso(v, gx, gy, z);
  const B = iso(v, gx + w, gy, z);
  const C = iso(v, gx + w, gy + d, z);
  const D = iso(v, gx, gy + d, z);
  const up = (p: P) => ({ x: p.x, y: p.y - h });
  poly(ctx, [D, C, up(C), up(D)], c.left);
  poly(ctx, [B, C, up(C), up(B)], c.right);
  poly(ctx, [up(A), up(B), up(C), up(D)], c.top);
  ctx.beginPath();
  const pts = [up(A), up(B), B, C, D, up(D)];
  pts.forEach((p, i) => (i ? ctx.lineTo(Math.round(p.x) + 0.5, Math.round(p.y) + 0.5) : ctx.moveTo(Math.round(p.x) + 0.5, Math.round(p.y) + 0.5)));
  ctx.closePath();
  ctx.strokeStyle = c.outline ?? 'rgba(40,24,16,0.7)';
  ctx.lineWidth = 1;
  ctx.stroke();
  line(ctx, up(C), C, 'rgba(255,255,255,0.22)');
  line(ctx, up(D), up(C), 'rgba(255,255,255,0.18)');
  return { A, B, C, D, up };
}

/** Мягкая тень на полу под объектом. */
export function floorShadow(ctx: CanvasRenderingContext2D, v: IsoView, gx: number, gy: number, w: number, d: number, alpha = 0.18) {
  const s = 0.12;
  poly(
    ctx,
    [iso(v, gx, gy), iso(v, gx + w + s, gy), iso(v, gx + w + s, gy + d + s), iso(v, gx, gy + d + s)],
    `rgba(20,10,5,${alpha})`,
  );
}

export function ellipse(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(Math.round(x), Math.round(y), rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, alpha: number) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color.replace('ALPHA', String(alpha)));
  g.addColorStop(1, color.replace('ALPHA', '0'));
  const prev = ctx.globalCompositeOperation;
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.globalCompositeOperation = prev;
}

export function noise(i: number) {
  const s = Math.sin(i * 12.9898) * 43758.5453;
  return s - Math.floor(s);
}

/** Текст, наклонённый по стене: slope = +0.5 для стен вдоль оси x, −0.5 вдоль оси y. */
export function wallText(ctx: CanvasRenderingContext2D, text: string, center: P, slope: number, font: string, color: string, shadow = 'rgba(0,0,0,0.3)') {
  ctx.save();
  ctx.font = font;
  ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width;
  const sx = center.x - w / 2;
  const sy = center.y - (w / 2) * slope;
  ctx.setTransform(1, slope, 0, 1, Math.round(sx), Math.round(sy));
  if (shadow) {
    ctx.fillStyle = shadow;
    ctx.fillText(text, 1, 1);
  }
  ctx.fillStyle = color;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

/* ---------------- товары ---------------- */

const VARIANTS: Record<string, string[]> = {
  water: ['#7cc8f0', '#5fb4e6', '#9ad6f5'],
  chips: ['#f2c43d', '#e8a53a', '#f0d35a', '#e05a3a'],
  gum: ['#f07ab4', '#7fd1c2', '#c98af0'],
  bread: ['#d99a55', '#c4843f', '#e3ad6a'],
  milk: ['#f7f7f7', '#eef3fa'],
  coffee: ['#6b3f25', '#4f2c1a', '#80492a'],
  choco: ['#7a3b2a', '#5c2a1d', '#b23a3a'],
  juice: ['#f08a2e', '#f2c13d', '#8fc94f'],
};

export const ITEM_W: Record<string, number> = { water: 3, chips: 5, gum: 3, bread: 6, milk: 4, coffee: 4, choco: 6, juice: 4 };

/** Одна упаковка товара, стоящая на полке (низ в точке x,y). */
export function drawItem(ctx: CanvasRenderingContext2D, pid: string, x: number, y: number, k: number) {
  const vs = VARIANTS[pid] ?? ['#ccc'];
  const c = vs[k % vs.length];
  const r = (xx: number, yy: number, w: number, h: number, col: string) => {
    ctx.fillStyle = col;
    ctx.fillRect(Math.round(x) + xx, Math.round(y) + yy, w, h);
  };
  switch (pid) {
    case 'water':
      r(0, -8, 3, 8, c);
      r(1, -9, 1, 1, '#ffffff');
      r(0, -5, 3, 2, '#ffffff');
      r(0, -8, 1, 3, 'rgba(255,255,255,0.6)');
      break;
    case 'chips':
      r(0, -7, 5, 7, c);
      r(0, -7, 5, 1, '#fff2c4');
      r(1, -4, 3, 2, '#d23d2e');
      r(0, -6, 1, 5, 'rgba(255,255,255,0.35)');
      break;
    case 'gum':
      r(0, -4, 3, 4, c);
      r(0, -4, 3, 1, '#ffffff');
      break;
    case 'bread':
      r(0, -3, 6, 3, c);
      r(1, -4, 4, 1, c);
      r(1, -3, 1, 1, '#f3d3a0');
      r(3, -3, 1, 1, '#f3d3a0');
      break;
    case 'milk':
      r(0, -7, 4, 7, c);
      r(0, -8, 4, 1, '#3a7fd0');
      r(1, -9, 2, 1, '#3a7fd0');
      r(0, -4, 4, 2, '#3a7fd0');
      break;
    case 'coffee':
      r(0, -7, 4, 7, c);
      r(0, -7, 4, 1, '#d9a066');
      r(0, -4, 4, 2, '#f4ead5');
      break;
    case 'choco':
      r(0, -3, 6, 3, c);
      r(0, -3, 2, 3, '#f4ead5');
      break;
    case 'juice':
      r(0, -7, 4, 7, c);
      r(1, -8, 1, 1, '#ffffff');
      r(0, -5, 4, 2, '#fffaf0');
      r(1, -5, 2, 1, '#5aa83a');
      break;
    default:
      r(0, -5, 4, 5, c);
  }
}

/* ---------------- люди ---------------- */

const SKINS = ['#f6d1b0', '#e2a77a', '#b97a52', '#8a5536'];
const HAIRS = ['#2b1d16', '#6b3e26', '#d9a15b', '#e8d27a', '#8c8c8c', '#a33b2a', '#3b3f6b'];
const SHIRTS = ['#e0604f', '#4f86c6', '#6fb55a', '#e89a3c', '#9466b8', '#3fa391', '#d6577e', '#f2c94c', '#f4f0e6', '#2f4f7a'];
const PANTS = ['#3d4a73', '#4a3b33', '#5c5c66', '#2f5d50', '#7a6a55'];

export interface PersonOpts {
  bag?: string | null;
  carry?: boolean;
  apron?: string;
  cap?: string;
  flip?: boolean;
  alpha?: number;
  basket?: boolean;
}

export function drawPerson(ctx: CanvasRenderingContext2D, s: P, look: number, frame: number, moving: boolean, o: PersonOpts = {}) {
  ctx.globalAlpha = o.alpha ?? 1;
  ellipse(ctx, s.x, s.y, 6, 3, 'rgba(20,10,5,0.25)');
  const x = Math.round(s.x) - 5;
  const bob = moving ? frame % 2 : 0;
  const y = Math.round(s.y) - 25 - bob;
  const r = (xx: number, yy: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x + xx, y + yy, w, h);
  };
  const skin = SKINS[look % SKINS.length];
  const hair = HAIRS[(look >> 2) % HAIRS.length];
  const shirt = SHIRTS[(look >> 4) % SHIRTS.length];
  const pants = PANTS[(look >> 7) % PANTS.length];
  const longHair = (look >> 9) % 3 === 0;
  const step = moving ? frame % 2 : 0;
  // контур
  r(1, 9, 9, 10, 'rgba(30,18,12,0.55)');
  // ноги
  r(2, 18, 3, step ? 6 : 7, pants);
  r(6, 18, 3, step ? 7 : 6, pants);
  r(2, 24 - step, 3, 1, '#20140e');
  r(6, 24 - (step ? 0 : 1), 3, 1, '#20140e');
  // тело
  r(1, 10, 9, 9, shirt);
  r(1, 10, 9, 1, 'rgba(255,255,255,0.3)');
  r(1, 17, 9, 2, 'rgba(0,0,0,0.12)');
  r(0, 11, 1, 6, shirt);
  r(10, 11, 1, 6, shirt);
  r(0, 17, 1, 1, skin);
  r(10, 17, 1, 1, skin);
  if (o.apron) {
    r(3, 12, 5, 7, o.apron);
    r(5, 10, 1, 2, o.apron);
  }
  // голова
  r(2, 2, 7, 8, skin);
  r(2, 9, 7, 1, 'rgba(0,0,0,0.1)');
  r(2, 1, 7, 3, hair);
  r(o.flip ? 8 : 1, 2, 2, longHair ? 8 : 4, hair);
  if (longHair) r(o.flip ? 1 : 8, 2, 1, 6, hair);
  if (o.cap) {
    r(1, 0, 9, 3, o.cap);
    r(o.flip ? -2 : 8, 2, 4, 1, o.cap);
  }
  const ex = o.flip ? 3 : 4;
  r(ex, 5, 1, 2, '#20140e');
  r(ex + 3, 5, 1, 2, '#20140e');
  r(ex + 1, 8, 2, 1, 'rgba(160,70,60,0.55)');
  if (o.bag) {
    r(9, 13, 5, 6, '#e9c896');
    r(9, 13, 5, 1, '#c99c5e');
    r(10, 15, 3, 2, o.bag);
  }
  if (o.basket) {
    r(9, 15, 6, 4, '#d23d2e');
    r(10, 13, 4, 1, '#d23d2e');
    r(10, 16, 4, 1, '#f08a7e');
  }
  if (o.carry) {
    r(-1, 8, 13, 9, '#c28a52');
    r(-1, 8, 13, 1, '#e0b07a');
    r(4, 8, 3, 9, '#e8d6a8');
  }
  ctx.globalAlpha = 1;
}
