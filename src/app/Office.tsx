import { companyBlock, openCompany } from '../engine/grow';
import { useState } from 'react';
import type { Result, World } from '../engine/types';
import { cash, isSelf, num, papersBy, totals, feeTax } from '../engine/core';
import { DEBT_DAY, KINDS, PAPER, aheadBlock, bankBlock, bankSum, buyKit, findMoney, findings, paid, gradeOf, have, kindOf, kitValue, paperCost, payOff, priceOf, sendNotice, setAgreement, setFiles, setPaper, setReceipts, taxBill } from '../engine/office';
import { register, upgrade } from '../engine/cards';
import { showDate } from '../engine/dates';
import { Icon } from './art';
import { Causes, Fold, Money, Section, Sheet, T } from './ui';

type Props = { w: World; apply: (w: World) => void };
const Line = ({ ok, children }: { ok: boolean; children: React.ReactNode }) => <li><span className={ok ? 'good' : 'bad'}><Icon name={ok ? 'do' : 'warn'} size={22} /></span><div>{children}</div></li>;

/** Registration, taxes, receipts, notice and agreements, as a checklist. */
export function Papers({ w, apply }: Props) {
  const b = w.business, l = w.law;
  if (!b.registeredOn) return (
    <Section title="Registration">
      {b.registerDoneOn ? <p>In progress. Ready on {showDate(b.registerDoneOn)}.</p>
        : <><p>You need this before anyone can pay you.</p><ul className="list">
          <li><div className="row"><span><b>Self-employed</b><small>Teach at home or online. No staff.</small></span><b className="small">Free</b></div><p className="muted small">{num(w, 'tax.turnover')}% of fees, and <Money n={num(w, 'tax.baseUnit') * num(w, 'tax.selfSocial')} /> a year from April 2027.</p><button className="primary" onClick={() => apply(register(w, 'self'))}>Sign up</button></li>
          <li><div className="row"><span><b>Sole trader</b><small>You may hire people and rent a place.</small></span><b className="small"><Money n={num(w, 'reg.fee')} /></b></div><p className="muted small">{num(w, 'tax.turnover')}% of fees, and <Money n={num(w, 'tax.baseUnit') * num(w, 'tax.socialUnits')} /> every month.</p><button disabled={cash(w) < num(w, 'reg.fee')} onClick={() => apply(register(w, 'sole'))}>Register</button></li></ul></>}
    </Section>
  );
  const start = `${w.date.slice(0, 8)}01`, next = taxBill(w, totals(w, start, w.date).by.fees ?? 0, 0, paid(w, start, w.date)), bare = w.staff.filter((s) => s.papers === 'none').length;
  return (
    <Fold title="Papers" aside={<i className={`tag ${findings(w).length ? '' : 'verified'}`}>{findings(w).length ? `${findings(w).length} not in order` : 'in order'}</i>}>
      <ul className="list papers">
        <Line ok>{isSelf(w) ? 'Self-employed' : b.form === 'company' ? 'Company, registered' : 'Sole trader'} since {showDate(b.registeredOn, true)}<small>{isSelf(w) ? `${num(w, 'tax.turnover')}% of fees, and social tax once a year` : l.big ? `About ${num(w, 'tax.big')}% of fees, because you are over the limit` : `${feeTax(w)}% of fees, and a fixed social tax`}{w.real && !isSelf(w) && `. ${num(w, 'tax.pay')}% on your team’s pay`}</small>{isSelf(w) && (b.upgradeOn ? <small>Sole trader from {showDate(b.upgradeOn)}</small> : <button className="link" disabled={cash(w) < num(w, 'reg.fee')} onClick={() => apply(upgrade(w))}>Become a sole trader, <Money n={num(w, 'reg.fee')} /></button>)}</Line>
        {w.real && b.form === 'sole' && <Line ok={w.staff.length < num(w, 'law.staffMax')}>{w.staff.length} of {num(w, 'law.staffMax')} people<small>A company may hire more. It pays {num(w, 'tax.company')}% of fees, and {num(w, 'tax.dividend')}% on money you take out.</small><button className="link" disabled={!!companyBlock(w)} onClick={() => apply(openCompany(w))}>{companyBlock(w) ?? <>Open a company for <Money n={num(w, 'reg.company')} /></>}</button></Line>}
        <Line ok={!!l.receipts}>{l.receipts ? 'Every payment has a receipt' : <>Payments have no receipts<small>The fine is <Money n={num(w, 'tax.receiptFine')} /></small><button className="link" onClick={() => apply(setReceipts(w))}>Set up a payment code</button></>}</Line>
        <Line ok={!!l.notice}>{l.notice ? 'The ministry knows about your courses' : <>The ministry does not know about your courses<small>Language courses must send a free notice. Whether one tutor working alone must do it is not clear in the law.</small><button className="link" onClick={() => apply(sendNotice(w))}>Send the notice</button></>}</Line>
        {w.staff.length > 0 && <Line ok={!bare}>{bare ? `${bare} of your team ${bare === 1 ? 'works' : 'work'} without papers` : 'Your team has contracts'}</Line>}
      </ul>
      <h3>Tax reports</h3>
      <p className="small muted">Due on day {num(w, 'tax.dueDay')}. For this month so far: <Money n={next.turnover + next.social + (w.real ? next.staff : 0)} />.</p>
      {papersBy(w) === 'finance' ? <p>Your finance manager does them.</p> : <div className="picks">
        <button aria-pressed={l.files === 'me'} disabled={!!l.big} onClick={() => apply(setFiles(w, 'me'))}>Do them myself, {num(w, 'time.papers')} h a week</button>
        <button aria-pressed={l.files === 'accountant'} onClick={() => apply(setFiles(w, 'accountant'))}>Accountant, <Money n={num(w, 'office.accountant')} /> a month</button>
      </div>}
      <h3>New students sign</h3>
      <div className="picks">{([['none', 'Nothing'], ['short', 'One page'], ['strict', 'Full contract']] as const).map(([id, t]) => <button key={id} aria-pressed={l.agreement === id} onClick={() => apply(setAgreement(w, id))}>{t}</button>)}</div>
      <p className="small muted">{{ none: 'Easy to start, and easy to pay late.', short: 'Fewer late payments. Most people like it.', strict: 'Fewest late payments. Some people trust you less.' }[l.agreement]}</p>
    </Fold>
  );
}

/** Things you teach with. */
export function Things({ w, apply }: Props) {
  const [open, setOpen] = useState<string>(), kind = open ? kindOf(open) : undefined, mine = open ? have(w, open) : undefined;
  return (
    <Fold title="Things you teach with">
      <div className="kit">{KINDS.map((k) => { const h = have(w, k.id), left = h ? Math.max(0, 100 - h.wear) : 0; return (
        <button key={k.id} className={h ? '' : 'none'} onClick={() => setOpen(k.id)}><b>{k.name}</b><small>{h ? gradeOf(h).name : 'You have none'}</small>
          {h && <span className="track" role="img" aria-label={`${Math.round(left)}% of its life left`}><i className={left < 15 ? 'low' : left < 40 ? 'mid' : ''} style={{ transform: `scaleX(${left / 100})` }} /></span>}</button>); })}</div>
      <h3>Printing for each lesson in a room</h3>
      <div className="picks">{PAPER.map((p) => <button key={p.id} aria-pressed={w.paper === p.id} onClick={() => apply(setPaper(w, p.id as 0 | 1 | 2))}>{p.name}</button>)}</div>
      <p className="small muted">{paperCost(w) ? <>About <Money n={paperCost(w)} /> a month.</> : 'No cost now.'}</p>
      {kind && <Sheet title={kind.name} onClose={() => setOpen(undefined)}>
        <h2>{kind.name}</h2>
        <p className="muted">{{ online: 'Helps lessons online.', room: 'Helps lessons in a room.', both: 'Helps every lesson.' }[kind.for]} {mine ? `You have: ${gradeOf(mine).name.toLowerCase()}. The seller takes it for a part of the price.` : ''}</p>
        <div className="grades">{kind.grades.map((g) => { const p = priceOf(w, g); return (
          <button key={g.id} disabled={cash(w) < p} onClick={() => { apply(buyKit(w, kind.id, g.id)); setOpen(undefined); }}><span><b>{g.name}</b><small>Lasts about {g.life < 24 ? `${g.life} months` : `${Math.round(g.life / 12)} years`}{g.id === 'used' && kind.id === 'books' ? '. Copying books is against the law' : ''}</small></span><b><Money n={p} /></b></button>); })}</div>
      </Sheet>}
    </Fold>
  );
}

/** Debts with a payment plan, and ways to find money before it runs out. */
export function Debts({ w, apply }: Props) {
  const [sure, setSure] = useState<'bank' | 'ahead' | 'sellKit'>(), [done, setDone] = useState<Result>();
  const ways: { id: 'bank' | 'ahead' | 'sellKit'; name: string; note: React.ReactNode; block?: string }[] = [
    { id: 'ahead', name: 'Ask students to pay three months now', note: '10% off for them. No fees from them until then', block: aheadBlock(w) },
    { id: 'bank', name: 'Bank loan', note: <>Up to <Money n={bankSum(w)} />, about {num(w, 'loan.rate')}% a year</>, block: bankBlock(w) },
    { id: 'sellKit', name: 'Sell your teaching things', note: <>About <Money n={kitValue(w)} /></>, block: kitValue(w) < 50_000 ? 'Nothing worth selling' : undefined },
  ];
  return (
    <>
      {w.debts.length > 0 && <Section title="Debts">
        <ul className="list">{w.debts.map((d) => <li key={d.id} className="row"><span>{d.name}<small><Money n={Math.min(d.left, d.monthly)} /> on day {DEBT_DAY} of each month{d.missed > 0 && <b className="bad">, {d.missed} missed</b>}</small><button className="link" disabled={cash(w) < d.left} onClick={() => apply(payOff(w, d.id))}>Pay it all</button></span><Money n={d.left} /></li>)}</ul>
      </Section>}
      <Fold title="Find money" open={cash(w) < 3_000_000}>
        <ul className="list spaces">{ways.map((x) => <li key={x.id}><div><b>{x.name}</b><small>{x.block ?? x.note}</small></div>
          {!x.block && (sure === x.id
            ? <div className="actions" style={{ marginTop: 0 }}><button className="primary" onClick={() => { const r = findMoney(w, x.id); apply(r.world); setDone(r.result); setSure(undefined); }}>Yes, do it</button><button className="quiet" onClick={() => setSure(undefined)}>Cancel</button></div>
            : <button className="quiet" onClick={() => setSure(x.id)}>{x.id === 'bank' ? 'Ask the bank' : x.id === 'ahead' ? 'Ask everyone' : 'Sell'}</button>)}</li>)}</ul>
      </Fold>
      {done && <Sheet title={done.title} onClose={() => setDone(undefined)}><h2><T>{done.title}</T></h2><p><T>{done.text}</T></p><Causes list={done.causes} /><div className="actions"><button className="primary" onClick={() => setDone(undefined)}>Continue</button></div></Sheet>}
    </>
  );
}
