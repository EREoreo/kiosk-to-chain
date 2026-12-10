import { productById } from './data';
import type { GameState, Operation } from './types';

export interface PeriodReport {
  fromDay: number;
  toDay: number;
  storeId: string; // 'all' или id магазина
  revenue: number; // выручка от продаж
  purchases: number; // закупки товара
  rent: number; // аренда
  operatingResult: number; // результат = выручка − закупки − аренда
  investments: number; // переход на этап, открытие магазинов
  withdrawals: number; // владелец забрал себе (не расход!)
  cogs: number; // себестоимость проданного (для справки)
  grossProfit: number; // валовая прибыль = выручка − себестоимость
  cashStart: number;
  cashEnd: number;
  cashChange: number;
  soldUnits: number;
  lostUnits: number;
  rejectedSupplies: number;
  autoOps: number;
  opsCount: number;
}

function inScope(op: Operation, from: number, to: number, storeId: string) {
  return op.day >= from && op.day <= to && (storeId === 'all' || op.storeId === storeId);
}

export function periodReport(s: GameState, fromDay: number, toDay: number, storeId = 'all'): PeriodReport {
  const r: PeriodReport = {
    fromDay,
    toDay,
    storeId,
    revenue: 0,
    purchases: 0,
    rent: 0,
    operatingResult: 0,
    investments: 0,
    withdrawals: 0,
    cogs: 0,
    grossProfit: 0,
    cashStart: 0,
    cashEnd: 0,
    cashChange: 0,
    soldUnits: 0,
    lostUnits: 0,
    rejectedSupplies: 0,
    autoOps: 0,
    opsCount: 0,
  };
  // Деньги бизнеса общие для всей сети, поэтому остаток кассы считаем по всем магазинам.
  for (const op of s.ops) {
    if (op.day < fromDay) r.cashStart += op.cashDelta;
    if (op.day <= toDay) r.cashEnd += op.cashDelta;
    if (!inScope(op, fromDay, toDay, storeId)) continue;
    r.opsCount++;
    if (op.source === 'auto') r.autoOps++;
    if (op.status === 'rejected') {
      if (op.type === 'sale') r.lostUnits += op.lines[0]?.qty ?? 0;
      if (op.type === 'supply') r.rejectedSupplies++;
      continue;
    }
    switch (op.type) {
      case 'sale':
        r.revenue += op.cashDelta;
        for (const l of op.lines) {
          r.soldUnits += l.qty;
          r.cogs += l.qty * productById(l.productId).buyPrice;
        }
        break;
      case 'supply':
        r.purchases += -op.cashDelta;
        break;
      case 'rent':
        r.rent += -op.cashDelta;
        break;
      case 'upgrade':
      case 'open_store':
        r.investments += -op.cashDelta;
        break;
      case 'withdraw':
        r.withdrawals += -op.cashDelta;
        break;
    }
  }
  r.operatingResult = r.revenue - r.purchases - r.rent;
  r.grossProfit = r.revenue - r.cogs;
  r.cashChange = r.cashEnd - r.cashStart;
  return r;
}

export interface ReconcileCheck {
  label: string;
  expected: number;
  actual: number;
  ok: boolean;
}

/**
 * Сверка: проигрываем весь журнал с нуля и сравниваем с текущим состоянием.
 * Если хоть одна операция «потерялась» или изменила что-то мимо журнала —
 * сверка покажет расхождение.
 */
export function reconcile(s: GameState): { checks: ReconcileCheck[]; chainOk: boolean; brokenOpId?: number } {
  let cash = 0;
  let owner = 0;
  const inv: Record<string, Record<string, number>> = {};
  let chainOk = true;
  let brokenOpId: number | undefined;
  for (const op of s.ops) {
    if (op.cashBefore !== cash || op.cashAfter !== cash + op.cashDelta) {
      if (chainOk) brokenOpId = op.id;
      chainOk = false;
    }
    cash += op.cashDelta;
    owner += op.ownerDelta;
    for (const ch of op.stock) {
      const byStore = (inv[op.storeId] ??= {});
      byStore[ch.productId] = (byStore[ch.productId] ?? 0) + (ch.after - ch.before);
    }
  }
  const checks: ReconcileCheck[] = [
    { label: 'Деньги бизнеса', expected: cash, actual: s.cash, ok: cash === s.cash },
    { label: 'Кошелёк владельца', expected: owner, actual: s.ownerWallet, ok: owner === s.ownerWallet },
  ];
  for (const store of s.stores) {
    const ids = new Set([...Object.keys(store.inventory), ...Object.keys(inv[store.id] ?? {})]);
    let exp = 0;
    let act = 0;
    let ok = true;
    for (const pid of ids) {
      const e = inv[store.id]?.[pid] ?? 0;
      const a = store.inventory[pid] ?? 0;
      exp += e;
      act += a;
      if (e !== a) ok = false;
    }
    checks.push({ label: `Остатки: ${store.name} (шт.)`, expected: exp, actual: act, ok });
  }
  return { checks, chainOk, brokenOpId };
}

/** Продажи по товару за последние N дней (для таблицы склада). */
export function soldLastDays(s: GameState, storeId: string, days: number): Record<string, number> {
  const from = s.day - days;
  const res: Record<string, number> = {};
  for (let i = s.ops.length - 1; i >= 0; i--) {
    const op = s.ops[i];
    if (op.day < from) break;
    if (op.type !== 'sale' || op.status !== 'done' || op.storeId !== storeId) continue;
    for (const l of op.lines) res[l.productId] = (res[l.productId] ?? 0) + l.qty;
  }
  return res;
}
