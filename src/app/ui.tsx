import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { fullMoney, shortMoney, showText, type Currency, type Rate } from '../engine/format';
import type { Cause } from '../engine/types';

export const Cur = createContext<{ cur: Currency; rate: Rate }>({ cur: 'UZS', rate: { uzsPerUsd: 1, date: '' } });
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A number that glides to its new value. */
function useGlide(to: number) {
  const [v, setV] = useState(to);
  const at = useRef(to);
  useEffect(() => {
    if (calm() || at.current === to) { at.current = to; setV(to); return; }
    const from = at.current, t0 = performance.now();
    let id = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 450);
      at.current = from + (to - from) * (1 - (1 - k) ** 3);
      setV(at.current);
      if (k < 1) id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [to]);
  return v;
}
export function Money({ n, full, glide }: { n: number; full?: boolean; glide?: boolean }) {
  const { cur, rate } = useContext(Cur);
  const v = useGlide(n);
  const x = glide ? v : n;
  if (full) return <span className="num">{fullMoney(x, cur, rate)}</span>;
  return <span className="num">{shortMoney(x, cur, rate)}{cur === 'UZS' && <small> sum</small>}</span>;
}
/** Text that may hold marked amounts. */
export function T({ children }: { children: string }) {
  const { cur, rate } = useContext(Cur);
  return <>{showText(children, cur, rate)}</>;
}
export function Meter({ label, value, word }: { label: string; value: number; word: string }) {
  return (
    <div className="meter">
      <div className="row"><span>{label}</span><b>{word}</b></div>
      <div className="track" role="img" aria-label={`${label}: ${Math.round(value)} out of 100`}><i className={value < 35 ? 'low' : value < 55 ? 'mid' : ''} style={{ transform: `scaleX(${value / 100})` }} /></div>
    </div>
  );
}
export const Section = ({ title, aside, children }: { title: ReactNode; aside?: ReactNode; children: ReactNode }) => (
  <section><header className="row"><h2>{title}</h2>{aside}</header>{children}</section>
);
export function Causes({ list }: { list: Cause[] }) {
  if (!list.length) return null;
  return (
    <ul className="causes">
      {list.map((c, i) => <li key={i} className="row"><span><T>{c.label}</T></span>{c.points !== undefined && <b className={c.points < 0 ? 'bad' : 'good'}>{c.points > 0 ? '+' : c.points < 0 ? '−' : ''}{Math.abs(c.points)}</b>}</li>)}
    </ul>
  );
}
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); ref.current?.scrollTo(0, 0); }, []);
  return (
    <dialog ref={ref} className="sheet" aria-label={title} onClose={onClose} onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}>
      <div className="sheet-in">{children}</div>
    </dialog>
  );
}
/** Whole-number field that groups thousands while you type. */
export function NumField({ label, note, value, onChange, unit }: { label: string; note?: string; value: number | undefined; onChange: (n: number | undefined) => void; unit?: string }) {
  return (
    <label className="field"><span>{label}</span>
      <span className="input"><input inputMode="numeric" autoComplete="off" value={value === undefined ? '' : String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')}
        onChange={(e) => { const d = e.target.value.replace(/\D/g, '').slice(0, 12); onChange(d ? Number(d) : undefined); }} />{unit && <em>{unit}</em>}</span>
      {note && <small>{note}</small>}
    </label>
  );
}
export function Pick<V extends string | number>({ label, note, value, options, onChange }: { label: string; note?: string; value: V | undefined; options: [V, string][]; onChange: (v: V) => void }) {
  return (
    <fieldset className="field"><legend>{label}</legend>
      <div className="picks">{options.map(([v, t]) => <button type="button" key={v} aria-pressed={v === value} onClick={() => onChange(v)}>{t}</button>)}</div>
      {note && <small>{note}</small>}
    </fieldset>
  );
}
export function Stepper({ label, value, min = 0, max, onChange }: { label: string; value: number; min?: number; max: number; onChange: (n: number) => void }) {
  return (
    <div className="row stepper"><span>{label}</span>
      <span><button aria-label={`Less ${label}`} disabled={value <= min} onClick={() => onChange(value - 1)}>−</button><b className="num">{value} h</b><button aria-label={`More ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)}>+</button></span>
    </div>
  );
}
