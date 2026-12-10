import type { Product, StageId } from './types';

export const CURRENCY = '₸';
export const START_CASH = 5000;

export const PRODUCTS: Product[] = [
  { id: 'water', name: 'Вода 0.5л', buyPrice: 100, basePrice: 180, baseDemand: 3, stage: 'kiosk', color: '#5fcde4' },
  { id: 'chips', name: 'Чипсы', buyPrice: 250, basePrice: 400, baseDemand: 2, stage: 'kiosk', color: '#fbf236' },
  { id: 'gum', name: 'Жвачка', buyPrice: 60, basePrice: 120, baseDemand: 2, stage: 'kiosk', color: '#d77bba' },
  { id: 'bread', name: 'Хлеб', buyPrice: 120, basePrice: 200, baseDemand: 3, stage: 'shop', color: '#d9a066' },
  { id: 'milk', name: 'Молоко', buyPrice: 300, basePrice: 450, baseDemand: 2.5, stage: 'shop', color: '#ffffff' },
  { id: 'coffee', name: 'Кофе', buyPrice: 900, basePrice: 1400, baseDemand: 1, stage: 'shop', color: '#8f563b' },
  { id: 'choco', name: 'Шоколад', buyPrice: 350, basePrice: 550, baseDemand: 1.5, stage: 'chain', color: '#663931' },
  { id: 'juice', name: 'Сок', buyPrice: 400, basePrice: 650, baseDemand: 1.5, stage: 'chain', color: '#df7126' },
];

export interface StageConfig {
  id: StageId;
  title: string;
  storeTitle: string;
  rentPerStore: number; // аренда за день за каждую точку
  customersPerStore: number; // среднее число покупателей в день на точку
  maxRules: number;
  maxStores: number;
  newStoreCost: number;
  /** Условия перехода НА этот этап (для kiosk не используются). */
  require?: { cash: number; revenue: number; days: number };
  upgradeCost?: number;
  unlocks: string[];
}

export const STAGES: Record<StageId, StageConfig> = {
  kiosk: {
    id: 'kiosk',
    title: 'Ларёк',
    storeTitle: 'Ларёк',
    rentPerStore: 500,
    customersPerStore: 8,
    maxRules: 1,
    maxStores: 1,
    newStoreCost: 0,
    unlocks: ['3 товара: вода, чипсы, жвачка', '1 правило автозаказа', '~8 покупателей в день'],
  },
  shop: {
    id: 'shop',
    title: 'Магазин',
    storeTitle: 'Магазин',
    rentPerStore: 1000,
    customersPerStore: 18,
    maxRules: 6,
    maxStores: 1,
    newStoreCost: 0,
    require: { cash: 12000, revenue: 35000, days: 7 },
    upgradeCost: 10000,
    unlocks: ['+3 товара: хлеб, молоко, кофе', 'до 6 правил автозаказа', '~18 покупателей в день', 'аренда 1 000 ₸/день'],
  },
  chain: {
    id: 'chain',
    title: 'Торговая сеть',
    storeTitle: 'Магазин',
    rentPerStore: 1000,
    customersPerStore: 16,
    maxRules: 30,
    maxStores: 4,
    newStoreCost: 20000,
    require: { cash: 40000, revenue: 150000, days: 20 },
    upgradeCost: 25000,
    unlocks: ['второй магазин сразу', 'до 4 магазинов (20 000 ₸ за точку)', '+2 товара: шоколад, сок', 'правила «для всех магазинов», до 30 правил'],
  },
};

export const STAGE_ORDER: StageId[] = ['kiosk', 'shop', 'chain'];

export const STORE_NAMES = ['«У дома»', '«Центральный»', '«На набережной»', '«Ульбинский»'];

export function productById(id: string): Product {
  const p = PRODUCTS.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown product ${id}`);
  return p;
}

export function stageIndex(stage: StageId): number {
  return STAGE_ORDER.indexOf(stage);
}

export function productsForStage(stage: StageId): Product[] {
  const idx = stageIndex(stage);
  return PRODUCTS.filter((p) => stageIndex(p.stage) <= idx);
}

export function fmtMoney(n: number): string {
  const sign = n < 0 ? '−' : '';
  return `${sign}${Math.abs(Math.round(n)).toLocaleString('ru-RU')} ${CURRENCY}`;
}
