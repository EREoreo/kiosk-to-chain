'use client';

import { useMemo } from 'react';
import { STAGES, STAGE_ORDER, stageIndex } from '@/engine/data';
import { upgradeInfo, type Action } from '@/engine/engine';
import { periodReport } from '@/engine/reports';
import type { GameState } from '@/engine/types';
import { Bar, Btn, Hint, Money, Panel } from '../ui';

export function GrowthTab({ state, dispatch }: { state: GameState; dispatch: (a: Action) => void }) {
  const info = upgradeInfo(state);
  const cur = stageIndex(state.stage);
  const chain = STAGES.chain;
  const storeStats = useMemo(
    () => state.stores.map((s) => ({ store: s, r: periodReport(state, Math.max(1, state.day - 6), state.day, s.id) })),
    [state],
  );

  return (
    <div className="flex flex-col gap-6">
      <Panel title="Путь бизнеса">
        <div className="grid gap-4 md:grid-cols-3">
          {STAGE_ORDER.map((id, i) => {
            const cfg = STAGES[id];
            const status = i < cur ? 'done' : i === cur ? 'now' : i === cur + 1 ? 'next' : 'locked';
            return (
              <div
                key={id}
                className={`p-3 ${status === 'now' ? 'bg-violet' : 'bg-ink'} ${status === 'locked' ? 'opacity-50' : ''}`}
                style={{ boxShadow: status === 'next' && info.ready ? '0 0 0 3px var(--color-good)' : '0 0 0 2px var(--color-line)' }}
              >
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-pixel text-[10px] text-gold">{cfg.title.toUpperCase()}</span>
                  <span className="font-pixel text-[8px] text-muted">{status === 'done' ? '✓ ПРОЙДЕН' : status === 'now' ? '● СЕЙЧАС' : status === 'next' ? 'СЛЕДУЮЩИЙ' : '🔒'}</span>
                </div>
                <ul className="flex flex-col gap-1 text-[13px]">
                  {cfg.unlocks.map((u) => (
                    <li key={u}>▸ {u}</li>
                  ))}
                </ul>
                {cfg.require && (
                  <div className="mt-2 border-t border-line pt-2 text-[11px] text-muted">
                    Условия: касса от {cfg.require.cash.toLocaleString('ru-RU')} ₸, выручка от {cfg.require.revenue.toLocaleString('ru-RU')} ₸, {cfg.require.days}+ дней. Стоимость
                    перехода {cfg.upgradeCost?.toLocaleString('ru-RU')} ₸.
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Panel>

      {info.next && (
        <Panel title={`Переход: ${STAGES[state.stage].title} → ${STAGES[info.next].title}`}>
          <div className="flex flex-col gap-3">
            {info.conditions.map((c) => (
              <div key={c.label}>
                <div className="mb-1 flex justify-between text-sm">
                  <span>
                    {c.ok ? <span className="text-good">✓</span> : <span className="text-muted">○</span>} {c.label}
                  </span>
                  <span className="num">
                    {c.money ? <Money value={c.current} /> : c.current} / {c.money ? <Money value={c.target} /> : c.target}
                  </span>
                </div>
                <Bar value={c.current} max={c.target} color={c.ok ? 'var(--color-good)' : 'var(--color-gold)'} />
              </div>
            ))}
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <Btn tone="gold" disabled={!info.ready} onClick={() => dispatch({ type: 'upgrade' })}>
                Расшириться за {info.cost.toLocaleString('ru-RU')} ₸
              </Btn>
              <span className="text-xs text-muted">
                {info.ready ? 'Всё готово! Стоимость спишется из кассы как вложение в развитие.' : 'Выполните все условия, чтобы расшириться.'}
              </span>
            </div>
            <Hint>
              Зачем расширяться: больше покупателей и новые товары с большей маржой, больше правил автоматизации. Но и аренда выше — если не следить за остатками, магазин будет
              терять деньги быстрее ларька. Касса после перехода должна покрывать закупки на первые дни.
            </Hint>
          </div>
        </Panel>
      )}

      {state.stage === 'chain' && (
        <Panel
          title="Магазины сети"
          right={
            <Btn tone="gold" className="!text-[8px]" disabled={state.stores.length >= chain.maxStores} onClick={() => dispatch({ type: 'openStore' })}>
              Открыть магазин · {chain.newStoreCost.toLocaleString('ru-RU')} ₸
            </Btn>
          }
        >
          <div className="scroll-thin overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>МАГАЗИН</th>
                  <th className="num">ОТКРЫТ</th>
                  <th className="num">ВЫРУЧКА 7Д</th>
                  <th className="num">РЕЗУЛЬТАТ 7Д</th>
                  <th className="num">УПУЩЕНО</th>
                </tr>
              </thead>
              <tbody>
                {storeStats.map(({ store, r }) => (
                  <tr key={store.id}>
                    <td>{store.name}</td>
                    <td className="num">день {store.openedDay}</td>
                    <td className="num"><Money value={r.revenue} /></td>
                    <td className="num"><Money value={r.operatingResult} signed /></td>
                    <td className={`num ${r.lostUnits ? 'text-bad' : ''}`}>{r.lostUnits} шт.</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-muted">Деньги у сети общие. Остатки, цены, очередь и история операций — у каждого магазина свои. Максимум {chain.maxStores} магазина.</p>
        </Panel>
      )}
    </div>
  );
}
