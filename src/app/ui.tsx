import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { fullMoney, shortMoney, showText, type Currency, type Rate } from '../engine/format';
import type { Cause } from '../engine/types';
import { Icon } from './art';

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
export const Section = ({ title, aside, children }: { title: ReactNode; aside?: ReactNode; children: ReactNode }) => (
  <section className="panel"><header className="row"><h2>{title}</h2>{aside}</header>{children}</section>
);
/** Reasons as bars: right helped, left hurt. */
export function Causes({ list }: { list: Cause[] }) {
  if (!list.length) return null;
  const hi = Math.max(1, ...list.map((c) => Math.abs(c.points ?? 0)));
  return (
    <ul className="causes">
      {list.map((c, i) => <li key={i} className={c.points === undefined ? 'plain' : ''}><span><T>{c.label}</T></span>
        {c.points !== undefined && <i role="img" aria-label={`${c.points > 0 ? 'helped' : 'hurt'} by ${Math.abs(c.points)}`}><b className={c.points < 0 ? 'neg' : 'pos'} style={{ width: `${Math.max(3, Math.abs(c.points) / hi * 50)}%`, animationDelay: `${i * 60}ms` }} /></i>}</li>)}
    </ul>
  );
}
/** The one sentence that matters: the first with a number in it, or simply the first. The rest is one tap away. */
export function Short({ children }: { children: string }) {
  const [all, setAll] = useState(false), parts = children.split(/(?<=[.!?][”"]?)\s+(?=\S)/);
  if (all || parts.length < 2) return <T>{children}</T>;
  return <><T>{parts.find((p) => /\d/.test(p)) ?? parts[0]!}</T> <button className="dotmore" aria-label="Read all" onClick={() => setAll(true)}>•••</button></>;
}
/** A part of a page that stays closed until it is wanted. */
export const Fold = ({ title, aside, open, children }: { title: ReactNode; aside?: ReactNode; open?: boolean; children: ReactNode }) => (
  <details className="panel fold" open={open}><summary><h2>{title}</h2>{aside}</summary>{children}</details>
);
/** What a choice costs, as small pictures. */
export function Tags({ hint }: { hint: string }) {
  const known: [RegExp, string, string][] = [[/^Costs (.+)$/, 'coin', '$1'], [/^Not certain$/, 'maybe', 'May fail'], [/^They may refuse$/, 'maybe', 'May refuse'], [/^Takes time and energy$/, 'bolt', 'Energy'], [/^(\d+) days off$/, 'moon', '$1 days'], [/^Lessons end$/, 'door', 'Lessons end'], [/^No (extra|room) cost$/, 'coin', 'Free']];
  return <span className="tags">{hint.replace(/\. Lessons end/, ' · Lessons end').split(' · ').map((h, i) => { const k = known.find(([r]) => r.test(h)); return <small key={i} className={k ? `t-${k[1]}` : ''}>{k && <Icon name={k[1]} size={16} />}<T>{k ? h.replace(k[0], k[2]) : h}</T></small>; })}</span>;
}
/** Slides up from the thumb. Close it with the handle, a swipe down, a tap outside or Escape. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null), from = useRef<number>(undefined);
  useEffect(() => { ref.current?.showModal(); ref.current?.scrollTo(0, 0); }, []);
  const leave = () => {
    const d = ref.current; if (!d || d.classList.contains('out')) return;
    if (calm()) { d.close(); return; }
    d.classList.add('out'); setTimeout(() => d.close(), 190);
  };
  const drag = (e: React.TouchEvent) => {
    const d = ref.current!, y = e.touches[0]!.clientY;
    if (e.type === 'touchstart') { from.current = d.scrollTop <= 0 || (e.target as Element).closest('.grip') ? y : undefined; return; }
    if (from.current === undefined) return;
    const by = y - from.current;
    if (by <= 0 && !d.style.translate) { from.current = undefined; return; }
    d.style.transition = 'none'; d.style.translate = `0 ${Math.max(0, by)}px`;
  };
  const drop = () => {
    const d = ref.current!, by = parseFloat(d.style.translate.split(' ')[1] ?? '0'); from.current = undefined;
    if (!d.style.translate) return;
    d.style.transition = '';
    if (by > 110) leave(); else d.style.translate = '';
  };
  return (
    <dialog ref={ref} className="sheet" aria-label={title} onClose={onClose} onCancel={(e) => { if (e.target === ref.current) { e.preventDefault(); leave(); } }} onClick={(e) => { if (e.target === ref.current) leave(); }} onTouchStart={drag} onTouchMove={drag} onTouchEnd={drop} onTouchCancel={drop}>
      <button className="grip" aria-label="Close" onClick={leave}><i /></button>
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
/** Hours, where half an hour counts. */
export function HoursField({ label, value, onChange }: { label: string; value: number | undefined; onChange: (n: number | undefined) => void }) {
  const [text, setText] = useState(value === undefined ? '' : String(value));
  return <label className="field"><span>{label}</span><span className="input"><input inputMode="decimal" autoComplete="off" value={text}
    onChange={(e) => { const t = e.target.value.replace(',', '.').replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1').slice(0, 5); setText(t); onChange(Number(t) || undefined); }} /><em>hours</em></span></label>;
}
/** An amount typed in the money you look at. It is always kept in sum. */
export function AmountField({ label, value, onChange }: { label: string; value: number | undefined; onChange: (n: number | undefined) => void }) {
  const { cur, rate } = useContext(Cur), usd = cur === 'USD', [n, setN] = useState(value === undefined ? undefined : usd ? Math.round(value / rate.uzsPerUsd) : value);
  return <NumField label={label} unit={usd ? '$' : 'sum'} value={n} onChange={(x) => { setN(x); onChange(x === undefined ? undefined : usd ? Math.round(x * rate.uzsPerUsd / 1000) * 1000 : x); }} />;
}
export function Pick<V extends string | number>({ label, note, value, options, onChange }: { label: string; note?: string; value: V | undefined; options: [V, string][]; onChange: (v: V) => void }) {
  return (
    <fieldset className="field"><legend>{label}</legend>
      <div className="picks">{options.map(([v, t]) => <button type="button" key={v} aria-pressed={v === value} onClick={() => onChange(v)}>{t}</button>)}</div>
      {note && <small>{note}</small>}
    </fieldset>
  );
}
export function Stepper({ label, value, min = 0, max, step = 1, unit = 'h', onChange }: { step?: number; label: string; unit?: string; value: number; min?: number; max: number; onChange: (n: number) => void }) {
  return (
    <div className="row stepper"><span>{label}</span>
      <span><button aria-label={`Less ${label}`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - step))}>−</button><b className="num">{value} {unit}</b><button aria-label={`More ${label}`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))}>+</button></span>
    </div>
  );
}
