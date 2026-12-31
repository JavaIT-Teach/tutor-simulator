import type { Result, World } from '../engine/types';
import { ahead, books, share } from '../engine/finance';
import { doFinding } from '../engine/finance-do';
import { nextPros, type ProId } from '../engine/pros';
import { REASONS, SPAN, remedies, setFix, study, verdict } from '../engine/study';
import { Icon } from './art';
import { Money, Section, T } from './ui';

type Report = (r: { world: World; result: Result }) => void;

/** Who to hire next, and how close you are to needing them. */
export function Next({ w, pick }: { w: World; pick: (p: ProId) => void }) {
  const list = nextPros(w).slice(0, 4); if (!list.length) return null;
  return <Section title="Who you will need next">
    <ul className="list">{list.map((p) => <li key={p.id}><button className="rowbtn" onClick={() => pick(p.id)}><span className="grow">{p.name}<small><T>{p.note}</T></small>{p.state !== 'now' && <i className="near" aria-hidden><b style={{ transform: `scaleX(${p.near})` }} /></i>}</span><b className={`small ${p.state === 'now' ? 'good' : 'muted'}`}>{p.state === 'now' ? 'Now' : p.near >= 0.6 ? 'Soon' : 'Later'}</b></button></li>)}</ul>
  </Section>;
}

const SIGN = { good: 'do', mid: 'warn', bad: 'cross' } as const;
/** What the finance manager found, with a button where one is enough. */
export function Books({ w, go, report }: { w: World; go: (t: string) => void; report: Report }) {
  const x = w.staff.find((s) => s.role === 'finance'), list = books(w);
  if (!x) return <button className="rowbtn" onClick={() => go('team')}><span>Hire a finance manager<small>They show where money is lost and what to do.</small></span><i aria-hidden>›</i></button>;
  return <>
    <dl className="stats"><div><dt>You keep of fees</dt><dd className="num">{share(w)}%</dd></div><div><dt>Cash in 6 months</dt><dd><Money n={ahead(w, 6)} /></dd></div></dl>
    {list.length ? <ul className="list finds">{list.map((f) => <li key={f.id}><span className="find"><Icon name={SIGN[f.tone]} size={20} /><T>{f.text}</T></span>{f.act ? <button onClick={() => report(doFinding(w, f.id))}><T>{f.act.label}</T><small><T>{f.act.hint}</T></small></button> : <button className="link" onClick={() => go(f.go)}>Show me</button>}</li>)}</ul> : <p className="muted">Nothing is wrong right now.</p>}
  </>;
}

/** Why students miss their goals, whose students they are, and what to do. */
export function WhyFail({ w, report, go }: { w: World; report: Report; go?: (t: string) => void }) {
  const x = w.staff.some((s) => s.role === 'head'), st = study(w), top = Math.max(1, ...st.why.map((y) => y.n));
  if (!x) return go && st.failed > 0 ? <button className="rowbtn" onClick={() => go('team')}><span>{st.failed} of {st.all} failed lately<small>A head of teaching finds out why, and offers fixes.</small></span><i aria-hidden>›</i></button> : null;
  return <Section title="Why students fail">
    <p>{st.failed ? <><b>{st.failed} of {st.all}</b> in the last {Math.round(SPAN / 30)} months. {verdict(st)}</> : 'Nobody failed lately.'}{st.behind > 0 && <> <b>{st.behind}</b> {st.behind === 1 ? 'is' : 'are'} behind now.</>}</p>
    {st.why.length > 0 && <div className="bars wide">{st.why.map((y) => <div key={y.id} role="img" aria-label={`${REASONS[y.id].name}: ${y.n}`}><span>{REASONS[y.id].name}</span><i><b className={REASONS[y.id].ours ? 'warm' : ''} style={{ transform: `scaleX(${y.n / top})` }} /></i></div>)}</div>}
    {st.people.length > 0 && <><h3>By teacher</h3><ul className="list">{st.people.map((p) => <li key={p.id} className="row"><span>{p.name}<small>{p.all ? `${p.met} of ${p.all} reached their goal` : 'No tests yet'}</small></span><b className={`small ${p.weak ? 'bad' : p.all < 5 ? 'muted' : 'good'}`}>{p.weak ? 'Weak spot' : p.all < 5 ? 'Too early' : 'Fine'}</b></li>)}</ul></>}
    <h3>Fixes you can pick</h3>
    <ul className="list">{remedies(w, st).map((r) => <li key={r.id}>{r.id.startsWith('course:') ? <div className="row"><span>{r.label}<small><T>{`${r.does}. ${r.hint}`}</T></small></span><button disabled={!!r.locked} onClick={() => report(setFix(w, r.id))}>Send</button></div> : <label className="row check"><span>{r.label}<small><T>{`${r.does}. ${r.locked ?? r.hint}`}</T></small></span><input type="checkbox" disabled={!!r.locked && !r.on} checked={r.on} onChange={(e) => report(setFix(w, r.id, e.target.checked))} /></label>}</li>)}</ul>
  </Section>;
}
