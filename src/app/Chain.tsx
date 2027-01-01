import { useState } from 'react';
import type { Result, World } from '../engine/types';
import { districtName, num, ownRent } from '../engine/core';
import { agencyAdvice, agencyBlock, bestPlaces, counsel, hireAgency, nextStep, road, setBrand, stopAgency } from '../engine/chain';
import { METHOD_READY, WRITING_HOURS, methodOf, setWriting } from '../engine/grow';
import { Verdict } from './Advice';
import { Icon } from './art';
import { Money, Section, T } from './ui';

/** The road from one room to a chain, the brand and the agency. */
export function Chain({ w, apply, report, go, place, open }: { w: World; apply: (w: World) => void; report: (r: { world: World; result: Result }) => void; go: (t: string) => void; place: () => void; open: (d?: string) => void }) {
  const method = methodOf(w), [name, setName] = useState(w.brand?.name ?? ''), steps = road(w), next = nextStep(w), block = agencyBlock(w), said = w.agency && counsel(w), ready = w.agency && bestPlaces(w).slice(0, 3);
  const [nameFirst] = useState(!w.brand && next?.id === 'brand');
  const brand = (
    <Section title="Your brand">
      <form className="brand" onSubmit={(e) => { e.preventDefault(); apply(setBrand(w, name)); }}><input aria-label="Brand name" placeholder="Type a name" maxLength={30} value={name} onChange={(e) => setName(e.target.value)} /><button className="primary" disabled={!name.trim() || name.trim() === w.brand?.name}>Save</button></form>
      <p className="muted small">With two or more busy places, one name makes each of them better known.</p>
    </Section>
  );
  return <>
    {nameFirst && brand}
    <Section title="Expansion agency">
      {!w.agency ? <><p>They study every district and tell you where to open next, and when to wait.</p><Verdict a={agencyAdvice(w)} /><div className="actions"><button className="primary" disabled={!!block} onClick={() => report(hireAgency(w))}>{block ?? <>Hire them for <Money n={num(w, 'office.agency')} /> a month</>}</button></div></>
        : <><p><b><T>{said!.text}</T></b></p>
          <h3>{said!.open ? 'Best districts now' : 'Best districts, for later'}</h3><ul className="list">{ready!.map((p) => <li key={p.d}><button className="rowbtn" onClick={() => open(p.d)}><span>{districtName(p.d)}<small>{p.near} of your people nearby, rent <Money n={ownRent(w, p.d)} /></small></span>{said!.open && <b className={`small ${p.a.tone === 'mid' ? '' : p.a.tone}`}>{p.a.word}</b>}</button></li>)}</ul>
          <p className="muted small">A report comes every month. <Money n={num(w, 'office.agency')} /> a month.</p><div className="actions"><button className="quiet" onClick={() => apply(stopAgency(w))}>End the contract</button></div></>}
    </Section>
    {w.real && <Section title="Your written method">
      <ul className="needs"><li><div className="row"><span>{method >= METHOD_READY ? 'A new teacher can read it and start' : 'Needed before a second branch'}</span><b className={method >= METHOD_READY ? 'good' : ''}>{Math.round(method)} of {METHOD_READY}</b></div><span className="track"><i className={method >= METHOD_READY ? 'full' : ''} style={{ transform: `scaleX(${Math.min(1, method / METHOD_READY)})` }} /></span></li></ul>
      {method < 99 && <label className="row check"><span>Write it down<small>{WRITING_HOURS} h a week. A head of teaching helps.</small></span><input type="checkbox" checked={!!w.writing} onChange={(e) => apply(setWriting(w, e.target.checked))} /></label>}
      <p className="muted small">It also keeps students with you when a teacher leaves.</p>
    </Section>}
    <Section title="Your road to a chain">
      <ol className="list road">{steps.map((s) => <li key={s.id} className="row" aria-current={s === next ? 'step' : undefined}><span className={s.done || s === next ? '' : 'muted'}>{s.name}{s === next && <small>{s.how}</small>}</span>{s.done ? <b className="good"><Icon name="do" size={20} /><span className="sr">Done</span></b> : s === next && s.go !== 'brand' && s.go !== 'method' && <button className="primary" onClick={() => (s.go === 'place' ? place() : s.go === 'new' ? open() : go(s.go))}>Go</button>}</li>)}</ol>
    </Section>
    {!nameFirst && brand}
  </>;
}
