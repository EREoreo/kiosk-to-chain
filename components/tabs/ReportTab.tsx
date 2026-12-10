'use client';

import { useMemo, useState } from 'react';
import { START_CASH } from '@/engine/data';
import { periodReport, reconcile } from '@/engine/reports';
import type { GameState } from '@/engine/types';
import { Btn, Hint, Money, Panel, Select } from '../ui';

export function ReportTab({ state }: { state: GameState }) {
  const [from, setFrom] = useState(Math.max(1, state.day - 6));
  const [to, setTo] = useState(state.day);
  const [store, setStore] = useState('all');
  const f = Math.max(1, Math.min(from, state.day));
  const t = Math.max(f, Math.min(to, state.day));
  const r = useMemo(() => periodReport(state, f, t, store), [state, f, t, store]);
  const rec = useMemo(() => reconcile(state), [state]);
  const allOk = rec.chainOk && rec.checks.every((c) => c.ok);
  const includesToday = t === state.day;

  const preset = (a: number, b: number) => {
    setFrom(a);
    setTo(b);
  };

  return (
    <div className="flex flex-col gap-6">
      <Panel title="Отчёт за период">
        <div className="mb-4 flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-xs text-muted">
            С дня
            <input className="pixel-input w-20" inputMode="numeric" value={from} onChange={(e) => setFrom(Number(e.target.value.replace(/\D/g, '')) || 1)} />
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted">
            По день
            <input className="pixel-input w-20" inputMode="numeric" value={to} onChange={(e) => setTo(Number(e.target.value.replace(/\D/g, '')) || 1)} />
          </label>
          {state.stores.length > 1 && (
            <Select ariaLabel="Магазин" value={store} onChange={setStore} options={[{ value: 'all', label: 'Вся сеть' }, ...state.stores.map((s) => ({ value: s.id, label: s.name }))]} />
          )}
          <Btn className="!px-2 !py-1 !text-[8px]" onClick={() => preset(state.day, state.day)}>Сегодня</Btn>
          <Btn className="!px-2 !py-1 !text-[8px]" onClick={() => preset(Math.max(1, state.day - 6), state.day)}>7 дней</Btn>
          <Btn className="!px-2 !py-1 !text-[8px]" onClick={() => preset(1, state.day)}>Всё время</Btn>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <div>
            <h3 className="mb-2 font-pixel text-[9px] text-sky">РЕЗУЛЬТАТ ДНИ {f}–{t}</h3>
            <table className="data-table">
              <tbody>
                <Row label="Выручка от продаж" value={r.revenue} />
                <Row label="− Закупки товара" value={-r.purchases} />
                <Row label="− Аренда" value={-r.rent} />
                <Row label="= Результат периода" value={r.operatingResult} strong />
                <Row label="Вложения в развитие" value={-r.investments} muted />
                <Row label="Владелец забрал себе" value={-r.withdrawals} muted />
              </tbody>
            </table>
            <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-muted">
              <div>Продано: <b className="text-cream">{r.soldUnits} шт.</b></div>
              <div>Упущено: <b className={r.lostUnits ? 'text-bad' : 'text-cream'}>{r.lostUnits} шт.</b></div>
              <div>Валовая прибыль: <Money value={r.grossProfit} /></div>
              <div>Автоопераций: <b className="text-auto">{r.autoOps}</b></div>
            </div>
          </div>
          <div>
            <h3 className="mb-2 font-pixel text-[9px] text-sky">ДВИЖЕНИЕ КАССЫ</h3>
            {store === 'all' ? (
              <table className="data-table">
                <tbody>
                  <Row label={`Касса на начало дня ${f}`} value={r.cashStart} />
                  <Row label="+ Результат периода" value={r.operatingResult} />
                  <Row label="− Вложения в развитие" value={-r.investments} />
                  <Row label="− Владелец забрал" value={-r.withdrawals} />
                  <Row label={`= Касса на конец дня ${t}`} value={r.cashStart + r.operatingResult - r.investments - r.withdrawals} strong />
                  <Row label="По журналу операций" value={r.cashEnd} muted />
                  {includesToday && <Row label="Сейчас в кассе" value={state.cash} muted />}
                </tbody>
              </table>
            ) : (
              <Hint>Деньги у сети общие, поэтому движение кассы показывается для всей сети. Выберите «Вся сеть».</Hint>
            )}
          </div>
        </div>
        <div className="mt-4">
          <Hint>
            <b className="text-cream">Что входит в расходы:</b> закупки товара у поставщиков и аренда точек. Результат периода = выручка − закупки − аренда (денежный метод: закупка
            считается расходом в день поставки). Переход на новый этап и открытие магазинов — это вложения в развитие, они уменьшают кассу, но не считаются расходом текущей
            работы. Деньги, которые владелец забрал себе, — не расход бизнеса: они просто переходят из кассы в его кошелёк и показаны отдельно. «Валовая прибыль» — справочно:
            выручка минус закупочная стоимость именно проданных штук.
          </Hint>
        </div>
      </Panel>

      <Panel title="Сверка итогов с журналом" right={<span className={`font-pixel text-[9px] ${allOk ? 'text-good' : 'text-bad'}`}>{allOk ? '✓ ВСЁ СХОДИТСЯ' : '✗ ЕСТЬ РАСХОЖДЕНИЯ'}</span>}>
        <Hint>
          Игра заново проигрывает все {state.ops.length.toLocaleString('ru-RU')} операций с нуля (стартовый капитал {START_CASH.toLocaleString('ru-RU')} ₸ — тоже операция) и сравнивает
          результат с текущими деньгами и остатками. Дополнительно проверяется цепочка: «касса после» каждой операции равна «кассе до» следующей.
        </Hint>
        <div className="scroll-thin mt-3 overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>ПОКАЗАТЕЛЬ</th>
                <th className="num">ПО ЖУРНАЛУ</th>
                <th className="num">ТЕКУЩЕЕ</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rec.checks.map((c) => (
                <tr key={c.label}>
                  <td>{c.label}</td>
                  <td className="num">{c.expected.toLocaleString('ru-RU')}</td>
                  <td className="num">{c.actual.toLocaleString('ru-RU')}</td>
                  <td className={c.ok ? 'text-good' : 'text-bad'}>{c.ok ? '✓' : '✗'}</td>
                </tr>
              ))}
              <tr>
                <td>Цепочка «касса до → после»</td>
                <td colSpan={2} className="num text-muted">{rec.chainOk ? 'без разрывов' : `разрыв на операции #${rec.brokenOpId}`}</td>
                <td className={rec.chainOk ? 'text-good' : 'text-bad'}>{rec.chainOk ? '✓' : '✗'}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

function Row({ label, value, strong, muted }: { label: string; value: number; strong?: boolean; muted?: boolean }) {
  return (
    <tr className={muted ? 'text-muted' : ''}>
      <td className={strong ? 'font-bold text-gold' : ''}>{label}</td>
      <td className={`num ${strong ? 'font-bold' : ''}`}>
        <Money value={value} signed={strong} />
      </td>
    </tr>
  );
}
