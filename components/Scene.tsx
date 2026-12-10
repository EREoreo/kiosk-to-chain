'use client';

import { useEffect, useRef } from 'react';
import { productById, productsForStage } from '@/engine/data';
import type { GameState } from '@/engine/types';

const W = 240;
const H = 135;
const GROUND = 108; // линия тротуара (ноги персонажей)

const SKINS = ['#f3c7a0', '#d9a066', '#8f563b'];
const HAIRS = ['#222034', '#663931', '#d9a066', '#fbf236', '#8a8a8a'];
const SHIRTS = ['#d95763', '#5b6ee1', '#6abe30', '#df7126', '#76428a', '#37946e', '#ac3232'];
const PANTS = ['#3f3f74', '#45283c', '#595652'];

interface Walker { x: number; look: number; bag: string | null; t: number }
interface Floater { x: number; y: number; text: string; color: string; t: number }
interface Truck { x: number; auto: boolean; wait: number }

function mix(a: string, b: string, k: number) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const c = pa.map((v, i) => Math.round(v + (pb[i] - v) * k));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

function drawPerson(ctx: CanvasRenderingContext2D, x: number, y: number, look: number, frame: number, bag: string | null) {
  const r = (xx: number, yy: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(Math.round(x + xx), Math.round(y + yy), w, h);
  };
  const skin = SKINS[look % SKINS.length];
  const hair = HAIRS[(look >> 2) % HAIRS.length];
  const shirt = SHIRTS[(look >> 4) % SHIRTS.length];
  const pants = PANTS[(look >> 6) % PANTS.length];
  const step = frame % 2;
  r(1, -4, 2, step ? 3 : 4, pants);
  r(4, -4, 2, step ? 4 : 3, pants);
  r(0, -9, 7, 5, shirt);
  r(1, -13, 5, 4, skin);
  r(1, -14, 5, 2, hair);
  r(2, -11, 1, 1, '#222034');
  r(4, -11, 1, 1, '#222034');
  if (bag) {
    r(6, -8, 4, 5, '#eec39a');
    r(7, -7, 2, 2, bag);
  }
}

function drawTruck(ctx: CanvasRenderingContext2D, x: number, auto: boolean) {
  const y = 116;
  ctx.fillStyle = auto ? '#df7126' : '#5b6ee1';
  ctx.fillRect(x, y, 22, 11);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x + 2, y + 2, 18, 2);
  ctx.fillStyle = '#ac3232';
  ctx.fillRect(x + 22, y + 3, 8, 8);
  ctx.fillStyle = '#cbdbfc';
  ctx.fillRect(x + 25, y + 4, 4, 3);
  ctx.fillStyle = '#222034';
  ctx.fillRect(x + 3, y + 10, 5, 4);
  ctx.fillRect(x + 22, y + 10, 5, 4);
}

export function Scene({ state, storeId }: { state: GameState; storeId: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef(state);
  const storeRef = useRef(storeId);
  stateRef.current = state;
  storeRef.current = storeId;
  const fx = useRef({
    walkers: [] as Walker[],
    floaters: [] as Floater[],
    trucks: [] as Truck[],
    lastSeen: state.ops.length ? state.ops[state.ops.length - 1].id : 0,
    lastStore: storeId,
  });

  // Новые операции → анимации
  useEffect(() => {
    const f = fx.current;
    if (f.lastStore !== storeId) {
      f.lastStore = storeId;
      f.walkers = [];
      f.trucks = [];
      f.floaters = [];
    }
    const fresh = state.ops.filter((o) => o.id > f.lastSeen);
    if (!fresh.length) return;
    f.lastSeen = fresh[fresh.length - 1].id;
    if (fresh.length > 15) {
      f.floaters.push({ x: 120, y: 30, text: `+${fresh.length} ОПЕРАЦИЙ`, color: '#fbf236', t: 0 });
      return;
    }
    const bx = state.stage === 'kiosk' ? 94 : 114;
    for (const op of fresh) {
      if (op.storeId !== storeId) continue;
      if (op.type === 'sale') {
        const color = productById(op.lines[0].productId).color;
        f.walkers.push({ x: bx + 6, look: (op.id * 37) % 1000, bag: op.status === 'done' ? color : null, t: 0 });
        f.floaters.push(
          op.status === 'done'
            ? { x: bx + 4, y: 78, text: `+${op.cashDelta}`, color: '#99e550', t: 0 }
            : { x: bx - 6, y: 78, text: 'НЕТ!', color: '#d95763', t: 0 },
        );
      } else if (op.type === 'supply') {
        if (op.status === 'done') {
          f.trucks.push({ x: -34, auto: op.source === 'auto', wait: 40 });
          f.floaters.push({ x: 20, y: 96, text: `${op.source === 'auto' ? 'АВТО ' : ''}-${-op.cashDelta}`, color: op.source === 'auto' ? '#df7126' : '#d95763', t: 0 });
        } else {
          f.floaters.push({ x: 20, y: 96, text: 'НЕТ ДЕНЕГ', color: '#d95763', t: 0 });
        }
      } else if (op.type === 'withdraw') {
        f.floaters.push({ x: 60, y: 40, text: `ВЛАДЕЛЕЦ +${op.ownerDelta}`, color: '#fbf236', t: 0 });
      } else if (op.type === 'upgrade' || op.type === 'open_store') {
        f.floaters.push({ x: 50, y: 30, text: 'РАЗВИТИЕ!', color: '#fbf236', t: 0 });
      }
    }
  }, [state, storeId]);

  // Цикл отрисовки
  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    let frame = 0;
    let raf = 0;
    let last = 0;

    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      if (now - last < 33) return;
      last = now;
      frame++;
      const s = stateRef.current;
      const sid = storeRef.current;
      const store = s.stores.find((x) => x.id === sid) ?? s.stores[0];
      const f = fx.current;
      const queue = s.queue.filter((c) => c.storeId === store.id);
      const servedToday = s.ops.filter((o) => o.day === s.day && o.type === 'sale' && o.storeId === store.id).length;
      const progress = servedToday + queue.length > 0 ? servedToday / (servedToday + queue.length) : 1;

      // Небо: утро → вечер по мере того, как проходит очередь
      const sky = progress < 0.6 ? mix('#8fd3ff', '#cbdbfc', progress / 0.6) : mix('#cbdbfc', '#df7126', (progress - 0.6) / 0.4);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);
      // Солнце
      const sunX = 20 + progress * 200;
      const sunY = 30 - Math.sin(progress * Math.PI) * 20;
      ctx.fillStyle = '#fbf236';
      ctx.fillRect(sunX - 4, sunY - 6, 8, 12);
      ctx.fillRect(sunX - 6, sunY - 4, 12, 8);
      // Облака
      ctx.fillStyle = '#ffffff';
      const cx = ((frame * 0.2) % (W + 60)) - 40;
      ctx.fillRect(cx, 18, 24, 5);
      ctx.fillRect(cx + 5, 14, 12, 4);
      ctx.fillRect(((cx + 130) % (W + 60)) - 20, 26, 18, 4);

      // Город на заднем плане; на этапе сети подсвечены другие наши магазины
      const sky2 = ['#7b8db5', '#6d7fa8', '#8597bf', '#73839f', '#6a7a9e'];
      const towers = [[132, 50, 22], [156, 36, 18], [176, 58, 26], [204, 44, 20], [226, 62, 14]];
      towers.forEach(([x, y, w], i) => {
        ctx.fillStyle = sky2[i];
        ctx.fillRect(x, y, w, GROUND - y);
        ctx.fillStyle = progress > 0.75 ? '#fbf236' : '#9badb7';
        for (let wy = y + 4; wy < GROUND - 6; wy += 7) for (let wx = x + 3; wx < x + w - 3; wx += 5) ctx.fillRect(wx, wy, 2, 3);
        if (s.stage === 'chain' && i < s.stores.length - 1) {
          ctx.fillStyle = '#d95763';
          ctx.fillRect(x + 2, y - 5, w - 4, 4);
        }
      });

      // Тротуар и дорога
      ctx.fillStyle = '#9badb7';
      ctx.fillRect(0, GROUND - 2, W, 8);
      ctx.fillStyle = '#595652';
      ctx.fillRect(0, GROUND + 6, W, H - GROUND - 6);
      ctx.fillStyle = '#fbf236';
      for (let x = (-(frame * 0.5) % 16) + 0; x < W; x += 16) ctx.fillRect(Math.round(x), 124, 8, 1);

      // Здание
      const kiosk = s.stage === 'kiosk';
      const bx = kiosk ? 30 : 14;
      const bw = kiosk ? 64 : 100;
      const by = kiosk ? 58 : 38;
      ctx.fillStyle = kiosk ? '#37946e' : '#8f563b';
      ctx.fillRect(bx, by, bw, GROUND - 2 - by);
      if (!kiosk) {
        ctx.fillStyle = '#663931';
        for (let yy = by + 3; yy < GROUND - 2; yy += 4) for (let xx = bx + ((yy / 4) % 2 ? 0 : 4); xx < bx + bw; xx += 8) ctx.fillRect(xx, yy, 6, 1);
      }
      // Навес в полоску
      for (let i = 0; i < bw + 6; i += 6) {
        ctx.fillStyle = (i / 6) % 2 ? '#ffffff' : '#d95763';
        ctx.fillRect(bx - 3 + i, by - 6, 6, 7);
      }
      // Вывеска
      ctx.fillStyle = '#222034';
      ctx.fillRect(bx + 4, by - 16, bw - 8, 10);
      ctx.fillStyle = '#fbf236';
      ctx.font = '8px "Press Start 2P", monospace';
      ctx.textBaseline = 'top';
      const sign = s.stage === 'kiosk' ? 'ЛАРЁК' : s.stage === 'shop' ? 'МАГАЗИН' : `СЕТЬ #${store.id.slice(1)}`;
      ctx.fillText(sign, bx + bw / 2 - sign.length * 4, by - 15);

      // Витрина с полками: видно реальные остатки
      const wx = bx + 6;
      const wy = by + 6;
      const ww = kiosk ? bw - 12 : 62;
      const wh = kiosk ? 30 : 52;
      ctx.fillStyle = '#cbdbfc';
      ctx.fillRect(wx, wy, ww, wh);
      const products = productsForStage(s.stage);
      const rowH = Math.floor((wh - 2) / products.length);
      products.forEach((p, i) => {
        const qty = store.inventory[p.id] ?? 0;
        const y = wy + 1 + i * rowH;
        ctx.fillStyle = '#847e87';
        ctx.fillRect(wx + 1, y + rowH - 1, ww - 2, 1);
        const n = Math.min(Math.floor((ww - 4) / 4), qty);
        ctx.fillStyle = p.color;
        for (let k = 0; k < n; k++) ctx.fillRect(wx + 2 + k * 4, y + rowH - 4, 3, 3);
        if (qty === 0) {
          ctx.fillStyle = '#d95763';
          ctx.fillRect(wx + 2, y + rowH - 3, 3, 1);
        }
      });
      // Прилавок
      ctx.fillStyle = '#663931';
      ctx.fillRect(wx - 2, wy + wh, ww + 4, 4);
      if (!kiosk) {
        // Дверь
        ctx.fillStyle = '#45283c';
        ctx.fillRect(bx + 74, by + 28, 18, GROUND - 2 - by - 28);
        ctx.fillStyle = '#fbf236';
        ctx.fillRect(bx + 88, by + 46, 2, 2);
      }
      // Продавец за прилавком
      drawPerson(ctx, wx + ww - 14, wy + wh, 4242, 0, null);

      // Грузовики поставщика
      const stopX = bx + 10;
      f.trucks = f.trucks.filter((t) => t.x < W + 40);
      f.trucks.forEach((t, i) => {
        if (t.x < stopX - i * 34) t.x += 3;
        else if (t.wait > 0) t.wait--;
        else t.x += 3;
        drawTruck(ctx, Math.round(t.x), t.auto);
      });

      // Очередь покупателей
      const qx = bx + bw + 4;
      const visible = queue.slice(0, 8);
      visible.forEach((c, i) => {
        drawPerson(ctx, qx + i * 11, GROUND, c.look, i === 0 ? 0 : Math.floor(frame / 12 + i) % 2 ? 0 : 0, null);
      });
      if (queue.length > 8) {
        ctx.fillStyle = '#222034';
        ctx.font = '8px "Press Start 2P", monospace';
        ctx.fillText(`+${queue.length - 8}`, qx + 8 * 11, GROUND - 12);
      }
      // Пузырь с желанием первого покупателя
      if (visible[0]) {
        const c = visible[0];
        const p = productById(c.productId);
        const x = qx - 2;
        const y = GROUND - 30;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x, y, 22, 12);
        ctx.fillRect(x + 4, y + 12, 3, 2);
        ctx.fillStyle = p.color === '#ffffff' ? '#cbdbfc' : p.color;
        ctx.fillRect(x + 2, y + 2, 8, 8);
        ctx.fillStyle = '#222034';
        ctx.font = '8px "Press Start 2P", monospace';
        ctx.fillText(`${c.qty}`, x + 12, y + 2);
        const stock = store.inventory[c.productId] ?? 0;
        if (stock < c.qty) {
          ctx.fillStyle = '#d95763';
          ctx.fillRect(x + 20, y - 2, 3, 7);
          ctx.fillRect(x + 20, y + 7, 3, 2);
        }
      }

      // Уходящие покупатели
      f.walkers = f.walkers.filter((w) => w.x < W + 10);
      f.walkers.forEach((w) => {
        w.x += 1.2;
        w.t++;
        drawPerson(ctx, w.x, GROUND + 4, w.look, Math.floor(w.t / 5), w.bag);
      });

      // Всплывающие числа
      f.floaters = f.floaters.filter((fl) => fl.t < 50);
      ctx.font = '8px "Press Start 2P", monospace';
      f.floaters.forEach((fl) => {
        fl.t++;
        ctx.globalAlpha = Math.max(0, 1 - fl.t / 50);
        ctx.fillStyle = '#222034';
        ctx.fillText(fl.text, fl.x + 1, fl.y - fl.t * 0.4 + 1);
        ctx.fillStyle = fl.color;
        ctx.fillText(fl.text, fl.x, fl.y - fl.t * 0.4);
        ctx.globalAlpha = 1;
      });
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      width={W}
      height={H}
      className="block w-full [image-rendering:pixelated] bg-[#8fd3ff]"
      aria-label="Пиксельная сцена магазина: очередь покупателей, витрина с остатками, поставки"
    />
  );
}
