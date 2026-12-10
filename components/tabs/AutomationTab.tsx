'use client';

import { useState } from 'react';
import { STAGES, productById, productsForStage } from '@/engine/data';
import type { Action } from '@/engine/engine';
import type { GameState } from '@/engine/types';
import { Btn, Hint, Money, NumberField, Panel, ProductName, Select } from '../ui';

export function AutomationTab({ state, dispatch }: { state: GameState; dispatch: (a: Action) => void }) {
  const products = productsForStage(state.stage);
  const cfg = STAGES[state.stage];
  const [storeId, setStoreId] = useState(state.stores[0].id);
  const [productId, setProductId] = useState(products[0].id);
  const [threshold, setThreshold] = useState(5);
  const [orderQty, setOrderQty] = useState(20);
  const storeName = (id: string) => (id === '*' ? 'все магазины' : state.stores.find((s) => s.id === id)?.name ?? id);

  const log = [];
  for (let i = state.ops.length - 1; i >= 0 && log.length < 40; i--) if (state.ops[i].source === 'auto') log.push(state.ops[i]);

  return (
    <div className="flex flex-col gap-6">
      <Panel title="Правила автозаказа" right={<span className="text-xs text-muted">правил {state.rules.length} / {cfg.maxRules} на этапе «{cfg.title}»</span>}>
        <div className="mb-4 flex flex-wrap items-end gap-2 bg-ink p-3 text-sm">
          <span className="self-center">Если в</span>
          <Select
            ariaLabel="Магазин"
            value={storeId}
            onChange={setStoreId}
            options={[...(state.stage === 'chain' ? [{ value: '*', label: 'любом магазине' }] : []), ...state.stores.map((s) => ({ value: s.id, label: s.name }))]}
          />
          <span className="self-center">остаток</span>
          <Select ariaLabel="Товар" value={productId} onChange={setProductId} options={products.map((p) => ({ value: p.id, label: p.name }))} />
          <span className="self-center">меньше</span>
          <NumberField ariaLabel="Порог" value={threshold} min={1} onCommit={setThreshold} className="!w-16" />
          <span className="self-center">→ заказать</span>
          <NumberField ariaLabel="Количество" value={orderQty} min={1} onCommit={setOrderQty} className="!w-16" />
          <span className="self-center">шт.</span>
          <Btn data-tut="add-rule" tone="orange" disabled={state.rules.length >= cfg.maxRules} onClick={() => dispatch({ type: 'addRule', storeId, productId, threshold, orderQty })}>
            Добавить
          </Btn>
        </div>
        <div className="text-xs text-muted">
          ≈ {(orderQty * productById(productId).buyPrice).toLocaleString('ru-RU')} ₸ за каждый заказ.
          {state.rules.length >= cfg.maxRules && ' Лимит правил исчерпан — больше правил откроется на следующем этапе.'}
        </div>

        <div className="scroll-thin mt-4 overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>#</th>
                <th>ПРАВИЛО</th>
                <th className="num">СРАБОТАЛО</th>
                <th>ВКЛ</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {state.rules.map((r) => (
                <tr key={r.id} className={r.enabled ? '' : 'opacity-50'}>
                  <td className="text-auto">{r.id}</td>
                  <td>
                    <div className="flex flex-wrap items-center gap-1">
                      <ProductName productId={r.productId} />
                      <span>
                        &lt; {r.threshold} → заказ {r.orderQty} шт.
                      </span>
                    </div>
                    <div className="text-[11px] text-muted">
                      {storeName(r.storeId)}
                      {r.blockedDay === state.day && <span className="text-bad"> · сегодня не хватило денег, повтор завтра</span>}
                    </div>
                  </td>
                  <td className="num">{r.fired}</td>
                  <td>
                    <Btn tone={r.enabled ? 'green' : 'gray'} className="!px-2 !py-1 !text-[8px]" onClick={() => dispatch({ type: 'toggleRule', id: r.id })}>
                      {r.enabled ? 'ВКЛ' : 'ВЫКЛ'}
                    </Btn>
                  </td>
                  <td>
                    <Btn tone="red" className="!px-2 !py-1 !text-[8px]" onClick={() => dispatch({ type: 'deleteRule', id: r.id })} aria-label="Удалить правило">
                      ✕
                    </Btn>
                  </td>
                </tr>
              ))}
              {!state.rules.length && (
                <tr>
                  <td colSpan={5} className="py-4 text-center text-muted">
                    Правил пока нет. Попробуйте: «Вода меньше 5 → заказать 20».
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="mt-3">
          <Hint>
            Правила проверяются после каждой продажи и утром каждого дня. Сработавшее правило создаёт обычную операцию «Поставка» с пометкой АВТО — её видно в журнале, ленте
            событий и в сцене (оранжевый грузовик). Если денег не хватает, заказ отклоняется целиком и правило ждёт следующего дня, чтобы не засыпать журнал повторами.
          </Hint>
        </div>
      </Panel>

      <Panel title="Когда сработала автоматизация">
        <div className="scroll-thin max-h-[420px] overflow-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>ДЕНЬ</th>
                <th>ПРАВИЛО</th>
                <th>ЧТО ИЗМЕНИЛОСЬ</th>
                <th className="num">КАССА</th>
              </tr>
            </thead>
            <tbody>
              {log.map((op) => (
                <tr key={op.id} className={op.status === 'rejected' ? 'text-bad' : ''}>
                  <td>
                    {op.day}
                    <div className="text-[11px] text-muted">#{op.id}</div>
                  </td>
                  <td className="text-auto">#{op.ruleId}</td>
                  <td>
                    {op.status === 'done' ? (
                      op.stock.map((s) => (
                        <div key={s.productId}>
                          {productById(s.productId).name}: {s.before} → <b className="text-good">{s.after}</b>
                        </div>
                      ))
                    ) : (
                      <div>{op.reason}</div>
                    )}
                    {state.stores.length > 1 && <div className="text-[11px] text-muted">{storeName(op.storeId)}</div>}
                  </td>
                  <td className="num">{op.status === 'done' ? <Money value={op.cashDelta} signed /> : '0 ₸'}</td>
                </tr>
              ))}
              {!log.length && (
                <tr>
                  <td colSpan={4} className="py-4 text-center text-muted">Автоматизация ещё не срабатывала</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
