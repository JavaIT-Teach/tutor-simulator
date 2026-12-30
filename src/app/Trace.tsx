import { useState } from 'react';
import type { Run, World } from '../engine/types';
import { all, current } from '../engine/sop';
import { report } from '../engine/report';
import { T } from './ui';
import { Icon } from './art';

/** What really happened, step by step. The block where it went wrong is marked. */
export function Trace({ run, short }: { run: Run; short?: boolean }) {
  const hi = Math.max(8, ...run.marks.map((m) => Math.abs(m.points ?? 0)));
  const at = run.marks.findIndex((m) => m.step === run.bad), list = short && at > 2 ? run.marks.slice(at - 2, at + 2) : short ? run.marks.slice(0, 4) : run.marks;
  return (
    <ol className="trace">{list.map((m, i) => (
      <li key={i} className={run.bad !== undefined && m.step === run.bad ? 'broke' : m.gap ? 'gap' : ''}>
        <b className="num">{m.n || <Icon name="clock" size={15} />}</b>
        <div><span><T>{m.text}</T></span>{m.note && <small>{m.gap && <Icon name="warn" size={15} />}{m.note}</small>}</div>
        {m.points ? <i role="img" aria-label={m.points > 0 ? 'went down well' : 'went down badly'}><em className={m.points > 0 ? 'pos' : 'neg'} style={{ width: `${Math.min(50, Math.abs(m.points) / hi * 50)}%` }} /></i> : <i className="none" />}
      </li>))}
    </ol>
  );
}

/** The employee's own report: what happened at which step, why, and what they would change. */
export function ReportBox({ w, run, change, open }: { w: World; run: Run; change: (step?: number) => void; open?: boolean }) {
  const [full, setFull] = useState(!!open), rep = report(w, run), here = all(current(w.sops[run.task])?.steps ?? []);
  return (
    <div className="report">
      {rep.problems.slice(0, 3).map((p, i) => (
        <section key={i}>
          {p.n && <h3><b className="num">{p.n}</b><T>{p.text ?? ''}</T></h3>}
          <p><T>{p.said}</T>{p.more && <> <T>{p.more}</T></>}</p>
          {p.fix && <p className="fix"><Icon name="arrow" size={17} /><T>{p.fix}</T></p>}
          {!p.calm && (p.step !== undefined && !here.some((s) => s.id === p.step) ? <small>You have changed this step since then.</small> : <button className="small" onClick={() => change(p.step)}>{p.step !== undefined ? `Change step ${p.n}` : 'Add a step'}</button>)}
        </section>))}
      {rep.odds !== undefined && <p className="muted small">With these steps, about {Math.round(rep.odds * 10) || 1} in 10 people like this say yes.</p>}
      {full ? <><h3>Every step</h3><Trace run={run} /></> : <button className="link" onClick={() => setFull(true)}>See every step</button>}
    </div>
  );
}
