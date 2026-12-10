'use client';

import { Fragment, useMemo, useState } from 'react';
import { productById } from '@/engine/data';
import type { GameState, Operation, OpSource, OpType } from '@/engine/types';
import { Btn, Money, Panel, ProductName, SOURCE_LABEL, Select, TYPE_LABEL } from '../ui';

const PAGE = 50;

export function OpsTab({ state }: { state: GameState }) {
  const [q, setQ] = useState('');
  const [type, setType] = useState<OpType | 'all'>('all');
  const [store, setStore] = useState('all');
  const [source, setSource] = useState<OpSource | 'all'>('all');
  const [status, setStatus] = useState<'all' | 'done' | 'rejected'>('all');
  const [fromDay, setFromDay] = useState('');
  const [toDay, setToDay] = useState('');
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<number | null>(null);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const from = fromDay ? Number(fromDay) : -Infinity;
    const to = toDay ? Number(toDay) : Infinity;
    const res: Operation[] = [];
    for (let i = state.ops.length - 1; i >= 0; i--) {
      const op = state.ops[i];
      if (type !== 'all' && op.type !== type) continue;
      if (store !== 'all' && op.storeId !== store) continue;
      if (source !== 'all' && op.source !== source) continue;
      if (status !== 'all' && op.status !== status) continue;
      if (op.day < from || op.day > to) continue;
      if (needle) {
        const hay = [
          `#${op.id}`,
          TYPE_LABEL[op.type],
          SOURCE_LABEL[op.source],
          op.note ?? '',
          op.reason ?? '',
          ...op.lines.map((l) => productById(l.productId).name),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(needle)) continue;
      }
      res.push(op);
    }
    return res;
  }, [state.ops, q, type, store, source, status, fromDay, toDay]);

  const totals = useMemo(() => {
    let cash = 0;
    let owner = 0;
    let units = 0;
    let rejected = 0;
    for (const op of filtered) {
      cash += op.cashDelta;
      owner += op.ownerDelta;
      if (op.status === 'rejected') rejected++;
      else if (op.type === 'sale' || op.type === 'supply') for (const l of op.lines) units += l.qty;
    }
    return { cash, owner, units, rejected };
  }, [filtered]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const cur = Math.min(page, pages - 1);
  const rows = filtered.slice(cur * PAGE, cur * PAGE + PAGE);
  const reset = (fn: () => void) => {
    fn();
    setPage(0);
  };

  return (
    <Panel title="Журнал операций" right={<span className="text-xs text-muted">всего {state.ops.length.toLocaleString('ru-RU')}</span>}>
      <div className="mb-3 grid grid-cols-2 gap-2 md:grid-cols-4">
        <input
          className="pixel-input col-span-2"
          placeholder="Поиск: товар, №, примечание…"
          value={q}
          onChange={(e) => reset(() => setQ(e.target.value))}
          aria-label="Поиск по операциям"
        />
        <Select
          ariaLabel="Тип"
          value={type}
          onChange={(v) => reset(() => setType(v))}
          options={[{ value: 'all', label: 'Все типы' }, ...Object.entries(TYPE_LABEL).map(([value, label]) => ({ value: value as OpType, label }))]}
        />
        <Select
          ariaLabel="Источник"
          value={source}
          onChange={(v) => reset(() => setSource(v))}
          options={[{ value: 'all', label: 'Все источники' }, ...Object.entries(SOURCE_LABEL).map(([value, label]) => ({ value: value as OpSource, label }))]}
        />
        <Select
          ariaLabel="Магазин"
          value={store}
          onChange={(v) => reset(() => setStore(v))}
          options={[{ value: 'all', label: 'Все магазины' }, ...state.stores.map((s) => ({ value: s.id, label: s.name }))]}
        />
        <Select
          ariaLabel="Статус"
          value={status}
          onChange={(v) => reset(() => setStatus(v))}
          options={[
            { value: 'all', label: 'Любой статус' },
            { value: 'done', label: 'Проведённые' },
            { value: 'rejected', label: 'Отклонённые' },
          ]}
        />
        <input className="pixel-input" placeholder="с дня" inputMode="numeric" value={fromDay} onChange={(e) => reset(() => setFromDay(e.target.value.replace(/\D/g, '')))} aria-label="С дня" />
        <input className="pixel-input" placeholder="по день" inputMode="numeric" value={toDay} onChange={(e) => reset(() => setToDay(e.target.value.replace(/\D/g, '')))} aria-label="По день" />
      </div>

      {/* Итоги по выборке: удобно сверять с отчётом */}
      <div className="mb-3 grid grid-cols-2 gap-2 bg-ink p-2 text-xs sm:grid-cols-4">
        <div>Найдено: <b>{filtered.length.toLocaleString('ru-RU')}</b></div>
        <div>Σ к кассе: <Money value={totals.cash} signed /></div>
        <div>Σ владельцу: <Money value={totals.owner} /></div>
        <div>Отклонено: <b className={totals.rejected ? 'text-bad' : ''}>{totals.rejected}</b></div>
      </div>

      <div className="scroll-thin max-h-[560px] overflow-auto">
        <table className="data-table">
          <thead>
            <tr>
              <th>№</th>
              <th>ДЕНЬ</th>
              <th>ТИП</th>
              <th className="hidden sm:table-cell">ТОВАР</th>
              <th className="num">КОЛ-ВО</th>
              <th className="num">ДЕНЬГИ</th>
              <th className="hidden md:table-cell">ИСТОЧНИК</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((op) => (
              <Fragment key={op.id}>
                <tr className={`clickable ${op.status === 'rejected' ? 'text-bad' : ''}`} onClick={() => setOpen(open === op.id ? null : op.id)}>
                  <td className="text-muted">{op.id}</td>
                  <td>{op.day}</td>
                  <td>
                    {TYPE_LABEL[op.type]}
                    {op.status === 'rejected' && <span className="ml-1 text-[11px]">✗</span>}
                    {state.stores.length > 1 && <div className="text-[11px] text-muted">{state.stores.find((s) => s.id === op.storeId)?.name}</div>}
                  </td>
                  <td className="hidden sm:table-cell">{op.lines[0] ? <ProductName productId={op.lines[0].productId} /> : <span className="text-muted">—</span>}</td>
                  <td className="num">{op.lines[0] && op.type !== 'price' ? op.lines[0].qty : ''}</td>
                  <td className="num">{op.cashDelta !== 0 ? <Money value={op.cashDelta} signed /> : <span className="text-muted">0</span>}</td>
                  <td className="hidden md:table-cell">
                    {op.source === 'auto' ? <span className="bg-auto px-1 font-pixel text-[8px] text-ink">АВТО #{op.ruleId}</span> : SOURCE_LABEL[op.source]}
                  </td>
                </tr>
                {open === op.id && (
                  <tr>
                    <td colSpan={7} className="bg-ink">
                      <OpDetails op={op} />
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
            {!rows.length && (
              <tr>
                <td colSpan={7} className="py-6 text-center text-muted">Операций не найдено</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex items-center justify-between gap-2 text-xs">
        <Btn className="!px-2 !py-1 !text-[8px]" disabled={cur === 0} onClick={() => setPage(cur - 1)}>◀ Назад</Btn>
        <span className="text-muted">стр. {cur + 1} из {pages} · нажмите на строку для подробностей</span>
        <Btn className="!px-2 !py-1 !text-[8px]" disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)}>Вперёд ▶</Btn>
      </div>
    </Panel>
  );
}

function OpDetails({ op }: { op: Operation }) {
  return (
    <div className="grid gap-2 py-1 text-[13px] sm:grid-cols-2">
      <div>
        <div className="font-pixel text-[8px] text-muted">ЧТО</div>
        {op.lines.length ? (
          op.lines.map((l, i) => (
            <div key={i}>
              {productById(l.productId).name}: {l.qty} шт. × {l.unitPrice.toLocaleString('ru-RU')} ₸ = <b>{l.amount.toLocaleString('ru-RU')} ₸</b>
            </div>
          ))
        ) : (
          <div className="text-muted">без товаров</div>
        )}
        {op.note && <div className="mt-1 text-muted">{op.note}</div>}
        {op.reason && <div className="mt-1 text-bad">Причина: {op.reason}</div>}
      </div>
      <div>
        <div className="font-pixel text-[8px] text-muted">КАК ИЗМЕНИЛО</div>
        <div>
          Касса: {op.cashBefore.toLocaleString('ru-RU')} → <b>{op.cashAfter.toLocaleString('ru-RU')}</b> ₸ (<Money value={op.cashDelta} signed />)
        </div>
        {op.ownerDelta !== 0 && (
          <div>
            Кошелёк владельца: <Money value={op.ownerDelta} signed />
          </div>
        )}
        {op.stock.map((s) => (
          <div key={s.productId}>
            Остаток «{productById(s.productId).name}»: {s.before} → <b>{s.after}</b>
          </div>
        ))}
        {op.status === 'rejected' && <div className="text-bad">Операция отклонена — остатки и деньги не изменились.</div>}
      </div>
    </div>
  );
}
