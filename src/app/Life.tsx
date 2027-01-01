import { useState } from 'react';
import type { Good, LifeItem, World } from '../engine/types';
import { everyday, lifeHours, livingNow } from '../engine/core';
import { showDate } from '../engine/dates';
import { IDEAS, buyBlock, buyOnce, dropLife, giveBack, lifeOk, nextPay, saveLife, setLiving, type LifeDraft } from '../engine/life';
import { AmountField, HoursField, Money, Pick, Section, Sheet } from './ui';

type Props = { w: World; apply: (w: World) => void };
const GOOD: [Good, string][] = [['health', 'Health'], ['energy', 'Energy'], ['family', 'Home'], ['none', 'Nothing special']];
const word = (g: Good) => GOOD.find(([k]) => k === g)![1];

/** Add, change or remove one thing. */
function Edit({ w, apply, item, close }: Props & { item?: LifeItem; close: () => void }) {
  const [d, setD] = useState<Partial<LifeDraft>>(item ?? { name: '', hours: 0, good: 'none' }), [kind, setKind] = useState<'month' | 'once'>('month'), [n, setN] = useState(0);
  const set = (p: Partial<LifeDraft>) => setD((x) => ({ ...x, ...p })), once = !item && kind === 'once', full = { ...d, hours: once ? 0 : d.hours ?? 0 }, ok = lifeOk(full), no = once && ok ? buyBlock(w, full) : undefined;
  return <Sheet title={item ? 'Change it' : 'Add to your life'} onClose={close}>
    <h2>{item ? item.name : 'Add to your life'}</h2>
    {!item && <div className="picks" role="group" aria-label="Ideas">{IDEAS.map((i) => <button key={i.name} aria-pressed={d.name === i.name} onClick={() => { setD({ name: i.name, cost: i.cost, hours: i.hours, good: i.good }); setKind(i.monthly ? 'month' : 'once'); setN(n + 1); }}>{i.name}</button>)}</div>}
    {!item && <p className="muted small">Prices here are guesses. Type your own.</p>}
    <label className="field"><span>Name</span><span className="input"><input value={d.name ?? ''} maxLength={30} autoComplete="off" onChange={(e) => set({ name: e.target.value })} /></span></label>
    {!item && <Pick label="How often?" value={kind} options={[['month', 'Every month'], ['once', 'Once, today']]} onChange={setKind} />}
    <div key={n}><AmountField label={once ? 'Price' : 'Price a month'} value={d.cost} onChange={(cost) => set({ cost })} />
      {!once && <HoursField label="Hours a week it takes" value={d.hours} onChange={(hours) => set({ hours: hours ?? 0 })} />}</div>
    <Pick label="Good for" value={d.good} options={GOOD} onChange={(good) => set({ good })} />
    {!once && <label className="row check"><span>Already in my living costs<small>Then the money is not counted twice</small></span><input type="checkbox" checked={!!d.inside} onChange={(e) => set({ inside: e.target.checked })} /></label>}
    <div className="actions"><button className="primary" disabled={!ok || !!no} onClick={() => { if (ok) apply(once ? buyOnce(w, full) : saveLife(w, full, item?.id)); close(); }}>{no ?? (item ? 'Save' : once ? 'Buy it' : 'Add it')}</button>
      {item && <button className="danger" onClick={() => { apply(dropLife(w, item.id)); close(); }}>Remove</button>}</div>
  </Sheet>;
}
function Everyday({ w, apply, close }: Props & { close: () => void }) {
  const real = Math.round(everyday(w) / (w.frugal ? 0.8 : 1)), [n, setN] = useState<number | undefined>(real);
  return <Sheet title="Everyday living" onClose={close}><h2>Everyday living</h2><p className="muted small">Rent, food, transport, family.</p>
    <AmountField label="A month, in today’s prices" value={real} onChange={setN} />
    <div className="actions"><button className="primary" disabled={!n} onClick={() => { if (n !== real) apply(setLiving(w, n!)); close(); }}>Save</button></div></Sheet>;
}

export function Life({ w, apply }: Props) {
  const [open, setOpen] = useState<'new' | 'living' | number>(), list = w.life ?? [], item = list.find((x) => x.id === open), close = () => setOpen(undefined), hours = lifeHours(w);
  return <Section title="Your life" aside={<button className="link" onClick={() => setOpen('new')}>Add</button>}>
    <ul className="list">
      <li><button className="rowbtn" onClick={() => setOpen('living')}><span>Everyday living<small>{w.frugal ? 'A fifth less for now' : 'Rent, food, transport, family'}</small></span><b><Money n={everyday(w)} /></b></button></li>
      {list.map((x) => <li key={x.id}><button className="rowbtn" onClick={() => setOpen(x.id)}><span>{x.name}<small>{[x.good !== 'none' && word(x.good), x.hours > 0 && `${x.hours} h a week`, x.inside ? 'in living costs' : `next ${showDate(nextPay(w, x))}`].filter(Boolean).join(', ')}</small></span><b className={x.inside ? 'muted' : ''}><Money n={x.cost} /></b></button></li>)}
      {list.length > 0 && <li className="row total"><span>A month{hours > 0 && `, ${hours} h a week`}</span><b><Money n={livingNow(w)} /></b></li>}
    </ul>
    {!!w.bought?.length && <><h3>Bought</h3><ul className="list">{w.bought.slice(0, 5).map((b) => <li key={b.id} className="row"><span>{b.name}<small>{showDate(b.on, true)}</small></span><span><Money n={b.cost} />{b.on === w.date && <> <button className="link" onClick={() => apply(giveBack(w, b.id))}>Return</button></>}</span></li>)}</ul></>}
    {open === 'new' && <Edit w={w} apply={apply} close={close} />}
    {item && <Edit key={item.id} w={w} apply={apply} item={item} close={close} />}
    {open === 'living' && <Everyday w={w} apply={apply} close={close} />}
  </Section>;
}
