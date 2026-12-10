'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { productById, productsForStage } from '@/engine/data';
import type { Action } from '@/engine/engine';
import type { GameState } from '@/engine/types';
import { Btn } from './ui';

export type Tab = 'stock' | 'ops' | 'report' | 'auto' | 'adapt' | 'growth';

type Dyn = string | ((s: GameState) => string);

interface Step {
  id: string;
  title: string;
  text: Dyn;
  /** Вкладка, которую нужно открыть, чтобы цель была на экране. */
  openTab?: Tab;
  target: Dyn; // значение data-tut у подсвечиваемого элемента
  check: (s: GameState, tab: Tab) => boolean;
}

const resolve = (v: Dyn, s: GameState) => (typeof v === 'function' ? v(s) : v);
/** Что хочет первый покупатель в очереди (для подсказок). */
const headWant = (s: GameState) => {
  const c = s.queue.find((x) => x.storeId === s.stores[0].id);
  return c ? productById(c.productId) : productById('water');
};

const everSupplied = (s: GameState, pid: string) => s.ops.some((o) => o.type === 'supply' && o.status === 'done' && o.lines[0]?.productId === pid);

export const STEPS: Step[] = [
  {
    id: 'order',
    title: 'Закупите товар',
    text: (s) => {
      const p = headWant(s);
      return `Полки пустые — без товара покупатели уходят ни с чем. Первый в очереди хочет «${p.name}». Нажмите «+10» у этого товара: поставка спишет ${(p.buyPrice * 10).toLocaleString('ru-RU')} ₸ из кассы, а курьер занесёт товар.`;
    },
    openTab: 'stock',
    target: (s) => `order-${headWant(s).id}`,
    check: (s) => s.ops.some((o) => o.type === 'supply' && o.status === 'done'),
  },
  {
    id: 'serve',
    title: 'Обслужите покупателя',
    text: 'Над первым в очереди видно, что он хочет и сколько. Красный «!» — товара не хватит, и покупатель уйдёт. Нажмите «Обслужить» (или пробел).',
    target: 'serve',
    check: (s) => s.ops.some((o) => o.type === 'sale' && o.status === 'done' && o.source === 'player'),
  },
  {
    id: 'assortment',
    title: 'Заполните витрину',
    text: (s) => {
      const missing = productsForStage('kiosk').filter((p) => !everSupplied(s, p.id)).map((p) => `«${p.name}»`);
      return `Покупатели хотят разное. Закупите ещё ${missing.join(' и ') || 'остальные товары'}, чтобы на каждой полке что-то было — товар появится прямо в окошке ларька.`;
    },
    openTab: 'stock',
    target: 'stock-table',
    check: (s) => productsForStage('kiosk').every((p) => everSupplied(s, p.id)),
  },
  {
    id: 'rule',
    title: 'Автоматизируйте закупку',
    text: 'Создайте правило: «если воды меньше 5 → заказать 20». Когда остаток упадёт, курьер в оранжевой кепке привезёт товар сам. Нажмите «Добавить».',
    openTab: 'auto',
    target: 'add-rule',
    check: (s) => s.rules.length > 0,
  },
  {
    id: 'endday',
    title: 'Закройте день',
    text: 'Оставшиеся покупатели обслужатся автоматически, спишется аренда, а спрос пересчитается по тому, что продавалось.',
    target: 'end-day',
    check: (s) => s.ops.some((o) => o.type === 'rent'),
  },
  {
    id: 'report',
    title: 'Проверьте деньги',
    text: 'Откройте вкладку «Отчёт и сверка»: выручка, расходы, результат периода и сверка итогов с журналом. Деньги, которые вы забираете себе, учитываются отдельно.',
    target: 'tab-report',
    check: (_s, tab) => tab === 'report',
  },
  {
    id: 'growth',
    title: 'Цель — торговая сеть',
    text: 'Во вкладке «Развитие» — условия перехода в магазин и дальше в сеть. Держите полки полными, следите за ценами и не забирайте себе слишком много.',
    target: 'tab-growth',
    check: (_s, tab) => tab === 'growth',
  },
];

export function useTutorial(state: GameState, tab: Tab, setTab: (t: Tab) => void, dispatch: (a: Action) => void) {
  const tut = state.tutorial ?? { done: [], skipped: false };
  const current = tut.skipped ? undefined : STEPS.find((st) => !tut.done.includes(st.id));
  const finished = !tut.skipped && !current;

  // Шаг засчитывается сам, как только условие выполнено
  useEffect(() => {
    if (current && current.check(state, tab)) dispatch({ type: 'tutorialDone', id: current.id });
  }, [current, state, tab, dispatch]);

  // При смене шага открываем нужную вкладку и прокручиваем к цели
  const stepId = current?.id;
  useEffect(() => {
    if (!current) return;
    if (current.openTab) setTab(current.openTab);
    const target = resolve(current.target, state);
    const t = setTimeout(() => {
      document.querySelector(`[data-tut="${target}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepId]);

  return {
    current: current ? { ...current, text: resolve(current.text, state), target: resolve(current.target, state) } : undefined,
    finished,
  };
}

export type ResolvedStep = Omit<Step, 'text' | 'target'> & { text: string; target: string };

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

const PAD = 8;

/** Следим за положением цели каждый кадр: страница прокручивается, вкладки переключаются. */
function useTargetRect(target: string | undefined, active: boolean) {
  const [rect, setRect] = useState<Rect | null>(null);
  const last = useRef('');
  useLayoutEffect(() => {
    if (!active || !target) {
      setRect(null);
      last.current = '';
      return;
    }
    let raf = 0;
    const loop = () => {
      const el = document.querySelector(`[data-tut="${target}"]`) as HTMLElement | null;
      let next: Rect | null = null;
      if (el && el.offsetParent !== null) {
        const r = el.getBoundingClientRect();
        next = { top: r.top - PAD, left: r.left - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2 };
      }
      const key = next ? `${Math.round(next.top)}:${Math.round(next.left)}:${Math.round(next.width)}:${Math.round(next.height)}` : 'none';
      if (key !== last.current) {
        last.current = key;
        setRect(next);
      }
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [target, active]);
  return rect;
}

export function TutorialOverlay({
  current,
  finished,
  state,
  dispatch,
}: {
  current: ResolvedStep | undefined;
  finished: boolean;
  state: GameState;
  dispatch: (a: Action) => void;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const rect = useTargetRect(current?.target, !!current && !collapsed);
  const [vp, setVp] = useState({ w: 1200, h: 800 });
  useEffect(() => {
    const on = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    on();
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);

  if (finished) {
    return (
      <div className="fixed inset-0 z-[60] grid place-items-center bg-[rgba(12,8,4,0.72)] p-4">
        <div className="pixel-box pop w-full max-w-sm p-5 text-center">
          <div className="font-pixel text-xs leading-relaxed text-gold">ОБУЧЕНИЕ ПРОЙДЕНО!</div>
          <p className="mt-3 text-sm leading-relaxed">Теперь развивайте бизнес сами: держите полки полными, настраивайте правила и копите на магазин. Подсказки можно вернуть кнопкой «? Обучение» в шапке.</p>
          <Btn tone="green" className="mt-4" onClick={() => dispatch({ type: 'tutorialSkip' })}>
            Играть ▶
          </Btn>
        </div>
      </div>
    );
  }
  if (!current) return null;
  const index = STEPS.findIndex((s) => s.id === current.id);

  if (collapsed) {
    return (
      <button className="pixel-btn fixed bottom-4 right-4 z-[60] max-w-[90vw] truncate bg-gold text-white" onClick={() => setCollapsed(false)} aria-label="Продолжить обучение">
        ? Обучение {index + 1}/{STEPS.length}: {current.title}
      </button>
    );
  }

  // Карточка: под целью, если там есть место, иначе над ней; на телефоне — у края экрана
  const cardW = Math.min(380, vp.w - 24);
  const cardH = 230;
  let cardStyle: React.CSSProperties;
  let arrow: { x: number; y: number; up: boolean } | null = null;
  if (rect) {
    const below = rect.top + rect.height + 16;
    const above = rect.top - cardH - 16;
    const top = below + cardH < vp.h ? below : above > 8 ? above : Math.max(8, vp.h - cardH - 12);
    const left = Math.min(Math.max(12, rect.left + rect.width / 2 - cardW / 2), vp.w - cardW - 12);
    cardStyle = { top, left, width: cardW };
    const ax = Math.min(Math.max(rect.left + rect.width / 2, 24), vp.w - 24);
    arrow = top > rect.top ? { x: ax, y: rect.top + rect.height + 2, up: true } : { x: ax, y: rect.top - 26, up: false };
  } else {
    cardStyle = { top: Math.max(12, vp.h / 2 - cardH / 2), left: Math.max(12, vp.w / 2 - cardW / 2), width: cardW };
  }

  const r = rect;
  return (
    <>
      {/* затемнение с «дыркой» вокруг цели */}
      {r ? (
        <div
          className="pointer-events-none fixed z-[59] rounded-md transition-all duration-200"
          style={{
            top: r.top,
            left: r.left,
            width: r.width,
            height: r.height,
            boxShadow: '0 0 0 9999px rgba(12,8,4,0.72), 0 0 0 4px #ffd75e, 0 0 24px 8px rgba(255,215,94,0.55)',
          }}
        />
      ) : (
        <div className="fixed inset-0 z-[59] bg-[rgba(12,8,4,0.72)]" />
      )}
      {/* блокируем клики мимо цели */}
      {r && (
        <>
          <div className="fixed left-0 right-0 top-0 z-[59]" style={{ height: Math.max(0, r.top) }} />
          <div className="fixed bottom-0 left-0 right-0 z-[59]" style={{ top: r.top + r.height }} />
          <div className="fixed left-0 z-[59]" style={{ top: r.top, height: r.height, width: Math.max(0, r.left) }} />
          <div className="fixed right-0 z-[59]" style={{ top: r.top, height: r.height, left: r.left + r.width }} />
        </>
      )}
      {arrow && (
        <div className="pointer-events-none fixed z-[61] -translate-x-1/2 animate-bounce font-pixel text-xl text-[#ffd75e] drop-shadow-[2px_2px_0_#3b2a20]" style={{ left: arrow.x, top: arrow.y }}>
          {arrow.up ? '▲' : '▼'}
        </div>
      )}
      <aside className="pixel-box pop fixed z-[61] p-4" style={cardStyle} aria-live="polite" role="dialog" aria-label="Обучение" data-target={current.target}>
        <div className="flex items-center justify-between gap-2">
          <span className="font-pixel text-[9px] text-muted">
            ОБУЧЕНИЕ · {index + 1}/{STEPS.length}
          </span>
          <div className="flex items-center gap-1">
            {STEPS.map((st, i) => (
              <span key={st.id} className={`h-2 w-3 rounded-sm ${i < index ? 'bg-good' : i === index ? 'bg-gold' : 'bg-line'}`} />
            ))}
          </div>
        </div>
        <h3 className="mt-2 font-pixel text-[11px] leading-relaxed text-gold">{current.title}</h3>
        <p className="mt-2 text-[13px] leading-relaxed sm:text-sm">{current.text}</p>
        {current.id === 'order' && state.cash < headWant(state).buyPrice * 10 && (
          <p className="mt-2 text-[13px] font-bold leading-relaxed text-bad">
            В кассе всего {Math.max(0, state.cash).toLocaleString('ru-RU')} ₸ — на 10 штук не хватит. Пропустите обучение и закажите меньше или начните новую игру.
          </p>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <Btn className="!text-[8px]" onClick={() => setCollapsed(true)}>
            Свернуть
          </Btn>
          <Btn className="!text-[8px]" onClick={() => dispatch({ type: 'tutorialSkip' })}>
            Пропустить обучение
          </Btn>
        </div>
      </aside>
    </>
  );
}
