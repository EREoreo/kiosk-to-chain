'use client';

import { productById, productsForStage } from '@/engine/data';
import { ADAPT_MAX, ADAPT_MIN, demandFactor, productWeight, type Action } from '@/engine/engine';
import type { GameState } from '@/engine/types';
import { Bar, Btn, Hint, Panel, ProductName } from '../ui';

export function AdaptationTab({ state, storeId, dispatch }: { state: GameState; storeId: string; dispatch: (a: Action) => void }) {
  const a = state.adaptation;
  const store = state.stores.find((s) => s.id === storeId)!;
  const products = productsForStage(state.stage);

  const rows = products.map((p) => {
    const f = demandFactor(state, storeId, p.id);
    const w = productWeight(state, store, p.id);
    return { p, f, w, base: w / f, avg: a.avgSold[storeId]?.[p.id] };
  });
  const totalW = rows.reduce((s, r) => s + r.w, 0);
  const totalBase = rows.reduce((s, r) => s + r.base, 0);
  const history = a.history.filter((h) => h.storeId === storeId).slice(-40);

  return (
    <div className="flex flex-col gap-6">
      <Panel
        title={`Адаптация спроса · ${store.name}`}
        right={
          <div className="flex gap-2">
            <Btn tone={a.enabled ? 'green' : 'gray'} className="!px-2 !py-1 !text-[8px]" onClick={() => dispatch({ type: 'toggleAdaptation' })}>
              {a.enabled ? 'ОБУЧЕНИЕ ВКЛ' : 'ОБУЧЕНИЕ ВЫКЛ'}
            </Btn>
            <Btn
              tone="red"
              className="!px-2 !py-1 !text-[8px]"
              onClick={() => {
                if (window.confirm('Сбросить накопленные данные адаптации? Операции в журнале не изменятся.')) dispatch({ type: 'resetAdaptation' });
              }}
            >
              Сброс
            </Btn>
          </div>
        }
      >
        <Hint>
          Покупатели «советуют» друг другу то, что хорошо продаётся. В конце каждого дня игра обновляет скользящее среднее продаж каждого товара и вычисляет множитель спроса:
          популярные товары привлекают больше покупателей (до ×{ADAPT_MAX}), а то, чего часто не было в наличии, теряет спрос (до ×{ADAPT_MIN}). Множитель влияет только на
          будущих покупателей — проведённые операции не меняются. Параметры сохраняются вместе с игрой. Обучено дней: <b className="text-cream">{a.daysLearned}</b>
          {a.resetCount > 0 && <> · сбросов: {a.resetCount}</>}.
        </Hint>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-xs text-muted">
            Скорость обучения α = {a.alpha.toFixed(2)} (вес нового дня)
            <input
              type="range"
              min={0.05}
              max={1}
              step={0.05}
              value={a.alpha}
              onChange={(e) => dispatch({ type: 'setAdaptation', alpha: Number(e.target.value) })}
              className="accent-[var(--color-gold)]"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted">
            Сила влияния = {a.strength.toFixed(2)}
            <input
              type="range"
              min={0}
              max={1.5}
              step={0.1}
              value={a.strength}
              onChange={(e) => dispatch({ type: 'setAdaptation', strength: Number(e.target.value) })}
              className="accent-[var(--color-gold)]"
            />
          </label>
        </div>

        <div className="scroll-thin mt-4 overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>ТОВАР</th>
                <th className="num">ПРОДАЖ/ДЕНЬ</th>
                <th>МНОЖИТЕЛЬ</th>
                <th className="num">ШАНС БЕЗ АДАПТ.</th>
                <th className="num">ШАНС СЕЙЧАС</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const before = totalBase ? (r.base / totalBase) * 100 : 0;
                const now = totalW ? (r.w / totalW) * 100 : 0;
                return (
                  <tr key={r.p.id}>
                    <td><ProductName productId={r.p.id} /></td>
                    <td className="num">{r.avg === undefined ? '—' : r.avg.toFixed(1)}</td>
                    <td className="min-w-[120px]">
                      <div className="flex items-center gap-2">
                        <Bar value={r.f - ADAPT_MIN} max={ADAPT_MAX - ADAPT_MIN} color={r.f >= 1 ? 'var(--color-good)' : 'var(--color-bad)'} />
                        <span className="num w-12">×{r.f.toFixed(2)}</span>
                      </div>
                    </td>
                    <td className="num text-muted">{before.toFixed(0)}%</td>
                    <td className={`num font-bold ${now > before + 0.5 ? 'text-good' : now < before - 0.5 ? 'text-bad' : ''}`}>{now.toFixed(0)}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-muted">«Шанс» — вероятность, что следующий покупатель придёт именно за этим товаром (учитывает цену и множитель).</p>
      </Panel>

      <Panel title="Как менялся спрос">
        {history.length < 2 ? (
          <Hint>Закройте несколько дней, чтобы увидеть график множителей.</Hint>
        ) : (
          <HistoryChart history={history} productIds={products.map((p) => p.id)} />
        )}
      </Panel>
    </div>
  );
}

function HistoryChart({ history, productIds }: { history: { day: number; factors: Record<string, number> }[]; productIds: string[] }) {
  const W = 600;
  const H = 200;
  const pad = 28;
  const x = (i: number) => pad + (i / Math.max(1, history.length - 1)) * (W - pad * 2);
  const y = (v: number) => H - pad - ((v - ADAPT_MIN) / (ADAPT_MAX - ADAPT_MIN)) * (H - pad * 2);
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="График множителей спроса по дням">
        {[0.5, 1, 1.5, 2].map((v) => (
          <g key={v}>
            <line x1={pad} x2={W - pad} y1={y(v)} y2={y(v)} stroke={v === 1 ? '#8a6d55' : '#d8bf98'} strokeDasharray={v === 1 ? '' : '4 4'} />
            <text x={4} y={y(v) + 4} fontSize="10" fill="#8a6d55">
              ×{v}
            </text>
          </g>
        ))}
        {productIds.map((pid) => (
          <polyline
            key={pid}
            fill="none"
            stroke={productById(pid).color}
            strokeWidth="2.5"
            shapeRendering="crispEdges"
            points={history.map((h, i) => `${x(i)},${y(h.factors[pid] ?? 1)}`).join(' ')}
          />
        ))}
        <text x={pad} y={H - 6} fontSize="10" fill="#8a6d55">
          день {history[0].day}
        </text>
        <text x={W - pad} y={H - 6} fontSize="10" fill="#8a6d55" textAnchor="end">
          день {history[history.length - 1].day}
        </text>
      </svg>
      <div className="mt-2 flex flex-wrap gap-3 text-xs">
        {productIds.map((pid) => (
          <ProductName key={pid} productId={pid} />
        ))}
      </div>
    </div>
  );
}
