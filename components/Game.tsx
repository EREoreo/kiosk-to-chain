'use client';

import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { STAGES, productById, productsForStage } from '@/engine/data';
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
import { TutorialOverlay, useTutorial, type Tab } from './Tutorial';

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
  const { current: tutStep, finished: tutFinished } = useTutorial(state, tab, setTab, dispatch);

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

  // Пробел — обслужить следующего покупателя
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA' || el.tagName === 'BUTTON') return;
      if (e.code === 'Space') {
        e.preventDefault();
        dispatch({ type: 'serve', storeId: store.id });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dispatch, store.id]);

  // Предупреждение перед генерацией, если бизнес не готов работать без игрока
  const simulate = () => {
    const products = productsForStage(state.stage);
    const emptyStores = state.stores.filter((s) => products.every((p) => (s.inventory[p.id] ?? 0) === 0));
    const risky = emptyStores.length > 0 || state.rules.length === 0;
    if (risky) {
      const lost = Math.round(stage.customersPerStore * genDays * Math.max(1, emptyStores.length));
      const rent = stage.rentPerStore * genDays * state.stores.length;
      const lines = [
        `За ${genDays} дн. без вашего участия:`,
        emptyStores.length ? `• полки пустые — около ${lost} покупателей уйдут ни с чем;` : '',
        state.rules.length === 0 ? '• нет правил автозаказа — товар закончится и сам не появится;' : '',
        `• аренда спишет ${rent.toLocaleString('ru-RU')} ₸.`,
        '',
        'Всё равно прожить эти дни?',
      ].filter(Boolean);
      if (!window.confirm(lines.join('\n'))) return;
    }
    dispatch({ type: 'simulate', days: genDays });
  };

  const rentWarning = state.cash < stage.rentPerStore * state.stores.length;

  return (
    <div className="mx-auto max-w-[1500px] px-3 pb-40 pt-4 sm:px-5">
      {/* Шапка */}
      <header className="wood mb-6 flex flex-col gap-3 px-4 py-3 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-3">
          <ShopIcon />
          <div>
            <h1 className="font-pixel text-[11px] leading-relaxed drop-shadow-[2px_2px_0_#5a3b28] sm:text-sm">От ларька до торговой сети</h1>
            <p className="mt-1 font-pixel text-[8px] text-[#ffe7c2]">
              {stage.title.toUpperCase()} · ДЕНЬ {state.day} · ТОЧЕК: {state.stores.length}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Btn tone="gold" className="!text-[8px]" onClick={() => dispatch({ type: 'tutorialRestart' })}>
            ? Обучение
          </Btn>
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
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,8fr)_minmax(300px,4fr)]">
        {/* Мир игры */}
        <section className="pixel-box self-start overflow-hidden">
          <div className="relative">
            <Scene state={state} storeId={store.id} />
            <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-wrap items-start justify-between gap-2 p-2 sm:p-3">
              <span className={`pixel-box !rounded-sm px-2 py-1 font-pixel text-[8px] sm:text-[9px] ${state.stores.length > 1 ? 'hidden sm:inline' : ''}`}>{store.name}</span>
              {state.stores.length > 1 && (
                <span className="pointer-events-auto ml-auto">
                  <Select ariaLabel="Магазин" value={store.id} onChange={setStoreId} options={state.stores.map((s) => ({ value: s.id, label: s.name }))} />
                </span>
              )}
            </div>
          </div>
          <div className="flex flex-col gap-3 border-t-[3px] border-[#5a3b28] bg-panel2 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>
                В очереди: <b className="text-gold">{queue.length}</b>
              </span>
              {next ? (
                <span className="flex flex-wrap items-center gap-2 text-muted">
                  Следующий хочет: <b className="text-cream">{productById(next.productId).name} × {next.qty}</b>
                  {(store.inventory[next.productId] ?? 0) < next.qty && <span className="font-bold text-bad">— не хватает!</span>}
                </span>
              ) : (
                <span className="text-muted">Покупатели на сегодня закончились — закройте день</span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Btn data-tut="serve" tone="green" className="!py-3 !text-[10px] sm:!text-xs" disabled={!next} onClick={() => dispatch({ type: 'serve', storeId: store.id })}>
                Обслужить ▶
              </Btn>
              <Btn data-tut="end-day" tone="gold" className="!py-3 !text-[10px] sm:!text-xs" onClick={() => dispatch({ type: 'endDay' })}>
                Закрыть день ☾
              </Btn>
            </div>
            <p className="text-xs text-muted">
              Пробел — обслужить. «Закрыть день» обслужит остальных, спишет аренду ({stage.rentPerStore.toLocaleString('ru-RU')} ₸ за точку) и пересчитает спрос.
            </p>
          </div>
        </section>

        {/* Показатели и управление */}
        <div className="flex min-w-0 flex-col gap-5">
          <div className="grid grid-cols-2 gap-3">
            <Stat label="Деньги бизнеса" big value={<Money value={state.cash} className={state.cash < 0 ? 'text-bad' : 'text-gold'} />} hint="касса магазина" />
            <Stat label="Кошелёк владельца" big value={<Money value={state.ownerWallet} className="text-sky" />} hint="отдельно от бизнеса" />
            <Stat label="Выручка сегодня" value={<Money value={today.revenue} />} hint={`продано ${today.soldUnits} шт.`} />
            <Stat label="Результат сегодня" value={<Money value={today.operatingResult} signed />} hint="выручка − закупки − аренда" />
          </div>
          {rentWarning && (
            <div className="pixel-box !border-bad bg-[#fde6df] p-3 text-sm text-bad">
              ⚠ В кассе меньше, чем нужно на завтрашнюю аренду ({(stage.rentPerStore * state.stores.length).toLocaleString('ru-RU')} ₸). Продайте товар или не забирайте деньги себе.
            </div>
          )}
          <Panel title="Управление">
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-end gap-2">
                <label className="flex flex-col gap-1 text-xs text-muted">
                  Дней
                  <NumberField value={genDays} onCommit={(v) => setGenDays(Math.min(60, Math.max(1, Math.floor(v))))} min={1} className="!w-16" ariaLabel="Дней для генерации" />
                </label>
                <Btn tone="orange" onClick={simulate}>
                  Прожить {genDays} дн. ⏩
                </Btn>
              </div>
              <p className="-mt-2 text-xs text-muted">Генератор проведёт продажи, аренду и автоправила за эти дни — большой поток операций для сверки.</p>
              <div className="flex flex-wrap items-end gap-2">
                <label className="flex flex-col gap-1 text-xs text-muted">
                  Забрать себе, ₸
                  <NumberField value={withdrawAmount} onCommit={setWithdrawAmount} min={1} className="!w-24" ariaLabel="Сумма" />
                </label>
                <Btn tone="blue" onClick={() => dispatch({ type: 'withdraw', amount: withdrawAmount })}>
                  Забрать ₸
                </Btn>
              </div>
              <span className="text-xs text-muted">{saveError ? <span className="text-bad">{saveError}</span> : '💾 прогресс сохраняется автоматически'}</span>
            </div>
          </Panel>
          <Panel title="Лента событий" className="hidden lg:block">
            <ul className="flex max-h-[260px] flex-col gap-1 overflow-auto text-[13px]">
              {feed.map((op) => (
                <li key={op.id} className={`flex items-start gap-2 ${op.status === 'rejected' ? 'text-bad' : ''}`}>
                  <span className="w-10 shrink-0 text-muted">#{op.id}</span>
                  <span className="min-w-0 flex-1">
                    {op.source === 'auto' && <span className="mr-1 rounded-sm bg-auto px-1 font-pixel text-[7px] text-white">АВТО</span>}
                    {TYPE_LABEL[op.type]}
                    {op.lines[0] && op.type !== 'price' && <> · {productById(op.lines[0].productId).name} × {op.lines[0].qty}</>}
                    {op.status === 'rejected' && ' — отклонено'}
                  </span>
                  {op.status === 'done' && op.cashDelta !== 0 && <Money value={op.cashDelta} signed />}
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>

      {/* Учёт */}
      <div className="mt-8 flex min-w-0 flex-col gap-4">
        <nav className="scroll-thin -mx-1 flex gap-2 overflow-x-auto px-1 pb-3 pt-1" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              data-tut={`tab-${t.id}`}
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`pixel-btn shrink-0 !text-[9px] ${tab === t.id ? 'bg-gold text-white' : 'bg-panel text-cream'}`}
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

      <TutorialOverlay state={state} current={tutStep} finished={tutFinished} dispatch={dispatch} />

      {toast && (
        <div
          key={toast.id}
          role="status"
          className={`pop pixel-box fixed inset-x-3 top-4 z-[70] mx-auto max-w-xl px-4 py-3 text-sm ${
            toast.kind === 'error' ? '!bg-[#fde6df] text-bad' : toast.kind === 'success' ? '!bg-[#e6f4d9] text-good' : ''
          }`}
          onClick={() => setToast(undefined)}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}

function ShopIcon() {
  return (
    <svg width="36" height="36" viewBox="0 0 12 12" shapeRendering="crispEdges" aria-hidden>
      <rect x="1" y="5" width="10" height="6" fill="#fff3dc" />
      <rect x="0" y="3" width="12" height="2" fill="#e0604f" />
      <rect x="2" y="3" width="2" height="2" fill="#fff3dc" />
      <rect x="6" y="3" width="2" height="2" fill="#fff3dc" />
      <rect x="10" y="3" width="2" height="2" fill="#fff3dc" />
      <rect x="2" y="1" width="8" height="2" fill="#5a3b28" />
      <rect x="2" y="6" width="3" height="3" fill="#9fd4ea" />
      <rect x="7" y="7" width="3" height="4" fill="#9c6137" />
      <rect x="1" y="11" width="10" height="1" fill="#5a3b28" />
    </svg>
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
