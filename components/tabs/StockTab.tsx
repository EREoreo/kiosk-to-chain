'use client';

import { useMemo, useState } from 'react';
import { PRODUCTS, STAGES, stageIndex } from '@/engine/data';
import { demandFactor, type Action } from '@/engine/engine';
import { soldLastDays } from '@/engine/reports';
import type { GameState } from '@/engine/types';
import { Btn, Hint, Money, NumberField, Panel, ProductName, Select } from '../ui';

type Filter = 'all' | 'low' | 'out' | 'rule';

export function StockTab({ state, storeId, dispatch }: { state: GameState; storeId: string; dispatch: (a: Action) => void }) {
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [custom, setCustom] = useState<Record<string, number>>({});
  const store = state.stores.find((s) => s.id === storeId)!;
  const sold7 = useMemo(() => soldLastDays(state, storeId, 7), [state, storeId]);
  const lowLimit = 5;

  const rows = PRODUCTS.filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase())).filter((p) => {
    const stock = store.inventory[p.id] ?? 0;
    if (filter === 'low') return stock < lowLimit;
    if (filter === 'out') return stock === 0;
    if (filter === 'rule') return state.rules.some((r) => r.productId === p.id && (r.storeId === '*' || r.storeId === storeId));
    return true;
  });

  const stockValue = PRODUCTS.reduce((sum, p) => sum + (store.inventory[p.id] ?? 0) * p.buyPrice, 0);

  return (
    <Panel title={`Склад и цены · ${store.name}`} right={<span className="text-xs text-muted">товара на складе на <Money value={stockValue} /> по закупке</span>}>
      <div className="mb-3 flex flex-wrap gap-2">
        <input className="pixel-input flex-1" placeholder="Поиск товара…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Поиск товара" />
        <Select<Filter>
          ariaLabel="Фильтр"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: 'Все товары' },
            { value: 'low', label: `Мало (< ${lowLimit})` },
            { value: 'out', label: 'Нет в наличии' },
            { value: 'rule', label: 'С автоправилом' },
          ]}
        />
      </div>
      <div className="scroll-thin max-h-[560px] overflow-auto" data-tut="stock-table">
        <table className="data-table">
          <thead>
            <tr>
              <th>ТОВАР</th>
              <th className="num">ОСТАТОК</th>
              <th className="num hidden sm:table-cell">ЗАКУПКА</th>
              <th className="num">ЦЕНА</th>
              <th className="num hidden md:table-cell">СПРОС</th>
              <th className="num hidden md:table-cell">ПРОДАНО 7Д</th>
              <th>ЗАКАЗАТЬ</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => {
              const locked = stageIndex(p.stage) > stageIndex(state.stage);
              const stock = store.inventory[p.id] ?? 0;
              const price = store.prices[p.id];
              const margin = price - p.buyPrice;
              const f = demandFactor(state, storeId, p.id);
              const qty = custom[p.id] ?? 20;
              if (locked) {
                return (
                  <tr key={p.id} className="opacity-40">
                    <td><ProductName productId={p.id} /></td>
                    <td colSpan={6} className="text-xs">🔒 откроется на этапе «{STAGES[p.stage].title}»</td>
                  </tr>
                );
              }
              return (
                <tr key={p.id}>
                  <td><ProductName productId={p.id} /></td>
                  <td className={`num font-bold ${stock === 0 ? 'text-bad' : stock < lowLimit ? 'text-auto' : 'text-good'}`}>{stock}</td>
                  <td className="num hidden sm:table-cell"><Money value={p.buyPrice} /></td>
                  <td className="num">
                    <NumberField
                      ariaLabel={`Цена ${p.name}`}
                      value={price}
                      min={1}
                      className="!w-20 text-right"
                      onCommit={(v) => dispatch({ type: 'setPrice', storeId, productId: p.id, price: v })}
                    />
                    <div className={`text-[11px] ${margin > 0 ? 'text-muted' : 'text-bad'}`}>маржа {margin} ₸</div>
                  </td>
                  <td className={`num hidden md:table-cell ${f > 1 ? 'text-good' : f < 1 ? 'text-bad' : ''}`}>×{f.toFixed(2)}</td>
                  <td className="num hidden md:table-cell">{sold7[p.id] ?? 0}</td>
                  <td>
                    <div className="flex flex-wrap items-center gap-1">
                      <Btn data-tut={p.id === 'water' ? 'order-water' : undefined} className="!px-2 !py-1 !text-[8px]" onClick={() => dispatch({ type: 'supply', storeId, productId: p.id, qty: 10 })}>+10</Btn>
                      <NumberField
                        ariaLabel={`Количество ${p.name}`}
                        value={qty}
                        min={1}
                        className="!w-14 !py-1 text-right"
                        onCommit={(v) => setCustom({ ...custom, [p.id]: Math.floor(v) })}
                      />
                      <Btn tone="blue" className="!px-2 !py-1 !text-[8px]" onClick={() => dispatch({ type: 'supply', storeId, productId: p.id, qty })}>
                        +{qty}<span className="hidden sm:inline"> ({(qty * p.buyPrice).toLocaleString('ru-RU')} ₸)</span>
                      </Btn>
                    </div>
                  </td>
                </tr>
              );
            })}
            {!rows.length && (
              <tr>
                <td colSpan={7} className="py-6 text-center text-muted">Ничего не найдено</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="mt-3">
        <Hint>
          Поставка приходит сразу: остаток растёт, деньги бизнеса уменьшаются на сумму закупки. Если денег не хватает на весь заказ, поставщик не отгружает его вовсе — операция
          записывается как отклонённая, остатки и касса не меняются. Цена влияет на спрос: дешевле рекомендованной — покупают охотнее, дороже — реже. «Спрос ×» — множитель
          адаптации по прошлым продажам.
        </Hint>
      </div>
    </Panel>
  );
}
