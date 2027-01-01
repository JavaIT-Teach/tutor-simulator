import { useState } from 'react';
import type { Result, World } from '../engine/types';
import { activeStudents, cash, monthlyPicture, num, roomCostPerMonth, sitesOf, unpaid } from '../engine/core';
import { correctCash, repay, setFrugal, setPrice } from '../engine/cards';
import { showDate } from '../engine/dates';
import { owedLessons } from '../engine/solo';
import { books, type Book } from '../engine/grow';
import { Books } from './Pros';
import { Debts, Papers, Things } from './Office';
import { Money, NumField, Section, Sheet } from './ui';

/** Each place on its own, so a full branch cannot hide an empty one. */
function Branches({ list }: { list: Book[] }) {
  const [open, setOpen] = useState<string>(), top = Math.max(1, ...list.map((b) => Math.abs(b.left))), you = list.reduce((n, b) => n + b.you, 0), sum = list.reduce((n, b) => n + b.left, 0);
  return <Section title="Each place on its own">
    <ul className="list flow">{list.map((b) => <li key={b.name}><button className="rowbtn" aria-expanded={open === b.name} onClick={() => setOpen(open === b.name ? undefined : b.name)}><span>{b.name}<small>{b.students} {b.students === 1 ? 'student' : 'students'}</small></span><b className={b.left < 0 ? 'bad' : 'good'}><Money n={b.left} /></b></button><i className={b.left < 0 ? 'out' : 'in'} style={{ transform: `scaleX(${Math.abs(b.left) / top})` }} />
      {open === b.name && <dl className="lines">{([['Fees', b.fees], ['Teachers', -b.teachers], ['Rent', -b.rent], ['Manager and staff', -b.people], ['Its part of office and tax', -b.office]] as const).filter(([, v]) => v).map(([t, v]) => <div key={t} className="row small"><dt>{t}</dt><dd><Money n={v} /></dd></div>)}</dl>}</li>)}</ul>
    {you > 0 && <p className="muted small">You teach lessons worth <Money n={you} /> a month yourself. With a hired teacher, <b className={sum - you < 0 ? 'bad' : ''}><Money n={sum - you} /></b> would be left.</p>}
  </Section>;
}
export function Business({ w, apply, go, report }: { go: (t: string) => void; report: (r: { world: World; result: Result }) => void; w: World; apply: (w: World) => void }) {
  const m = monthlyPicture(w), b = w.business, owed = unpaid(w);
  const [edit, setEdit] = useState<'price' | 'cash'>(), [n, setN] = useState<number>(), [show, setShow] = useState(5);
  const lines: [string, number][] = ([['Fees from students', m.fees], ['Room hire', -m.room], ['Your team', -m.wages], ['Tax', -m.tax], ['Accountant and printing', -m.office], ['Debts', -m.debts], ['Side work', m.side], ['Salary', m.salary], ['Living costs', -m.living]] as [string, number][]).filter(([, v]) => v);
  const most = Math.max(1, ...lines.map(([, v]) => Math.abs(v)));
  const roomCost = b.lease?.monthly ?? roomCostPerMonth(w), need = Math.max(1, Math.ceil(roomCost / Math.max(1, b.price)));
  const ledger = w.ledger.filter((e) => e.paidOn && !e.void).sort((a, c) => (a.paidOn! < c.paidOn! ? 1 : a.paidOn! > c.paidOn! ? -1 : c.id - a.id));
  const places = w.real || sitesOf(w).length ? books(w) : [];
  const owe = owedLessons(w), mineShare = Math.max(0, Math.min(1, (cash(w) - owe) / Math.max(1, cash(w))));
  const open = (k: 'price' | 'cash') => { setN(k === 'price' ? b.price : Math.max(0, cash(w))); setEdit(k); };
  return (
    <main>
      <h1>Money</h1>
      {(w.staff.length > 0 || activeStudents(w).length >= 15) && <Section title="What to do about money"><Books w={w} go={go} report={report} /></Section>}
      {owe > 0 && <Section title="Whose money is it?">
        <div className="whose" role="img" aria-label={`${Math.round(mineShare * 100)}% of your cash is yours`}><i style={{ transform: `scaleX(${mineShare})` }} /></div>
        <p className="row"><span>Yours</span><b className={cash(w) - owe < 0 ? 'bad' : 'good'}><Money n={cash(w) - owe} /></b></p>
        <p className="row"><span>Lessons you still owe</span><b><Money n={owe} /></b></p>
      </Section>}
      <Papers w={w} apply={apply} />
      <Section title="Price" aside={<button className="link" onClick={() => open('price')}>Change</button>}>
        <p><b><Money n={b.price} /></b> a month</p>
        {roomCost > 0 ? <><div className="seats" role="img" aria-label={`${need} of ${Math.max(need, num(w, 'group.max'))} seats pay for the room`}>{Array.from({ length: Math.max(need, num(w, 'group.max')) }, (_, i) => <i key={i} className={i < need ? 'pay' : ''} />)}</div>
        <p className="muted small">{need} of {Math.max(need, num(w, 'group.max'))} seats pay for the room</p></> : <p className="muted small">No room to pay for. It is all yours, before tax.</p>}
      </Section>
      <Section title="A usual month">
        <ul className="list flow">{lines.map(([k, v]) => <li key={k}><div className="row"><span>{k}</span><Money n={v} /></div><i className={v < 0 ? 'out' : 'in'} style={{ transform: `scaleX(${Math.abs(v) / most})` }} /></li>)}
          <li className="row total"><span>Left over</span><b className={m.net < 0 ? 'bad' : 'good'}><Money n={m.net} /></b></li></ul>
        <label className="row check"><span>Live on a fifth less<small>Home life slowly suffers</small></span><input type="checkbox" checked={w.frugal} onChange={(e) => apply(setFrugal(w, e.target.checked))} /></label>
      </Section>
      {places.length > 1 && <Branches list={places} />}
      <Things w={w} apply={apply} />
      <Debts w={w} apply={apply} />
      {w.loan > 0 && <Section title="Owed to family">
        <p><Money n={w.loan} /></p>
        <div className="actions"><button disabled={cash(w) < 500_000} onClick={() => apply(repay(w, 500_000))}>Pay back <Money n={Math.min(500_000, w.loan)} /></button><button disabled={cash(w) < w.loan} onClick={() => apply(repay(w, w.loan))}>Pay it all back</button></div>
      </Section>}
      {owed.length > 0 && <Section title="Not paid yet"><ul className="list">{owed.map((e) => <li key={e.id} className="row"><span>{e.note}<small>Due {showDate(e.dueOn)}</small></span><Money n={e.amount} /></li>)}</ul></Section>}
      <Section title="Money in and out" aside={<button className="link" onClick={() => open('cash')}>Correct my balance</button>}>
        <ul className="list">{ledger.slice(0, show).map((e) => <li key={e.id} className="row"><span>{e.note}<small>{showDate(e.paidOn!, true)}</small></span><span className={e.amount < 0 ? '' : 'good'}><Money n={e.amount} full /></span></li>)}</ul>
        {ledger.length > show && <button className="quiet" onClick={() => setShow(show + 60)}>Show more</button>}
      </Section>
      {edit && <Sheet title="Change" onClose={() => setEdit(undefined)}>
        <h2>{edit === 'price' ? 'Your price' : 'Your real balance'}</h2>
        <p className="muted">{edit === 'price' ? 'New students pay this. Current students keep the price they agreed.' : 'Type what you really have. The difference is recorded as a correction.'}</p>
        <NumField label="Amount" unit="sum" value={n} onChange={setN} />
        <div className="actions"><button className="primary" disabled={n === undefined || (edit === 'price' && !n)} onClick={() => { apply(edit === 'price' ? setPrice(w, n!) : correctCash(w, n!)); setEdit(undefined); }}>Save</button></div>
      </Sheet>}
    </main>
  );
}
