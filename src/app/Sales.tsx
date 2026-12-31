import type { Staff, World } from '../engine/types';
import { branches, districtName, num, siteOf } from '../engine/core';
import { focusOf, hoursOf, weekOf, moveRep, repPlace, salesView, setFocus, type Focus } from '../engine/sales';
import { hireBlock } from '../engine/staff';
import { setAssumption } from '../engine/cards';
import { Figure } from './art';
import { Section, Stepper } from './ui';

const FOCUS: [Focus, string][] = [['find', 'Find new'], ['both', 'Both'], ['keep', 'Keep']];
/** The sales department: who looks after how many students, and which branch has nobody. */
export function Sales({ w, apply, pick, hire }: { w: World; apply: (w: World) => void; pick: (id: number) => void; hire: (role: 'assistant' | 'sales', at?: number) => void }) {
  const v = salesView(w); if (!v.people.length) return null;
  const no = hireBlock(w, 'assistant');
  const open = [v.teacher > 0 && `${v.teacher} want another teacher`, v.branch > 0 && `${v.branch} live far from their branch`].filter(Boolean);
  return <Section title="Sales department">
    {v.head ? <button className="rowbtn" onClick={() => pick(v.head!.id)}><Figure id={v.head.id} face={v.head.face} size={48} /><span className="grow">{v.head.name}<small>Head of sales, decides how many students each rep takes</small></span><i aria-hidden>›</i></button>
      : <button className="rowbtn" disabled={!!hireBlock(w, 'sales')} onClick={() => hire('sales')}><span>No head of sales<small>{hireBlock(w, 'sales') ?? 'Hire one to lead the account reps'}</small></span><b className="small">Hire</b></button>}
    {v.lonely.map((at) => <div key={at ?? 0} className="row"><span className="bad">{districtName(siteOf(w, at).base)} has no account rep{no && <small className="block muted">{no}</small>}</span><button disabled={!!no} onClick={() => hire('assistant', at)}>Hire</button></div>)}
    <ul className="list loads">{[...v.people].sort((a, b) => b.n / b.most - a.n / a.most).slice(0, 12).map((x) => { const over = x.n > x.most; return <li key={x.s.id}><button className="rowbtn" onClick={() => pick(x.s.id)}><Figure id={x.s.id} face={x.s.face} size={48} /><span className="grow">{x.s.name}<small>{x.town}</small><i className={`near${over ? ' over' : ''}`} aria-hidden><b style={{ transform: `scaleX(${Math.min(1, x.n / x.most)})` }} /></i></span><b className={`small num ${over ? 'bad' : ''}`}>{x.n} of {x.most}</b></button></li>; })}</ul>
    {!v.head && <Stepper label="Students for one rep" unit="" value={num(w, 'sales.load')} min={20} max={150} step={10} onChange={(n) => apply(setAssumption(w, 'sales.load', n))} />}
    <h3>Last week, all reps</h3><Hours t={v.time} of={v.people.reduce((n, x) => n + hoursOf(w, x.s), 0)} />
    <h3>Free hours go to</h3><div className="picks">{FOCUS.map(([k, t]) => <button key={k} aria-pressed={focusOf(w) === k} onClick={() => apply(setFocus(w, k))}>{t}</button>)}</div>
    <p className="muted small">{v.cold > 0 ? `${v.cold} cold contacts to call. ` : ''}{open.length ? `${open.join(', ')}. They look for a place.` : ''}</p>
  </Section>;
}
const h = (m: number) => `${Math.round(m / 60)} h`;
/** Where the hours of last week went: one bar, and the same in words. */
function Hours({ t, of }: { t: { care: number; tasks: number; find: number }; of: number }) {
  const all: [string, string, number][] = [['care', 'Students', t.care], ['tasks', 'Problems', t.tasks], ['find', 'Finding new', t.find]], sum = t.care + t.tasks + t.find, most = Math.max(of, sum, 1);
  return <div className="hours"><div className="hoursbar" aria-hidden>{all.map(([k, , n]) => <i key={k} className={k} style={{ width: `${n / most * 100}%` }} />)}</div>
    <dl className="stats">{all.map(([k, l, n]) => <div key={k}><dt><i className={k} aria-hidden />{l}</dt><dd className="num">{h(n)}</dd></div>)}</dl>
    {sum > of * 1.02 && <p className="bad small">Overtime: {h(sum - of)}</p>}</div>;
}
/** The branch one representative works in. */
export function RepBranch({ w, p, apply }: { w: World; p: Staff; apply: (w: World) => void }) {
  const all = branches(w), x = salesView(w).people.find((k) => k.s.id === p.id); if (!x) return null;
  return <><p><b>{x.n} of {x.most} students</b>, {x.town}.{x.n > x.most && <b className="bad"> Too many.</b>}</p>
    <h3>{p.week ? 'Last week' : 'This week'}, {h(hoursOf(w, p))} contract</h3><Hours t={weekOf(w, p)} of={hoursOf(w, p)} />
    {all.length > 1 && <div className="actions">{all.filter((at) => at !== repPlace(w, p)).map((at) => <button key={at ?? 0} onClick={() => apply(moveRep(w, p.id, at))}>Move to {districtName(siteOf(w, at).base)}</button>)}</div>}</>;
}
