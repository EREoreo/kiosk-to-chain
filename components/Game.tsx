'use client';

import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { STAGES, productById } from '@/engine/data';
import { createGame, reduce, upgradeInfo, type Action } from '@/engine/engine';
import { periodReport } from '@/engine/reports';
import { clearSave, loadGame, saveGame } from '@/engine/storage';
import type { GameState } from '@/engine/types';
import { Scene } from './Scene';
import { Btn, Money, NumberField, Panel, TYPE_LABEL, Select } from './ui';
import { StockTab } from './tabs/StockTab';
import { OpsTab } from './tabs/OpsTab';
import { ReportTab } from './tabs/ReportTab';
import { AutomationTab } from './tabs/AutomationTab';
import { AdaptationTab } from './tabs/AdaptationTab';
import { GrowthTab } from './tabs/GrowthTab';

type Tab = 'stock' | 'ops' | 'report' | 'auto' | 'adapt' | 'growth';
const TABS: { id: Tab; label: string }[] = [
  { id: 'stock', label: 'Склад' },
  { id: 'ops', label: 'Операции' },
  { id: 'report', label: 'Отчёт и сверка' },
  { id: 'auto', label: 'Автоматизация' },
  { id: 'adapt', label: 'Адаптация' },
  { id: 'growth', label: 'Развитие' },
];

function rootReducer(state: GameState | null, action: Action): GameState | null {
  if (action.type === 'load') return action.state;
  if (!state) return state;
  return reduce(state, action);
}

export function Game() {
  const [state, dispatch] = useReducer(rootReducer, null);

  // Загружаем сохранение только в браузере (localStorage недоступен на сервере)
  useEffect(() => {
    dispatch({ type: 'load', state: loadGame() ?? createGame() });
  }, []);

  if (!state) {
    return (
      <div className="grid min-h-screen place-items-center font-pixel text-xs text-gold">
        <span className="blink">ЗАГРУЗКА…</span>
      </div>
    );
  }
  return <GameView state={state} dispatch={dispatch} />;
}

function GameView({ state, dispatch }: { state: GameState; dispatch: (a: Action) => void }) {
  const [tab, setTab] = useState<Tab>('stock');
  const [storeId, setStoreId] = useState(state.stores[0].id);
  const [genDays, setGenDays] = useState(7);
  const [withdrawAmount, setWithdrawAmount] = useState(1000);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [toast, setToast] = useState(state.notice);

  // Сохраняем прогресс после каждого изменения (с небольшой задержкой)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setSaveError(saveGame(state)), 250);
  }, [state]);

  useEffect(() => {
    if (!state.notice) return;
    setToast(state.notice);
    const t = setTimeout(() => setToast(undefined), 4500);
    return () => clearTimeout(t);
  }, [state.notice]);

  useEffect(() => {
    if (!state.stores.some((s) => s.id === storeId)) setStoreId(state.stores[0].id);
  }, [state.stores, storeId]);

  const store = state.stores.find((s) => s.id === storeId) ?? state.stores[0];
  const today = useMemo(() => periodReport(state, state.day, state.day), [state]);
  const queue = state.queue.filter((c) => c.storeId === store.id);
  const next = queue[0];
  const stage = STAGES[state.stage];
  const feed = state.ops.slice(-14).reverse();

  // Горячие клавиши: пробел — обслужить, Enter — закрыть день
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA') return;
      if (e.code === 'Space') {
        e.preventDefault();
        dispatch({ type: 'serve', storeId: store.id });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dispatch, store.id]);

  return (
    <div className="mx-auto max-w-[1500px] px-3 pb-24 pt-4 sm:px-5">
      {/* Шапка */}
      <header className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="font-pixel text-sm leading-relaxed text-gold sm:text-lg">От ларька до торговой сети</h1>
          <p className="mt-2 flex flex-wrap items-center gap-2 font-pixel text-[9px] text-muted">
            <span className="bg-violet px-2 py-1 text-cream">{stage.title.toUpperCase()}</span>
            <span>ДЕНЬ {state.day}</span>
            <span>· ТОЧЕК: {state.stores.length}</span>
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:min-w-[720px]">
          <Stat label="Деньги бизнеса" big value={<Money value={state.cash} className={state.cash < 0 ? 'text-bad' : 'text-gold'} />} hint="касса магазина" />
          <Stat label="Кошелёк владельца" big value={<Money value={state.ownerWallet} className="text-sky" />} hint="отдельно от бизнеса" />
          <Stat label="Выручка сегодня" value={<Money value={today.revenue} />} hint={`продано ${today.soldUnits} шт.`} />
          <Stat
            label="Результат сегодня"
            value={<Money value={today.operatingResult} signed />}
            hint="выручка − закупки − аренда"
          />
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        {/* Левая колонка: мир игры и действия */}
        <div className="flex flex-col gap-6">
          <Panel
            title={store.name}
            right={
              state.stores.length > 1 ? (
                <Select
                  ariaLabel="Магазин"
                  value={store.id}
                  onChange={setStoreId}
                  options={state.stores.map((s) => ({ value: s.id, label: s.name }))}
                />
              ) : undefined
            }
          >
            <div className="pixel-box !p-0 overflow-hidden" style={{ boxShadow: '0 0 0 4px #000' }}>
              <Scene state={state} storeId={store.id} />
            </div>

            <div className="mt-4 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>
                  В очереди: <b className="text-gold">{queue.length}</b>
                </span>
                {next && (
                  <span className="flex items-center gap-2 text-muted">
                    Следующий хочет: <b className="text-cream">{productById(next.productId).name} × {next.qty}</b>
                    {(store.inventory[next.productId] ?? 0) < next.qty && <span className="text-bad">— не хватает!</span>}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Btn tone="green" disabled={!next} onClick={() => dispatch({ type: 'serve', storeId: store.id })}>
                  Обслужить ▶
                </Btn>
                <Btn tone="gold" onClick={() => dispatch({ type: 'endDay' })}>
                  Закрыть день ☾
                </Btn>
              </div>
              <p className="text-xs text-muted">
                «Закрыть день» обслужит оставшихся покупателей во всех точках, спишет аренду ({stage.rentPerStore.toLocaleString('ru-RU')} ₸ за точку) и пересчитает спрос. Пробел — обслужить.
              </p>
            </div>
          </Panel>

          <Panel title="Управление">
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-end gap-2">
                <label className="flex flex-col gap-1 text-xs text-muted">
                  Сгенерировать дней
                  <NumberField value={genDays} onCommit={(v) => setGenDays(Math.min(60, Math.max(1, Math.floor(v))))} min={1} ariaLabel="Дней для генерации" />
                </label>
                <Btn tone="orange" onClick={() => dispatch({ type: 'simulate', days: genDays })}>
                  Прожить {genDays} дн. ⏩
                </Btn>
              </div>
              <p className="-mt-2 text-xs text-muted">
                Генератор проводит все продажи, аренду и автоправила за указанные дни. Удобно, чтобы создать большой поток операций и сверить итоги.
              </p>
              <div className="flex flex-wrap items-end gap-2">
                <label className="flex flex-col gap-1 text-xs text-muted">
                  Забрать себе, ₸
                  <NumberField value={withdrawAmount} onCommit={setWithdrawAmount} min={1} className="w-28" ariaLabel="Сумма" />
                </label>
                <Btn tone="blue" onClick={() => dispatch({ type: 'withdraw', amount: withdrawAmount })}>
                  Забрать ₸
                </Btn>
              </div>
              <div className="flex flex-wrap gap-2 border-t-2 border-line pt-3">
                <Btn
                  tone="red"
                  className="!text-[8px]"
                  onClick={() => {
                    if (window.confirm('Начать новую игру? Текущий прогресс будет удалён.')) {
                      clearSave();
                      dispatch({ type: 'newGame' });
                    }
                  }}
                >
                  Новая игра
                </Btn>
                {saveError ? <span className="text-xs text-bad">{saveError}</span> : <span className="self-center text-xs text-muted">💾 прогресс сохраняется автоматически</span>}
              </div>
            </div>
          </Panel>

          <Panel title="Лента событий" className="hidden lg:block">
            <ul className="flex flex-col gap-1 text-[13px]">
              {feed.map((op) => (
                <li key={op.id} className={`flex items-start gap-2 ${op.status === 'rejected' ? 'text-bad' : ''}`}>
                  <span className="w-10 shrink-0 text-muted">#{op.id}</span>
                  <span className="min-w-0 flex-1">
                    {op.source === 'auto' && <span className="mr-1 bg-auto px-1 font-pixel text-[8px] text-ink">АВТО</span>}
                    {TYPE_LABEL[op.type]}
                    {op.lines[0] && op.type !== 'price' && <> · {productById(op.lines[0].productId).name} × {op.lines[0].qty}</>}
                    {op.status === 'rejected' && ' — отклонено'}
                    {state.stores.length > 1 && <span className="text-muted"> · {op.storeId.toUpperCase()}</span>}
                  </span>
                  {op.status === 'done' && op.cashDelta !== 0 && <Money value={op.cashDelta} signed />}
                </li>
              ))}
            </ul>
          </Panel>
        </div>

        {/* Правая колонка: учёт */}
        <div className="flex min-w-0 flex-col gap-4">
          <nav className="scroll-thin -mx-1 flex gap-2 overflow-x-auto px-1 pb-2 pt-1" role="tablist">
            {TABS.map((t) => (
              <button
                key={t.id}
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={`pixel-btn shrink-0 !text-[9px] ${tab === t.id ? 'bg-gold text-ink' : 'bg-panel2 text-cream'}`}
              >
                {t.label}
                {t.id === 'growth' && <GrowthDot state={state} />}
              </button>
            ))}
          </nav>
          <div className="min-w-0">
            {tab === 'stock' && <StockTab state={state} storeId={store.id} dispatch={dispatch} />}
            {tab === 'ops' && <OpsTab state={state} />}
            {tab === 'report' && <ReportTab state={state} />}
            {tab === 'auto' && <AutomationTab state={state} dispatch={dispatch} />}
            {tab === 'adapt' && <AdaptationTab state={state} storeId={store.id} dispatch={dispatch} />}
            {tab === 'growth' && <GrowthTab state={state} dispatch={dispatch} />}
          </div>
        </div>
      </div>

      {toast && (
        <div
          key={toast.id}
          role="status"
          className={`pop fixed inset-x-3 bottom-4 z-50 mx-auto max-w-xl px-4 py-3 text-sm shadow-[0_0_0_4px_#000] ${
            toast.kind === 'error' ? 'bg-bad text-white' : toast.kind === 'success' ? 'bg-good text-ink' : 'bg-panel2 text-cream'
          }`}
          onClick={() => setToast(undefined)}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, hint, big }: { label: string; value: React.ReactNode; hint?: string; big?: boolean }) {
  return (
    <div className="pixel-box px-3 py-2">
      <div className="font-pixel text-[8px] leading-relaxed text-muted">{label}</div>
      <div className={big ? 'mt-1 text-xl font-bold' : 'mt-1 text-lg'}>{value}</div>
      {hint && <div className="text-[11px] text-muted">{hint}</div>}
    </div>
  );
}

function GrowthDot({ state }: { state: GameState }) {
  // Подсветка, когда можно перейти на следующий этап
  const ready = useMemo(() => upgradeInfo(state).ready, [state]);
  return ready ? <span className="blink ml-2 inline-block h-2 w-2 bg-good align-middle" /> : null;
}
