import { useState } from 'react';
import type { World } from '../engine/types';
import { canTeach, cash, monthlyPicture, num, roomCostPerMonth, unpaid } from '../engine/core';
import { correctCash, register, repay, setFrugal, setPrice } from '../engine/cards';
import { showDate } from '../engine/dates';
import { Money, NumField, Section, Sheet } from './ui';

export function Business({ w, apply }: { w: World; apply: (w: World) => void }) {
  const m = monthlyPicture(w), b = w.business, owed = unpaid(w);
  const [edit, setEdit] = useState<'price' | 'cash'>(), [n, setN] = useState<number>(), [show, setShow] = useState(30);
  const lines: [string, number][] = ([['Fees from students', m.fees], ['Room hire', -m.room], ['Your team', -m.wages], ['Tax', -m.tax], ['Side work', m.side], ['Salary', m.salary], ['Living costs', -m.living]] as [string, number][]).filter(([, v]) => v);
  const most = Math.max(1, ...lines.map(([, v]) => Math.abs(v)));
  const roomCost = b.lease?.monthly ?? roomCostPerMonth(w), need = Math.max(1, Math.ceil(roomCost / Math.max(1, b.price)));
  const ledger = w.ledger.filter((e) => e.paidOn && !e.void).sort((a, c) => (a.paidOn! < c.paidOn! ? 1 : a.paidOn! > c.paidOn! ? -1 : c.id - a.id));
  const open = (k: 'price' | 'cash') => { setN(k === 'price' ? b.price : Math.max(0, cash(w))); setEdit(k); };
  return (
    <main>
      <h1>Money</h1>
      <Section title="Registration">
        {b.registeredOn ? <p>Sole trader since {showDate(b.registeredOn, true)}. Taxes go out on day {num(w, 'tax.dueDay')} of each month.</p>
          : b.registerDoneOn ? <p>In progress. Ready on {showDate(b.registerDoneOn)}.</p>
            : <><p>You need this before anyone can pay you for lessons. It costs <Money n={num(w, 'reg.fee')} /> and takes about {num(w, 'reg.days')} days. After that, social tax of <Money n={num(w, 'tax.baseUnit') * num(w, 'tax.socialUnits')} /> is due every month, even with no students.</p>
              {!canTeach(w) && <p className="muted small">Your contract does not let you teach privately yet, so there may be no hurry.</p>}
              <button onClick={() => apply(register(w))}>Register as a sole trader</button></>}
      </Section>
      <Section title="Price" aside={<button className="link" onClick={() => open('price')}>Change</button>}>
        <p><b><Money n={b.price} /></b> a month for one student.</p>
        <div className="seats" role="img" aria-label={`${need} of ${Math.max(need, num(w, 'group.max'))} seats pay for the room`}>{Array.from({ length: Math.max(need, num(w, 'group.max')) }, (_, i) => <i key={i} className={i < need ? 'pay' : ''} />)}</div>
        <p className="muted small">{need} {need === 1 ? 'student pays' : 'students pay'} for {b.lease ? 'your room' : 'one group’s room'} (<Money n={roomCost} /> a month). The rest is yours.</p>
      </Section>
      <Section title="A usual month">
        <ul className="list flow">{lines.map(([k, v]) => <li key={k}><div className="row"><span>{k}</span><Money n={v} /></div><i className={v < 0 ? 'out' : 'in'} style={{ transform: `scaleX(${Math.abs(v) / most})` }} /></li>)}
          <li className="row total"><span>Left over</span><b className={m.net < 0 ? 'bad' : 'good'}><Money n={m.net} /></b></li></ul>
        <label className="row check"><span>Live on a fifth less<small>Home life slowly suffers</small></span><input type="checkbox" checked={w.frugal} onChange={(e) => apply(setFrugal(w, e.target.checked))} /></label>
      </Section>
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
