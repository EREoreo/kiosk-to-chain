import { productsForStage } from '@/engine/data';
import type { StageId } from '@/engine/types';
import type { IsoView, P } from './draw';

export const W = 640;
export const H = 360;

export const FRIDGE_PRODUCTS = ['water', 'milk', 'juice'];

export interface Fixture {
  pid: string;
  kind: 'gondola' | 'fridge';
  gx: number;
  gy: number;
  w: number;
  d: number;
  spot: P;
}

export interface Layout extends IsoView {
  stage: StageId;
  vw: number;
  vh: number;
  cols: number;
  rows: number;
  wall: number;
  pids: string[];
  fixtures: Fixture[];
  aisleX: number;
  corridorY: number;
  entrance: P;
  exit: P;
  counter: { gx: number; gy: number; w: number; d: number; h: number };
  cashier: P;
  slot: (i: number) => P;
  spot: (pid: string, id: number) => P;
  dropPoint: (pid: string) => P;
  lamps: P[];
}

function center(vw: number, vh: number, cols: number, rows: number, tw: number, th: number, top: number, bottom: number) {
  const ox = Math.round(vw / 2 + ((rows - cols) * tw) / 4);
  const total = top + ((cols + rows) * th) / 2 + bottom;
  const oy = Math.round((vh - total) / 2 + top);
  return { ox, oy };
}

export function makeLayout(stage: StageId): Layout {
  const pids = productsForStage(stage).map((p) => p.id);

  if (stage === 'kiosk') {
    const tw = 56;
    const th = 28;
    const cols = 7;
    const rows = 5;
    const vw = 528;
    const vh = 297;
    const { ox, oy } = center(vw, vh, cols, rows, tw, th, 112, 8);
    const slot = (i: number) => ({ x: 1.5 + i * 0.62, y: 2.85 });
    return {
      stage,
      vw,
      vh,
      tw,
      th,
      ox: ox - 6,
      oy,
      cols,
      rows,
      wall: 0,
      pids,
      fixtures: [],
      aisleX: 0,
      corridorY: 0,
      entrance: { x: cols + 0.5, y: 2.9 },
      exit: { x: cols + 1.4, y: 3.0 },
      counter: { gx: 0, gy: 0, w: 0, d: 0, h: 0 },
      cashier: { x: 2.3, y: 1.7 },
      slot,
      spot: (_pid, id) => ({ x: 5.4 + (id % 3) * 0.42, y: 3.05 + ((id * 7) % 3) * 0.28 }),
      dropPoint: () => ({ x: 4.0, y: 2.45 }),
      lamps: [],
    };
  }

  const tw = 48;
  const th = 24;
  const cols = stage === 'shop' ? 8 : 10;
  const rows = 7;
  const wall = 84;
  const vw = stage === 'shop' ? 528 : 592;
  const vh = Math.round((vw * 9) / 16);
  const { ox, oy } = center(vw, vh, cols, rows, tw, th, wall + 4, 12);
  const fridgeIds = pids.filter((p) => FRIDGE_PRODUCTS.includes(p));
  const gondolaIds = pids.filter((p) => !FRIDGE_PRODUCTS.includes(p));
  const fixtures: Fixture[] = [
    ...gondolaIds.map((pid, k) => {
      const gx = 0.95 + k * 1.12;
      return { pid, kind: 'gondola' as const, gx, gy: 0.08, w: 1.0, d: 0.72, spot: { x: gx + 0.5, y: 1.35 } };
    }),
    ...fridgeIds.map((pid, k) => {
      const gy = 1.0 + k * 1.08;
      return { pid, kind: 'fridge' as const, gx: 0.06, gy, w: 0.72, d: 1.0, spot: { x: 1.35, y: gy + 0.5 } };
    }),
  ];
  const counter = { gx: cols - 4.3, gy: rows - 3.0, w: 2.3, d: 0.8, h: 22 };
  const lamps = stage === 'shop' ? [{ x: 2.5, y: 2.4 }, { x: 5.2, y: 2.4 }, { x: 3.0, y: 5.2 }] : [{ x: 2.4, y: 2.4 }, { x: 5.2, y: 2.4 }, { x: 8.0, y: 2.4 }, { x: 3.0, y: 5.2 }, { x: 7.6, y: 5.4 }];
  return {
    stage,
    vw,
    vh,
    tw,
    th,
    ox,
    oy,
    cols,
    rows,
    wall,
    pids,
    fixtures,
    aisleX: cols - 0.9,
    corridorY: 1.45,
    entrance: { x: cols - 0.6, y: rows + 0.45 },
    exit: { x: cols + 0.4, y: rows + 1.3 },
    counter,
    cashier: { x: counter.gx + 1.6, y: counter.gy - 0.45 },
    slot: (i: number) => ({ x: counter.gx + 1.25 - i * 0.62, y: rows - 1.55 }),
    spot: (pid: string, id: number) => {
      const f = fixtures.find((x) => x.pid === pid);
      const j = ((id * 37) % 7) / 7 - 0.5;
      if (!f) return { x: cols - 1.5, y: 2.5 };
      return f.kind === 'gondola' ? { x: f.spot.x + j * 0.35, y: f.spot.y + Math.abs(j) * 0.25 } : { x: f.spot.x + Math.abs(j) * 0.3, y: f.spot.y + j * 0.4 };
    },
    dropPoint: (pid: string) => {
      const f = fixtures.find((x) => x.pid === pid);
      return f ? { ...f.spot } : { x: cols - 1.5, y: 2 };
    },
    lamps,
  };
}
