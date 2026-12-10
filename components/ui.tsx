'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { productById } from '@/engine/data';
import type { OpSource, OpType } from '@/engine/types';

export const TYPE_LABEL: Record<OpType, string> = {
  start: 'Старт',
  supply: 'Поставка',
  sale: 'Продажа',
  rent: 'Аренда',
  withdraw: 'Владелец забрал',
  upgrade: 'Переход этапа',
  open_store: 'Открытие точки',
  price: 'Смена цены',
};

export const SOURCE_LABEL: Record<OpSource, string> = {
  player: 'Игрок',
  auto: 'Автоправило',
  generator: 'Генератор',
  system: 'Система',
};

export function Panel({ title, right, children, className = '' }: { title?: ReactNode; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`pixel-box p-3 sm:p-4 ${className}`}>
      {(title || right) && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          {title && <h2 className="font-pixel text-[10px] leading-relaxed text-gold sm:text-xs">{title}</h2>}
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

type BtnTone = 'gold' | 'green' | 'red' | 'blue' | 'gray' | 'orange';
const TONES: Record<BtnTone, string> = {
  gold: 'bg-gold text-ink',
  green: 'bg-good text-ink',
  red: 'bg-bad text-white',
  blue: 'bg-sky text-ink',
  gray: 'bg-line text-cream',
  orange: 'bg-auto text-ink',
};

export function Btn({
  tone = 'gray',
  className = '',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { tone?: BtnTone }) {
  return <button type="button" {...props} className={`pixel-btn ${TONES[tone]} ${className}`} />;
}

export function Swatch({ productId, size = 10 }: { productId: string; size?: number }) {
  const p = productById(productId);
  return (
    <span
      className="inline-block shrink-0 align-middle"
      style={{ width: size, height: size, background: p.color, boxShadow: '0 0 0 1px #000' }}
    />
  );
}

export function ProductName({ productId }: { productId: string }) {
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <Swatch productId={productId} />
      {productById(productId).name}
    </span>
  );
}

export function Money({ value, signed = false, className = '' }: { value: number; signed?: boolean; className?: string }) {
  const color = !signed || value === 0 ? '' : value > 0 ? 'text-good' : 'text-bad';
  const sign = value < 0 ? '−' : signed && value > 0 ? '+' : '';
  return (
    <span className={`num ${color} ${className}`}>
      {sign}
      {Math.abs(Math.round(value)).toLocaleString('ru-RU')} ₸
    </span>
  );
}

/** Числовое поле, которое применяет значение по Enter или при потере фокуса. */
export function NumberField({
  value,
  onCommit,
  min = 0,
  className = '',
  ariaLabel,
}: {
  value: number;
  onCommit: (v: number) => void;
  min?: number;
  className?: string;
  ariaLabel?: string;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const commit = () => {
    const v = Number(text.replace(/\s/g, ''));
    if (Number.isFinite(v) && v >= min && v !== value) onCommit(v);
    else setText(String(value));
  };
  return (
    <input
      aria-label={ariaLabel}
      inputMode="numeric"
      className={`pixel-input w-20 ${className}`}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
      }}
    />
  );
}

export function Select<T extends string>({
  value,
  onChange,
  options,
  className = '',
  ariaLabel,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <select aria-label={ariaLabel} className={`pixel-input ${className}`} value={value} onChange={(e) => onChange(e.target.value as T)}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function Bar({ value, max, color = 'var(--color-good)' }: { value: number; max: number; color?: string }) {
  const pct = Math.max(0, Math.min(100, max > 0 ? (value / max) * 100 : 0));
  return (
    <div className="h-3 w-full bg-ink" style={{ boxShadow: 'inset 0 0 0 2px var(--color-line)' }}>
      <div className="h-full" style={{ width: `${pct}%`, background: color }} />
    </div>
  );
}

export function Hint({ children }: { children: ReactNode }) {
  return <p className="text-[13px] leading-relaxed text-muted">{children}</p>;
}
