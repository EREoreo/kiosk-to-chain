'use client';

import { useEffect, useRef } from 'react';
import { productById } from '@/engine/data';
import type { Customer, GameState, StageId } from '@/engine/types';
import { drawPerson, glow, iso, type P } from './scene/draw';
import { makeLayout, type Layout } from './scene/layout';
import { drawBackdrop, drawCounter, drawCrates, drawFridge, drawGondola, drawLamps, drawPlant, drawRoomShell, drawVignette } from './scene/interior';
import {
  drawFreezer,
  drawGacha,
  drawKioskBuilding,
  drawKioskGround,
  drawKioskSky,
  drawPole,
  drawSign,
  drawStreetLamp,
  drawTreeBack,
  drawVending,
  kioskDepths,
  type Light,
} from './scene/kiosk';

/*
 * Пиксельная изометрическая сцена. Всё рисуется кодом, без внешних ассетов.
 * Ларёк — вечерняя улица; магазин и сеть — диорама торгового зала.
 */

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

interface Floater {
  s: P;
  text: string;
  color: string;
  t: number;
}

const SPEED = 0.05;
const QUEUE_VISIBLE = 7;

function routeToShelf(L: Layout, from: P, to: P): P[] {
  if (L.stage === 'kiosk') return [to];
  return [{ x: L.aisleX, y: from.y > L.rows - 1 ? L.rows - 0.45 : from.y }, { x: L.aisleX, y: L.corridorY }, { x: to.x, y: L.corridorY }, to];
}

function routeToQueue(L: Layout, from: P, to: P): P[] {
  if (L.stage === 'kiosk') return [to];
  return [{ x: from.x, y: L.corridorY }, { x: L.aisleX, y: L.corridorY }, { x: L.aisleX, y: to.y }, to];
}

function routeOut(L: Layout, from: P): P[] {
  if (L.stage === 'kiosk') return [{ x: from.x, y: 3.3 }, L.exit];
  return [{ x: from.x, y: L.rows - 0.45 }, { x: L.cols - 0.6, y: L.rows - 0.45 }, L.entrance, L.exit];
}

function newCustomer(L: Layout, c: Customer, delay: number): Actor {
  const target = L.spot(c.productId, c.id);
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
    flip: true,
    moving: false,
    t: 0,
  };
}

function edgeAlpha(L: Layout, p: P) {
  const out = Math.max(0, p.x - L.cols, p.y - L.rows);
  return Math.max(0, 1 - out * 1.6);
}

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

  // Синхронизация персонажей с очередью и новыми операциями
  useEffect(() => {
    const f = fx.current;
    const L = makeLayout(state.stage);
    const queue: Customer[] = state.queue.filter((c) => c.storeId === storeId);
    const fresh = state.ops.filter((o) => o.id > f.lastOp);
    f.lastOp = state.ops.length ? state.ops[state.ops.length - 1].id : 0;

    const rebuild = f.store !== storeId || f.stage !== state.stage || fresh.length > 40;
    if (rebuild) {
      if (fresh.length > 40 && f.store === storeId) {
        f.floaters.push({ s: { x: L.vw / 2 - 50, y: 30 }, text: `+${fresh.length} ОПЕРАЦИЙ`, color: '#ffd75e', t: 0 });
      }
      f.store = storeId;
      f.stage = state.stage;
      f.actors.clear();
      f.couriers = [];
      f.leaving = [];
      queue.forEach((c, i) => {
        const a = newCustomer(L, c, 0);
        if (i < QUEUE_VISIBLE) {
          a.state = 'queue';
          a.pos = L.slot(i);
          a.slotIndex = i;
        } else {
          a.state = 'browse';
          a.pos = L.spot(c.productId, c.id);
          a.wait = 1e9;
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
      if (removed.length > 14 && k >= 7) return;
      a.state = 'leave';
      a.path = routeOut(L, a.pos);
      a.delay = removed.length > 1 ? k * 6 : 0;
      a.bag = op && op.status === 'done' ? productById(op.lines[0].productId).color : null;
      f.leaving.push(a);
      const head = iso(L, a.pos.x, a.pos.y);
      if (op) {
        f.floaters.push(
          op.status === 'done'
            ? { s: { x: head.x - 10, y: head.y - 34 }, text: `+${op.cashDelta}`, color: '#7ee06a', t: -k * 6 }
            : { s: { x: head.x - 12, y: head.y - 34 }, text: 'НЕТ!', color: '#ff6a5a', t: -k * 6 },
        );
      }
    });

    let k = 0;
    for (const c of queue) {
      if (!f.actors.has(c.id)) {
        f.actors.set(c.id, newCustomer(L, c, k * 16));
        k++;
      }
    }
    f.queueIds = queue.map((c) => c.id);

    let ci = 0;
    for (const op of fresh) {
      if (op.storeId !== storeId) continue;
      if (op.type === 'supply') {
        if (op.status === 'done') {
          const pid = op.lines[0].productId;
          const target = L.dropPoint(pid);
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
            flip: true,
            moving: false,
            t: 0,
          });
          ci++;
        } else {
          const s = iso(L, L.entrance.x - 1.2, L.entrance.y - 0.4);
          f.floaters.push({ s: { x: s.x - 34, y: s.y - 34 }, text: 'НЕТ ДЕНЕГ', color: '#ff6a5a', t: 0 });
        }
      } else if (op.type === 'withdraw') {
        f.floaters.push({ s: { x: L.vw / 2 - 60, y: 30 }, text: `ВЛАДЕЛЕЦ +${op.ownerDelta}`, color: '#7cc8f0', t: 0 });
      } else if (op.type === 'rent') {
        f.floaters.push({ s: { x: 14, y: L.vh - 22 }, text: `АРЕНДА ${op.cashDelta}`, color: '#ff6a5a', t: 0 });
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
      const evening = Math.max(0, Math.min(1, (progress - 0.35) / 0.65));

      /* ---------- логика ---------- */
      const qIndex = new Map(queue.map((c, i) => [c.id, i]));
      const move = (a: Actor) => {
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
          if (a.wait <= 0 && qi < QUEUE_VISIBLE) {
            a.state = 'toQueue';
            a.slotIndex = qi;
            a.path = routeToQueue(L, a.pos, L.slot(qi));
          }
        }
        if (a.state === 'toQueue' && a.path.length === 0) a.state = 'queue';
        if (a.state === 'queue' && a.slotIndex !== qi && qi < 99) {
          a.slotIndex = qi;
          a.path = [L.slot(Math.min(qi, QUEUE_VISIBLE - 1))];
        }
        if (a.state === 'queue' && a.path.length === 0) a.flip = false;
        move(a);
      }
      for (const a of f.leaving) move(a);
      f.leaving = f.leaving.filter((a) => a.path.length > 0);
      for (const a of f.couriers) {
        if (a.state === 'courierIn' && a.path.length === 0 && a.delay <= 0) {
          a.state = 'courierDrop';
          a.wait = 18;
          a.carry = false;
          const p = iso(L, a.pos.x, a.pos.y);
          f.floaters.push({ s: { x: p.x - 16, y: p.y - 38 }, text: `${a.auto ? 'АВТО ' : ''}+${a.qty}`, color: a.auto ? '#ffb05a' : '#7cc8f0', t: 0 });
        }
        if (a.state === 'courierDrop' && --a.wait <= 0) {
          a.state = 'courierOut';
          a.path = routeOut(L, a.pos);
        }
        move(a);
      }
      f.couriers = f.couriers.filter((a) => a.state !== 'courierOut' || a.path.length > 0);

      /* ---------- отрисовка ---------- */
      if (canvas.width !== L.vw || canvas.height !== L.vh) {
        canvas.width = L.vw;
        canvas.height = L.vh;
      }
      const W = L.vw;
      const H = L.vh;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.imageSmoothingEnabled = false;
      const items: { depth: number; draw: () => void }[] = [];
      const lights: Light[] = [];
      const kiosk = s.stage === 'kiosk';

      if (kiosk) {
        drawKioskSky(ctx, L, evening);
        drawTreeBack(ctx, L, frame);
        drawKioskGround(ctx, L);
        const dp = kioskDepths();
        items.push({ depth: dp.building, draw: () => drawKioskBuilding(ctx, L, store.inventory, evening, lights) });
        items.push({ depth: dp.freezer, draw: () => drawFreezer(ctx, L) });
        items.push({ depth: dp.vending, draw: () => drawVending(ctx, L, lights, evening) });
        items.push({ depth: dp.gacha, draw: () => drawGacha(ctx, L) });
        items.push({ depth: dp.pole, draw: () => drawPole(ctx, L) });
        items.push({ depth: dp.lamp, draw: () => drawStreetLamp(ctx, L, lights, evening) });
        items.push({ depth: dp.sign, draw: () => drawSign(ctx, L) });
      } else {
        drawBackdrop(ctx, L);
        const signText = s.stage === 'shop' ? 'МАГАЗИН «У ДОМА»' : `«У ДОМА» №${store.id.slice(1)}`;
        drawRoomShell(ctx, L, signText);
        for (const fx2 of L.fixtures) {
          const qty = store.inventory[fx2.pid] ?? 0;
          items.push({
            depth: fx2.gx + fx2.w / 2 + fx2.gy + fx2.d / 2,
            draw: () => (fx2.kind === 'gondola' ? drawGondola(ctx, L, fx2, qty) : drawFridge(ctx, L, fx2, qty, evening)),
          });
        }
        const c = L.counter;
        items.push({ depth: c.gx + c.w / 2 + c.gy + c.d / 2, draw: () => drawCounter(ctx, L) });
        items.push({
          depth: L.cashier.x + L.cashier.y,
          draw: () => drawPerson(ctx, iso(L, L.cashier.x, L.cashier.y), 9001, 0, false, { apron: s.stage === 'chain' ? '#d8473b' : '#5f8f4e' }),
        });
        items.push({ depth: 0.4 + L.rows - 0.7, draw: () => drawPlant(ctx, L, 0.15, L.rows - 0.95) });
        const lastG = L.fixtures.filter((x) => x.kind === 'gondola').slice(-1)[0];
        const cratesX = lastG ? lastG.gx + 1.25 : L.cols - 1.5;
        if (cratesX + 0.9 < L.cols) items.push({ depth: cratesX + 0.45 + 0.45, draw: () => drawCrates(ctx, L, cratesX, 0.1) });
        items.push({ depth: L.cols - 0.3 + 0.4, draw: () => drawPlant(ctx, L, L.cols - 0.55, 0.15, false) });
      }

      const all = [...f.actors.values(), ...f.leaving, ...f.couriers];
      for (const a of all) {
        if (a.delay > 0 && (a.state === 'enter' || a.state === 'courierIn')) continue;
        const alpha = edgeAlpha(L, a.pos);
        if (alpha <= 0) continue;
        const screen = iso(L, a.pos.x, a.pos.y);
        const shopping = !kiosk && a.kind === 'customer' && (a.state === 'browse' || a.state === 'toQueue' || a.state === 'queue');
        items.push({
          depth: a.pos.x + a.pos.y,
          draw: () =>
            drawPerson(ctx, screen, a.look, Math.floor(a.t / 5), a.moving, {
              bag: a.bag,
              carry: a.carry,
              flip: a.flip,
              alpha,
              basket: shopping,
              cap: a.kind === 'courier' ? (a.auto ? '#e8862e' : '#3b78c2') : undefined,
            }),
        });
      }

      items.sort((a, b) => a.depth - b.depth);
      for (const it of items) it.draw();

      if (!kiosk) drawLamps(ctx, L, evening);

      // пузырь над первым в очереди
      const head = queue[0] ? f.actors.get(queue[0].id) : undefined;
      if (head && head.state === 'queue' && head.path.length === 0) {
        const p = productById(head.productId);
        const sp = iso(L, head.pos.x, head.pos.y);
        const bx = Math.round(sp.x) - 13;
        const by = Math.round(sp.y) - 48;
        ctx.fillStyle = 'rgba(40,24,16,0.85)';
        ctx.fillRect(bx - 1, by - 1, 28, 17);
        ctx.fillStyle = '#fffaf0';
        ctx.fillRect(bx, by, 26, 15);
        ctx.fillRect(bx + 10, by + 15, 5, 2);
        ctx.fillRect(bx + 11, by + 17, 3, 1);
        ctx.fillStyle = p.color === '#ffffff' ? '#c9d6e3' : p.color;
        ctx.fillRect(bx + 3, by + 3, 9, 9);
        ctx.strokeStyle = 'rgba(40,24,16,0.6)';
        ctx.strokeRect(bx + 3.5, by + 3.5, 8, 8);
        ctx.fillStyle = '#3b2a20';
        ctx.font = '8px "Press Start 2P", monospace';
        ctx.textBaseline = 'top';
        ctx.fillText(`${head.qty}`, bx + 15, by + 4);
        if ((store.inventory[head.productId] ?? 0) < head.qty) {
          ctx.fillStyle = '#e0473a';
          ctx.fillRect(bx + 24, by - 6, 4, 10);
          ctx.fillRect(bx + 24, by + 6, 4, 3);
        }
      }

      // сумерки и свет
      if (kiosk) {
        if (evening > 0.05) {
          ctx.fillStyle = `rgba(20,24,70,${evening * 0.38})`;
          ctx.fillRect(0, 0, W, H);
        }
        for (const l of lights) glow(ctx, l.x, l.y, l.r, l.color, l.a);
      } else {
        if (evening > 0.05) {
          ctx.fillStyle = `rgba(30,20,50,${evening * 0.18})`;
          ctx.fillRect(0, 0, W, H);
        }
        drawVignette(ctx, L, evening);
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
        ctx.fillStyle = '#20140e';
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1]]) ctx.fillText(fl.text, Math.round(fl.s.x) + dx, Math.round(y) + dy);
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
      width={496}
      height={279}
      className="block aspect-video h-auto w-full [image-rendering:pixelated]"
      aria-label="Пиксельная сцена: магазин, стеллажи с остатками, покупатели, поставки"
    />
  );
}
