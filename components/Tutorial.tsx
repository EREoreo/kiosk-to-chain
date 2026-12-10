'use client';

import { useEffect, useState } from 'react';
import { productsForStage } from '@/engine/data';
import type { Action } from '@/engine/engine';
import type { GameState } from '@/engine/types';
import { Btn } from './ui';

export type Tab = 'stock' | 'ops' | 'report' | 'auto' | 'adapt' | 'growth';

interface Step {
  id: string;
  title: string;
  text: string;
  tab?: Tab;
  target: string; // значение data-tut у подсвечиваемого элемента
  check: (s: GameState, tab: Tab) => boolean;
}

const everSupplied = (s: GameState, pid: string) => s.ops.some((o) => o.type === 'supply' && o.status === 'done' && o.lines[0]?.productId === pid);

export const STEPS: Step[] = [
  {
    id: 'order',
    title: 'Закупите товар',
    text: 'Полки пустые — без товара покупатели уходят ни с чем. На вкладке «Склад» нажмите «+10» у воды: поставка спишет 1 000 ₸ из кассы и добавит 10 бутылок на полку.',
    tab: 'stock',
    target: 'order-water',
    check: (s) => s.ops.some((o) => o.type === 'supply' && o.status === 'done'),
  },
  {
    id: 'serve',
    title: 'Обслужите покупателя',
    text: 'Нажмите «Обслужить» (или пробел). Над первым в очереди — что он хочет и сколько. Красный «!» значит, что товара не хватит и покупатель уйдёт.',
    target: 'serve',
    check: (s) => s.ops.some((o) => o.type === 'sale' && o.status === 'done' && o.source === 'player'),
  },
  {
    id: 'assortment',
    title: 'Заполните витрину',
    text: 'Покупатели хотят разное. Закупите чипсы и жвачку, чтобы на каждом стеллаже что-то было — это видно прямо в сцене.',
    tab: 'stock',
    target: 'stock-table',
    check: (s) => productsForStage('kiosk').every((p) => everSupplied(s, p.id)),
  },
  {
    id: 'rule',
    title: 'Автоматизируйте закупку',
    text: 'На вкладке «Автоматизация» создайте правило, например «Вода меньше 5 → заказать 20». Когда остаток упадёт, курьер в оранжевой кепке привезёт товар сам.',
    tab: 'auto',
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
    text: 'Откройте «Отчёт и сверка»: выручка, расходы, результат периода и сверка итогов с журналом операций. Деньги, которые вы забираете себе, учитываются отдельно.',
    tab: 'report',
    target: 'tab-report',
    check: (_s, tab) => tab === 'report',
  },
  {
    id: 'growth',
    title: 'Цель — торговая сеть',
    text: 'На вкладке «Развитие» — условия перехода в магазин и дальше в сеть. Держите полки полными, следите за ценами и не забирайте себе слишком много.',
    tab: 'growth',
    target: 'tab-growth',
    check: (_s, tab) => tab === 'growth',
  },
];

export function useTutorial(state: GameState, tab: Tab, dispatch: (a: Action) => void) {
  const tut = state.tutorial ?? { done: [], skipped: false };
  const current = tut.skipped ? undefined : STEPS.find((st) => !tut.done.includes(st.id));

  // Шаг засчитывается сам, как только условие выполнено
  useEffect(() => {
    if (current && current.check(state, tab)) dispatch({ type: 'tutorialDone', id: current.id });
  }, [current, state, tab, dispatch]);

  // Подсветка нужной кнопки
  useEffect(() => {
    document.querySelectorAll('.tut-target').forEach((el) => el.classList.remove('tut-target'));
    if (!current) return;
    const el = document.querySelector(`[data-tut="${current.target}"]`);
    el?.classList.add('tut-target');
  });

  return { current, tut };
}

export function TutorialCard({
  state,
  current,
  setTab,
  dispatch,
}: {
  state: GameState;
  current: Step | undefined;
  setTab: (t: Tab) => void;
  dispatch: (a: Action) => void;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const tut = state.tutorial ?? { done: [], skipped: false };
  if (tut.skipped) return null;
  const index = current ? STEPS.indexOf(current) : STEPS.length;
  if (!current && tut.done.length >= STEPS.length) {
    return (
      <aside className="pixel-box pop fixed bottom-4 left-3 right-3 z-40 p-4 sm:left-auto sm:right-4 sm:w-[380px]">
        <div className="font-pixel text-[10px] text-gold">ОБУЧЕНИЕ ПРОЙДЕНО!</div>
        <p className="mt-2 text-sm">Теперь развивайте бизнес сами. Подсказки можно вернуть кнопкой «Обучение» в шапке.</p>
        <div className="mt-3">
          <Btn tone="green" className="!text-[8px]" onClick={() => dispatch({ type: 'tutorialSkip' })}>
            Закрыть
          </Btn>
        </div>
      </aside>
    );
  }
  if (!current) return null;
  const show = () => {
    if (current.tab) setTab(current.tab);
    setTimeout(() => document.querySelector(`[data-tut="${current.target}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
  };
  if (collapsed) {
    return (
      <button
        className="pixel-btn fixed bottom-4 right-4 z-40 bg-gold text-white"
        onClick={() => setCollapsed(false)}
        aria-label="Развернуть обучение"
      >
        ? Обучение {index + 1}/{STEPS.length}: {current.title}
      </button>
    );
  }
  return (
    <aside className="pixel-box pop fixed bottom-3 left-2 right-2 z-40 p-3 sm:bottom-4 sm:left-auto sm:right-4 sm:w-[380px] sm:p-4" aria-live="polite">
      <div className="flex items-center justify-between gap-2">
        <span className="font-pixel text-[9px] text-muted">
          ОБУЧЕНИЕ · {index + 1}/{STEPS.length}
        </span>
        <div className="flex items-center gap-1">
          {STEPS.map((st, i) => (
            <span key={st.id} className={`h-2 w-3 ${i < index ? 'bg-good' : i === index ? 'bg-gold' : 'bg-line'}`} />
          ))}
          <button className="ml-2 px-1 font-pixel text-[10px] text-muted hover:text-cream" onClick={() => setCollapsed(true)} aria-label="Свернуть обучение">
            ▼
          </button>
        </div>
      </div>
      <h3 className="mt-2 font-pixel text-[11px] leading-relaxed text-gold">{current.title}</h3>
      <p className="mt-2 text-[13px] leading-relaxed sm:text-sm">{current.text}</p>
      {current.id === 'order' && state.cash < 1000 && (
        <p className="mt-2 text-[13px] font-bold leading-relaxed text-bad">
          В кассе всего {Math.max(0, state.cash).toLocaleString('ru-RU')} ₸ — на 10 бутылок не хватит. Впишите меньшее количество в поле рядом с кнопкой заказа или начните новую игру.
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <Btn tone="gold" className="!text-[8px]" onClick={show}>
          Показать 👆
        </Btn>
        <Btn className="!text-[8px]" onClick={() => dispatch({ type: 'tutorialSkip' })}>
          Пропустить обучение
        </Btn>
      </div>
    </aside>
  );
}
