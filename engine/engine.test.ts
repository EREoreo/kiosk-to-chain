import { describe, expect, it } from 'vitest';
import { START_CASH, STAGES } from './data';
import {
  addRule,
  createGame,
  demandFactor,
  endDay,
  reduce,
  resetAdaptation,
  sell,
  simulateDays,
  supply,
  upgrade,
  upgradeInfo,
  withdraw,
} from './engine';
import { periodReport, reconcile } from './reports';

const game = () => createGame(12345);

describe('поставка и продажа', () => {
  it('поставка увеличивает запас и уменьшает деньги', () => {
    const s = game();
    const op = supply(s, 's1', 'water', 10);
    expect(op.status).toBe('done');
    expect(s.stores[0].inventory.water).toBe(10);
    expect(s.cash).toBe(START_CASH - 10 * 100);
    expect(op.stock).toEqual([{ productId: 'water', before: 0, after: 10 }]);
    expect(op.cashBefore).toBe(START_CASH);
    expect(op.cashAfter).toBe(START_CASH - 1000);
  });

  it('продажа уменьшает запас и увеличивает деньги', () => {
    const s = game();
    supply(s, 's1', 'water', 5);
    const cash = s.cash;
    const op = sell(s, { id: 1, storeId: 's1', productId: 'water', qty: 2, look: 0 });
    expect(op.status).toBe('done');
    expect(s.stores[0].inventory.water).toBe(3);
    expect(s.cash).toBe(cash + 2 * 180);
  });

  it('нельзя продать товар, которого нет', () => {
    const s = game();
    const cash = s.cash;
    const op = sell(s, { id: 1, storeId: 's1', productId: 'chips', qty: 1, look: 0 });
    expect(op.status).toBe('rejected');
    expect(op.cashDelta).toBe(0);
    expect(s.cash).toBe(cash);
    expect(s.stores[0].inventory.chips ?? 0).toBe(0);
  });

  it('частичная продажа: продаём сколько есть', () => {
    const s = game();
    supply(s, 's1', 'gum', 1);
    const op = sell(s, { id: 1, storeId: 's1', productId: 'gum', qty: 3, look: 0 });
    expect(op.lines[0].qty).toBe(1);
    expect(s.stores[0].inventory.gum).toBe(0);
  });

  it('если не хватает денег — поставка отклоняется целиком', () => {
    const s = game();
    const op = supply(s, 's1', 'chips', 1000); // 250 000 ₸
    expect(op.status).toBe('rejected');
    expect(op.reason).toMatch(/Не хватает денег/);
    expect(s.cash).toBe(START_CASH);
    expect(s.stores[0].inventory.chips ?? 0).toBe(0);
  });

  it('товар следующего этапа заказать нельзя', () => {
    const s = game();
    expect(supply(s, 's1', 'coffee', 1).status).toBe('rejected');
  });
});

describe('деньги владельца', () => {
  it('изъятие уменьшает кассу и показывается отдельно, не как расход', () => {
    const s = game();
    expect(withdraw(s, 1000)).toBeNull();
    expect(s.cash).toBe(START_CASH - 1000);
    expect(s.ownerWallet).toBe(1000);
    const r = periodReport(s, 1, 1);
    expect(r.withdrawals).toBe(1000);
    expect(r.operatingResult).toBe(0);
  });
  it('нельзя забрать больше, чем в кассе', () => {
    const s = game();
    expect(withdraw(s, START_CASH + 1)).not.toBeNull();
    expect(s.ownerWallet).toBe(0);
  });
});

describe('автоматизация', () => {
  it('правило заказывает товар при низком остатке и помечает операцию', () => {
    const s = game();
    expect(addRule(s, { storeId: 's1', productId: 'water', threshold: 3, orderQty: 10 })).toBeNull();
    supply(s, 's1', 'water', 3);
    sell(s, { id: 1, storeId: 's1', productId: 'water', qty: 1, look: 0 });
    const auto = s.ops.filter((o) => o.source === 'auto');
    expect(auto).toHaveLength(1);
    expect(auto[0].ruleId).toBe('1');
    expect(auto[0].note).toMatch(/остаток 2 < 3/);
    expect(s.stores[0].inventory.water).toBe(12);
    expect(s.rules[0].fired).toBe(1);
  });
  it('при нехватке денег правило не спамит заказами весь день', () => {
    const s = game();
    addRule(s, { storeId: 's1', productId: 'chips', threshold: 5, orderQty: 1000 });
    endDay(s);
    const attempts = s.ops.filter((o) => o.source === 'auto' && o.day === 1);
    expect(attempts.length).toBeLessThanOrEqual(1);
  });
  it('лимит правил зависит от этапа', () => {
    const s = game();
    expect(addRule(s, { storeId: 's1', productId: 'water', threshold: 2, orderQty: 5 })).toBeNull();
    expect(addRule(s, { storeId: 's1', productId: 'gum', threshold: 2, orderQty: 5 })).toMatch(/не больше 1/);
  });
});

describe('сверка итогов', () => {
  it('после большого потока операций итоги сходятся с журналом', () => {
    const s = game();
    addRule(s, { storeId: 's1', productId: 'water', threshold: 5, orderQty: 15 });
    supply(s, 's1', 'chips', 10);
    supply(s, 's1', 'gum', 10);
    simulateDays(s, 30);
    withdraw(s, 500);
    expect(s.ops.length).toBeGreaterThan(200);
    const rec = reconcile(s);
    expect(rec.chainOk).toBe(true);
    expect(rec.checks.every((c) => c.ok)).toBe(true);

    const r = periodReport(s, 1, s.day);
    // касса на конец = старт + результат − вложения − изъятия
    expect(r.cashEnd).toBe(START_CASH + r.operatingResult - r.investments - r.withdrawals);
    expect(r.cashEnd).toBe(s.cash);
  });

  it('отчёт за период: начало + изменение = конец', () => {
    const s = game();
    addRule(s, { storeId: 's1', productId: 'water', threshold: 5, orderQty: 15 });
    simulateDays(s, 10);
    const r = periodReport(s, 4, 8);
    expect(r.cashStart + r.operatingResult - r.investments - r.withdrawals).toBe(r.cashEnd);
  });

  it('сохранение и загрузка не ломают состояние', () => {
    const s = game();
    simulateDays(s, 5);
    const restored = JSON.parse(JSON.stringify(s));
    expect(reconcile(restored).checks.every((c) => c.ok)).toBe(true);
    endDay(restored);
    expect(restored.day).toBe(s.day + 1);
  });
});

describe('развитие', () => {
  it('переход недоступен, пока условия не выполнены', () => {
    const s = game();
    expect(upgradeInfo(s).ready).toBe(false);
    expect(upgrade(s)).not.toBeNull();
    expect(s.stage).toBe('kiosk');
  });
  it('переход в магазин списывает стоимость и открывает новые товары', () => {
    const s = game();
    const req = STAGES.shop.require!;
    // подготовим состояние вручную через операции
    s.cash = req.cash + 1000;
    s.ops.push({ id: 999, day: 1, type: 'sale', storeId: 's1', source: 'system', status: 'done', lines: [], cashDelta: req.revenue, cashBefore: 0, cashAfter: 0, ownerDelta: 0, stock: [] });
    s.day = req.days + 1;
    expect(upgrade(s)).toBeNull();
    expect(s.stage).toBe('shop');
    expect(s.cash).toBe(req.cash + 1000 - STAGES.shop.upgradeCost!);
    expect(supply(s, 's1', 'coffee', 1).status).toBe('done');
  });
});

describe('адаптация спроса', () => {
  it('товар, который продаётся, становится популярнее; отсутствующий — теряет спрос', () => {
    const s = game();
    addRule(s, { storeId: 's1', productId: 'water', threshold: 30, orderQty: 30 });
    supply(s, 's1', 'water', 30);
    simulateDays(s, 10); // чипсов и жвачки нет в наличии
    expect(demandFactor(s, 's1', 'water')).toBeGreaterThan(1);
    expect(demandFactor(s, 's1', 'chips')).toBeLessThan(1);
  });
  it('адаптация не меняет проведённые операции, сброс возвращает 1', () => {
    const s = game();
    supply(s, 's1', 'water', 30);
    simulateDays(s, 5);
    const snapshot = JSON.stringify(s.ops);
    resetAdaptation(s);
    expect(JSON.stringify(s.ops)).toBe(snapshot);
    expect(demandFactor(s, 's1', 'water')).toBe(1);
  });
  it('редьюсер не мутирует исходное состояние', () => {
    const s = game();
    const copy = JSON.stringify(s);
    reduce(s, { type: 'supply', storeId: 's1', productId: 'water', qty: 5 });
    expect(JSON.stringify(s)).toBe(copy);
  });
});
