import {
  PRODUCTS,
  STAGES,
  STAGE_ORDER,
  START_CASH,
  STORE_NAMES,
  productById,
  productsForStage,
  stageIndex,
  fmtMoney,
} from './data';
import type {
  Customer,
  GameState,
  Operation,
  OpSource,
  Rule,
  StageId,
  Store,
} from './types';

/* ------------------------------------------------------------------ */
/* Детерминированный генератор случайных чисел (mulberry32).            */
/* Состояние хранится в GameState.seed — после перезапуска игра         */
/* продолжается с той же последовательностью.                            */
/* ------------------------------------------------------------------ */
export function rng(s: GameState): number {
  s.seed = (s.seed + 0x6d2b79f5) | 0;
  let t = s.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const ADAPT_MIN = 0.5;
export const ADAPT_MAX = 2;

/* ------------------------------------------------------------------ */
/* Создание игры                                                         */
/* ------------------------------------------------------------------ */
function makeStore(index: number, stage: StageId, day: number): Store {
  const prices: Record<string, number> = {};
  for (const p of PRODUCTS) prices[p.id] = p.basePrice;
  return {
    id: `s${index + 1}`,
    name: `${STAGES[stage].storeTitle} ${STORE_NAMES[index] ?? `№${index + 1}`}`,
    openedDay: day,
    inventory: {},
    prices,
  };
}

export function createGame(seed: number = Math.floor(Math.random() * 2 ** 31)): GameState {
  const s: GameState = {
    version: 1,
    seed,
    day: 1,
    stage: 'kiosk',
    cash: 0,
    ownerWallet: 0,
    stores: [makeStore(0, 'kiosk', 1)],
    ops: [],
    nextOpId: 1,
    rules: [],
    nextRuleId: 1,
    adaptation: {
      enabled: true,
      alpha: 0.3,
      strength: 0.6,
      avgSold: {},
      factors: {},
      daysLearned: 0,
      resetCount: 0,
      history: [],
    },
    queue: [],
    nextCustomerId: 1,
    dayStats: {},
    tutorial: { done: [], skipped: false },
  };
  pushOp(s, {
    type: 'start',
    storeId: 's1',
    source: 'system',
    status: 'done',
    cashDelta: START_CASH,
    note: 'Стартовый капитал',
  });
  generateQueue(s);
  return s;
}

/* ------------------------------------------------------------------ */
/* Журнал операций                                                       */
/* ------------------------------------------------------------------ */
type OpInput = Partial<Operation> & Pick<Operation, 'type' | 'storeId' | 'source' | 'status'>;

/**
 * Единственное место, где меняются деньги. Операция записывается
 * вместе с состоянием «до» и «после», поэтому итоги всегда можно сверить.
 */
function pushOp(s: GameState, input: OpInput): Operation {
  const cashDelta = input.status === 'done' ? input.cashDelta ?? 0 : 0;
  const ownerDelta = input.status === 'done' ? input.ownerDelta ?? 0 : 0;
  const op: Operation = {
    id: s.nextOpId++,
    day: s.day,
    lines: [],
    stock: [],
    ...input,
    cashDelta,
    ownerDelta,
    cashBefore: s.cash,
    cashAfter: s.cash + cashDelta,
  };
  s.cash += cashDelta;
  s.ownerWallet += ownerDelta;
  s.ops.push(op);
  return op;
}

export function getStore(s: GameState, storeId: string): Store {
  const st = s.stores.find((x) => x.id === storeId);
  if (!st) throw new Error(`Unknown store ${storeId}`);
  return st;
}

export function isProductAvailable(s: GameState, productId: string): boolean {
  return productsForStage(s.stage).some((p) => p.id === productId);
}

function notify(s: GameState, text: string, kind: 'info' | 'error' | 'success' = 'info') {
  s.notice = { text, kind, id: (s.notice?.id ?? 0) + 1 };
}

/* ------------------------------------------------------------------ */
/* Поставка                                                              */
/* ------------------------------------------------------------------ */
export function supply(
  s: GameState,
  storeId: string,
  productId: string,
  qty: number,
  source: OpSource = 'player',
  rule?: Rule,
): Operation {
  const store = getStore(s, storeId);
  const p = productById(productId);
  qty = Math.floor(qty);
  const cost = qty * p.buyPrice;
  const base = {
    type: 'supply' as const,
    storeId,
    source,
    ruleId: rule?.id,
    lines: [{ productId, qty, unitPrice: p.buyPrice, amount: cost }],
  };
  const ruleNote = rule
    ? `Правило #${rule.id}: остаток ${store.inventory[productId] ?? 0} < ${rule.threshold} → заказ ${rule.orderQty} шт.`
    : undefined;

  if (!isProductAvailable(s, productId)) {
    return pushOp(s, { ...base, status: 'rejected', reason: 'Товар ещё не доступен на этом этапе', note: ruleNote });
  }
  if (qty <= 0) {
    return pushOp(s, { ...base, status: 'rejected', reason: 'Количество должно быть больше нуля', note: ruleNote });
  }
  if (s.cash < cost) {
    // Нехватка денег: поставка не проводится целиком, ничего не меняется.
    return pushOp(s, {
      ...base,
      status: 'rejected',
      reason: `Не хватает денег: заказ стоит ${fmtMoney(cost)}, в кассе ${fmtMoney(s.cash)}. Поставщик не отгрузил товар, остатки и деньги не изменились.`,
      note: ruleNote,
    });
  }
  const before = store.inventory[productId] ?? 0;
  store.inventory[productId] = before + qty;
  return pushOp(s, {
    ...base,
    status: 'done',
    cashDelta: -cost,
    stock: [{ productId, before, after: before + qty }],
    note: ruleNote,
  });
}

/* ------------------------------------------------------------------ */
/* Продажа                                                               */
/* ------------------------------------------------------------------ */
function bumpStat(s: GameState, storeId: string, productId: string, wanted: number, sold: number) {
  const byStore = (s.dayStats[storeId] ??= {});
  const st = (byStore[productId] ??= { wanted: 0, sold: 0 });
  st.wanted += wanted;
  st.sold += sold;
}

export function sell(s: GameState, c: Customer, source: OpSource = 'player'): Operation {
  const store = getStore(s, c.storeId);
  const price = store.prices[c.productId];
  const stock = store.inventory[c.productId] ?? 0;
  const sold = Math.min(stock, c.qty);
  bumpStat(s, c.storeId, c.productId, c.qty, sold);

  let op: Operation;
  if (sold <= 0) {
    // Нельзя продать товар, которого нет: продажа отклоняется, покупатель уходит.
    op = pushOp(s, {
      type: 'sale',
      storeId: c.storeId,
      source,
      status: 'rejected',
      lines: [{ productId: c.productId, qty: c.qty, unitPrice: price, amount: c.qty * price }],
      reason: `Товара нет в наличии (хотели ${c.qty} шт.). Покупатель ушёл без покупки — упущенная выручка.`,
    });
  } else {
    store.inventory[c.productId] = stock - sold;
    op = pushOp(s, {
      type: 'sale',
      storeId: c.storeId,
      source,
      status: 'done',
      lines: [{ productId: c.productId, qty: sold, unitPrice: price, amount: sold * price }],
      cashDelta: sold * price,
      stock: [{ productId: c.productId, before: stock, after: stock - sold }],
      note: sold < c.qty ? `Хотели ${c.qty} шт., в наличии было только ${stock}` : undefined,
    });
  }
  runRules(s, c.storeId);
  return op;
}

/** Обслужить следующего покупателя в очереди выбранного магазина. */
export function serveNext(s: GameState, storeId: string, source: OpSource = 'player'): Operation | null {
  const idx = s.queue.findIndex((c) => c.storeId === storeId);
  if (idx < 0) return null;
  const [c] = s.queue.splice(idx, 1);
  return sell(s, c, source);
}

/* ------------------------------------------------------------------ */
/* Автоматизация                                                         */
/* ------------------------------------------------------------------ */
export function runRules(s: GameState, storeId: string): Operation[] {
  const result: Operation[] = [];
  const store = getStore(s, storeId);
  for (const rule of s.rules) {
    if (!rule.enabled) continue;
    if (rule.storeId !== '*' && rule.storeId !== storeId) continue;
    if (!isProductAvailable(s, rule.productId)) continue;
    if (rule.blockedDay === s.day) continue;
    const stock = store.inventory[rule.productId] ?? 0;
    if (stock >= rule.threshold) continue;
    const op = supply(s, storeId, rule.productId, rule.orderQty, 'auto', rule);
    rule.fired++;
    if (op.status === 'rejected') rule.blockedDay = s.day;
    result.push(op);
  }
  return result;
}

export function addRule(
  s: GameState,
  r: { storeId: string; productId: string; threshold: number; orderQty: number },
): string | null {
  const cfg = STAGES[s.stage];
  if (s.rules.length >= cfg.maxRules) return `На этапе «${cfg.title}» доступно не больше ${cfg.maxRules} правил.`;
  if (r.storeId === '*' && s.stage !== 'chain') return 'Правила для всех магазинов доступны только на этапе «Торговая сеть».';
  if (!isProductAvailable(s, r.productId)) return 'Этот товар ещё не доступен.';
  if (r.threshold < 1 || r.orderQty < 1) return 'Порог и количество должны быть не меньше 1.';
  s.rules.push({
    id: String(s.nextRuleId++),
    storeId: r.storeId,
    productId: r.productId,
    threshold: Math.floor(r.threshold),
    orderQty: Math.floor(r.orderQty),
    enabled: true,
    fired: 0,
  });
  return null;
}

/* ------------------------------------------------------------------ */
/* Адаптация спроса                                                      */
/* ------------------------------------------------------------------ */
export function demandFactor(s: GameState, storeId: string, productId: string): number {
  return s.adaptation.factors[storeId]?.[productId] ?? 1;
}

/**
 * Вес товара при выборе покупателем.
 * baseDemand × множитель адаптации × (рекомендованная цена / текущая цена)².
 */
export function productWeight(s: GameState, store: Store, productId: string): number {
  const p = productById(productId);
  const price = Math.max(1, store.prices[productId] ?? p.basePrice);
  const priceEffect = Math.min(4, Math.pow(p.basePrice / price, 2));
  return p.baseDemand * demandFactor(s, store.id, productId) * priceEffect;
}

/**
 * Обучение в конце дня: скользящее среднее продаж по каждому товару.
 * Хорошо продающийся товар становится популярнее (сарафанное радио),
 * товар, которого часто не было в наличии, теряет покупателей.
 * Влияет только на будущих покупателей, прошлые операции не трогает.
 */
export function learnDay(s: GameState) {
  const a = s.adaptation;
  if (!a.enabled) return;
  const products = productsForStage(s.stage);
  for (const store of s.stores) {
    const avg = (a.avgSold[store.id] ??= {});
    for (const p of products) {
      const sold = s.dayStats[store.id]?.[p.id]?.sold ?? 0;
      const prev = avg[p.id];
      avg[p.id] = prev === undefined ? sold : (1 - a.alpha) * prev + a.alpha * sold;
    }
    const values = products.map((p) => avg[p.id] ?? 0);
    const mean = values.reduce((x, y) => x + y, 0) / Math.max(1, values.length);
    const factors = (a.factors[store.id] ??= {});
    for (const p of products) {
      const rel = mean > 0 ? (avg[p.id] ?? 0) / mean : 1;
      const f = 1 + a.strength * (rel - 1);
      factors[p.id] = Math.round(Math.min(ADAPT_MAX, Math.max(ADAPT_MIN, f)) * 100) / 100;
    }
    a.history.push({ day: s.day, storeId: store.id, factors: { ...factors } });
  }
  if (a.history.length > 400) a.history.splice(0, a.history.length - 400);
  a.daysLearned++;
}

export function resetAdaptation(s: GameState) {
  s.adaptation.avgSold = {};
  s.adaptation.factors = {};
  s.adaptation.history = [];
  s.adaptation.daysLearned = 0;
  s.adaptation.resetCount++;
}

/* ------------------------------------------------------------------ */
/* Покупатели и смена дня                                               */
/* ------------------------------------------------------------------ */
export function generateQueue(s: GameState) {
  const cfg = STAGES[s.stage];
  const products = productsForStage(s.stage);
  for (const store of s.stores) {
    const n = Math.round(cfg.customersPerStore * (0.75 + rng(s) * 0.5));
    const weights = products.map((p) => productWeight(s, store, p.id));
    const total = weights.reduce((x, y) => x + y, 0);
    for (let i = 0; i < n; i++) {
      let r = rng(s) * total;
      let k = 0;
      while (k < weights.length - 1 && r >= weights[k]) {
        r -= weights[k];
        k++;
      }
      const q = rng(s);
      s.queue.push({
        id: s.nextCustomerId++,
        storeId: store.id,
        productId: products[k].id,
        qty: q < 0.6 ? 1 : q < 0.9 ? 2 : 3,
        look: Math.floor(rng(s) * 1000),
      });
    }
  }
}

/** Закрыть день: обслужить оставшуюся очередь, списать аренду, обучить спрос, начать новый день. */
export function endDay(s: GameState, source: OpSource = 'player') {
  while (s.queue.length) {
    const c = s.queue.shift()!;
    sell(s, c, source === 'player' ? 'player' : source);
  }
  const cfg = STAGES[s.stage];
  for (const store of s.stores) {
    pushOp(s, {
      type: 'rent',
      storeId: store.id,
      source: 'system',
      status: 'done',
      cashDelta: -cfg.rentPerStore,
      note: s.cash < cfg.rentPerStore ? 'Аренда списана в долг: касса ушла в минус' : undefined,
    });
  }
  learnDay(s);
  s.day++;
  s.dayStats = {};
  for (const store of s.stores) runRules(s, store.id); // утренняя проверка остатков
  generateQueue(s);
}

/** Генератор большого потока операций: прожить N дней без участия игрока. */
export function simulateDays(s: GameState, days: number) {
  const n = Math.max(1, Math.min(60, Math.floor(days)));
  for (let i = 0; i < n; i++) endDay(s, 'generator');
}

/* ------------------------------------------------------------------ */
/* Деньги владельца                                                       */
/* ------------------------------------------------------------------ */
export function withdraw(s: GameState, amount: number): string | null {
  amount = Math.floor(amount);
  if (!(amount > 0)) return 'Сумма должна быть больше нуля.';
  if (amount > s.cash) return `В кассе только ${fmtMoney(s.cash)} — больше забрать нельзя.`;
  pushOp(s, {
    type: 'withdraw',
    storeId: s.stores[0].id,
    source: 'player',
    status: 'done',
    cashDelta: -amount,
    ownerDelta: amount,
    note: 'Владелец забрал деньги себе. Это не расход бизнеса.',
  });
  return null;
}

/* ------------------------------------------------------------------ */
/* Цены                                                                  */
/* ------------------------------------------------------------------ */
export function setPrice(s: GameState, storeId: string, productId: string, price: number): string | null {
  const store = getStore(s, storeId);
  const p = productById(productId);
  price = Math.round(price);
  if (!(price >= 1)) return 'Цена должна быть положительной.';
  if (price < p.buyPrice) return `Цена ниже закупочной (${fmtMoney(p.buyPrice)}) — так магазин будет торговать в убыток.`;
  const old = store.prices[productId];
  if (old === price) return null;
  store.prices[productId] = price;
  pushOp(s, {
    type: 'price',
    storeId,
    source: 'player',
    status: 'done',
    lines: [{ productId, qty: 0, unitPrice: price, amount: 0 }],
    note: `Цена «${p.name}»: ${fmtMoney(old)} → ${fmtMoney(price)}`,
  });
  return null;
}

/* ------------------------------------------------------------------ */
/* Развитие                                                              */
/* ------------------------------------------------------------------ */
export function totalRevenue(s: GameState): number {
  let sum = 0;
  for (const op of s.ops) if (op.type === 'sale' && op.status === 'done') sum += op.cashDelta;
  return sum;
}

export interface UpgradeInfo {
  next: StageId | null;
  cost: number;
  conditions: { label: string; current: number; target: number; ok: boolean; money: boolean }[];
  ready: boolean;
}

export function upgradeInfo(s: GameState): UpgradeInfo {
  const idx = stageIndex(s.stage);
  const next = STAGE_ORDER[idx + 1] ?? null;
  if (!next) return { next: null, cost: 0, conditions: [], ready: false };
  const cfg = STAGES[next];
  const req = cfg.require!;
  const cost = cfg.upgradeCost ?? 0;
  const conditions = [
    { label: 'Деньги в кассе', current: s.cash, target: req.cash, ok: s.cash >= req.cash, money: true },
    { label: 'Выручка за всё время', current: totalRevenue(s), target: req.revenue, ok: totalRevenue(s) >= req.revenue, money: true },
    { label: 'Дней в бизнесе', current: s.day - 1, target: req.days, ok: s.day - 1 >= req.days, money: false },
  ];
  return { next, cost, conditions, ready: conditions.every((c) => c.ok) };
}

export function upgrade(s: GameState): string | null {
  const info = upgradeInfo(s);
  if (!info.next) return 'Вы уже на последнем этапе.';
  if (!info.ready) return 'Условия перехода ещё не выполнены.';
  const next = info.next;
  pushOp(s, {
    type: 'upgrade',
    storeId: s.stores[0].id,
    source: 'player',
    status: 'done',
    cashDelta: -info.cost,
    note: `Переход: ${STAGES[s.stage].title} → ${STAGES[next].title}. Вложение в развитие.`,
  });
  s.stage = next;
  for (const [i, st] of s.stores.entries()) st.name = `${STAGES[next].storeTitle} ${STORE_NAMES[i] ?? `№${i + 1}`}`;
  if (next === 'chain') {
    const store = makeStore(s.stores.length, next, s.day);
    s.stores.push(store);
    pushOp(s, {
      type: 'open_store',
      storeId: store.id,
      source: 'system',
      status: 'done',
      cashDelta: 0,
      note: `Открыт ${store.name} — входит в стоимость перехода в сеть`,
    });
  }
  return null;
}

export function openStore(s: GameState): string | null {
  const cfg = STAGES[s.stage];
  if (s.stage !== 'chain') return 'Новые магазины можно открывать только на этапе «Торговая сеть».';
  if (s.stores.length >= cfg.maxStores) return `В сети уже максимум магазинов (${cfg.maxStores}).`;
  if (s.cash < cfg.newStoreCost) return `Не хватает денег: открытие стоит ${fmtMoney(cfg.newStoreCost)}, в кассе ${fmtMoney(s.cash)}.`;
  const store = makeStore(s.stores.length, s.stage, s.day);
  s.stores.push(store);
  pushOp(s, {
    type: 'open_store',
    storeId: store.id,
    source: 'player',
    status: 'done',
    cashDelta: -cfg.newStoreCost,
    note: `Открыт ${store.name}`,
  });
  return null;
}

/* ------------------------------------------------------------------ */
/* Редьюсер для интерфейса                                              */
/* ------------------------------------------------------------------ */
export type Action =
  | { type: 'serve'; storeId: string }
  | { type: 'endDay' }
  | { type: 'simulate'; days: number }
  | { type: 'supply'; storeId: string; productId: string; qty: number }
  | { type: 'setPrice'; storeId: string; productId: string; price: number }
  | { type: 'withdraw'; amount: number }
  | { type: 'upgrade' }
  | { type: 'openStore' }
  | { type: 'addRule'; storeId: string; productId: string; threshold: number; orderQty: number }
  | { type: 'toggleRule'; id: string }
  | { type: 'deleteRule'; id: string }
  | { type: 'toggleAdaptation' }
  | { type: 'resetAdaptation' }
  | { type: 'setAdaptation'; alpha?: number; strength?: number }
  | { type: 'newGame' }
  | { type: 'tutorialDone'; id: string }
  | { type: 'tutorialSkip' }
  | { type: 'tutorialRestart' }
  | { type: 'load'; state: GameState };

export function reduce(state: GameState, action: Action): GameState {
  if (action.type === 'load') return action.state;
  if (action.type === 'newGame') return createGame();
  const s: GameState = structuredClone(state);
  const err = (m: string | null, ok?: string) => {
    if (m) notify(s, m, 'error');
    else if (ok) notify(s, ok, 'success');
  };
  switch (action.type) {
    case 'serve': {
      const op = serveNext(s, action.storeId);
      if (!op) notify(s, 'В очереди никого нет — закройте день.', 'info');
      else if (op.status === 'rejected') notify(s, op.reason!, 'error');
      break;
    }
    case 'endDay': {
      const d = s.day;
      endDay(s);
      notify(s, `День ${d} закрыт. Аренда списана, спрос пересчитан.`, 'info');
      break;
    }
    case 'simulate': {
      const before = s.ops.length;
      simulateDays(s, action.days);
      notify(s, `Сгенерировано ${action.days} дн. — ${s.ops.length - before} операций.`, 'success');
      break;
    }
    case 'supply': {
      const op = supply(s, action.storeId, action.productId, action.qty);
      if (op.status === 'rejected') notify(s, op.reason!, 'error');
      else notify(s, `Поставка принята: ${productById(action.productId).name} +${action.qty} шт., ${fmtMoney(op.cashDelta)}`, 'success');
      break;
    }
    case 'setPrice':
      err(setPrice(s, action.storeId, action.productId, action.price));
      break;
    case 'withdraw':
      err(withdraw(s, action.amount), `Вы забрали ${fmtMoney(action.amount)} себе.`);
      break;
    case 'upgrade':
      err(upgrade(s), `Новый этап: ${STAGES[s.stage].title}!`);
      break;
    case 'openStore':
      err(openStore(s), 'Новый магазин открыт!');
      break;
    case 'addRule':
      err(addRule(s, action), 'Правило добавлено.');
      break;
    case 'toggleRule': {
      const r = s.rules.find((x) => x.id === action.id);
      if (r) r.enabled = !r.enabled;
      break;
    }
    case 'deleteRule':
      s.rules = s.rules.filter((x) => x.id !== action.id);
      break;
    case 'toggleAdaptation':
      s.adaptation.enabled = !s.adaptation.enabled;
      break;
    case 'resetAdaptation':
      resetAdaptation(s);
      notify(s, 'Адаптация сброшена: спрос вернулся к базовому. Прошлые операции не изменились.', 'info');
      break;
    case 'tutorialDone': {
      const tut = (s.tutorial ??= { done: [], skipped: false });
      if (!tut.done.includes(action.id)) tut.done.push(action.id);
      break;
    }
    case 'tutorialSkip':
      s.tutorial = { done: s.tutorial?.done ?? [], skipped: true };
      break;
    case 'tutorialRestart':
      s.tutorial = { done: [], skipped: false };
      break;
    case 'setAdaptation':
      if (action.alpha !== undefined) s.adaptation.alpha = Math.min(1, Math.max(0.05, action.alpha));
      if (action.strength !== undefined) s.adaptation.strength = Math.min(1.5, Math.max(0, action.strength));
      break;
  }
  return s;
}
