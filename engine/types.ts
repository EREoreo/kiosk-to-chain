export type StageId = 'kiosk' | 'shop' | 'chain';

/** Типы операций. Каждая операция — одна запись в журнале. */
export type OpType =
  | 'start' // стартовый капитал
  | 'supply' // поставка (закупка) товара
  | 'sale' // продажа покупателю
  | 'rent' // аренда за день
  | 'withdraw' // владелец забрал деньги себе
  | 'upgrade' // переход на новый этап
  | 'open_store' // открытие нового магазина сети
  | 'price'; // изменение цены (денег не двигает, но видно в истории)

/** Кто инициировал операцию. */
export type OpSource = 'player' | 'auto' | 'generator' | 'system';

export interface Product {
  id: string;
  name: string;
  buyPrice: number; // цена закупки у поставщика, ₸ за штуку
  basePrice: number; // рекомендованная цена продажи
  baseDemand: number; // базовая привлекательность товара
  stage: StageId; // с какого этапа доступен
  color: string; // цвет в пиксельной сцене
}

export interface OpLine {
  productId: string;
  qty: number;
  unitPrice: number;
  amount: number;
}

export interface StockChange {
  productId: string;
  before: number;
  after: number;
}

export interface Operation {
  id: number;
  day: number;
  type: OpType;
  storeId: string;
  source: OpSource;
  status: 'done' | 'rejected';
  lines: OpLine[];
  /** Изменение денег бизнеса (касса). Для отклонённых всегда 0. */
  cashDelta: number;
  cashBefore: number;
  cashAfter: number;
  /** Изменение личного кошелька владельца. Не равно 0 только у withdraw. */
  ownerDelta: number;
  /** Как операция изменила остатки. */
  stock: StockChange[];
  ruleId?: string;
  reason?: string; // почему отклонена
  note?: string;
}

export interface Store {
  id: string;
  name: string;
  openedDay: number;
  inventory: Record<string, number>;
  prices: Record<string, number>;
}

export interface Rule {
  id: string;
  storeId: string; // '*' — во всех магазинах
  productId: string;
  threshold: number; // сработать, если остаток меньше порога
  orderQty: number; // сколько заказать
  enabled: boolean;
  fired: number; // сколько раз сработало
  blockedDay?: number; // день, когда заказ отклонили (не повторяем до завтра)
}

export interface AdaptationSnapshot {
  day: number;
  storeId: string;
  factors: Record<string, number>;
}

export interface Adaptation {
  enabled: boolean;
  alpha: number; // скорость обучения (вес нового дня в скользящем среднем)
  strength: number; // насколько сильно популярность влияет на спрос
  avgSold: Record<string, Record<string, number>>; // storeId -> productId -> среднее продаж в день
  factors: Record<string, Record<string, number>>; // storeId -> productId -> множитель спроса
  daysLearned: number;
  resetCount: number;
  history: AdaptationSnapshot[];
}

export interface Customer {
  id: number;
  storeId: string;
  productId: string;
  qty: number;
  look: number; // внешний вид в сцене
}

export interface DayStat {
  wanted: number;
  sold: number;
}

export interface Notice {
  text: string;
  kind: 'info' | 'error' | 'success';
  id: number;
}

export interface GameState {
  version: 1;
  seed: number;
  day: number;
  stage: StageId;
  cash: number; // деньги бизнеса
  ownerWallet: number; // деньги, которые владелец забрал себе
  stores: Store[];
  ops: Operation[];
  nextOpId: number;
  rules: Rule[];
  nextRuleId: number;
  adaptation: Adaptation;
  queue: Customer[];
  nextCustomerId: number;
  dayStats: Record<string, Record<string, DayStat>>;
  notice?: Notice;
  /** Прогресс обучения: id пройденных шагов. Нет поля — старое сохранение. */
  tutorial?: { done: string[]; skipped: boolean };
}
