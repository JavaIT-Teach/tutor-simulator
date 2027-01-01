import type { Result, Student, World } from '../engine/types';
import { endSupport, helpedBy, promote, refer, riseBlock, risePay, sender, supportFree, supportOf, supportPlaces, supports, unhelped } from '../engine/support';
import { num } from '../engine/core';
import { onTrack, testName } from '../engine/results';
import { Money, Section } from './ui';
import { away } from './Results';

type Apply = (w: World) => void;
const first = (x: { name: string }) => x.name.split(' ')[0]!;
const row = (w: World, s: Student) => <span className="two">{s.name}<small>{s.aim ? `${testName(s.aim.goal)} in ${away(w, s.aim.by)}` : 'No test'}</small></span>;

/** Everybody who will miss their goal, with one button each and one for all. Without a support teacher it only says how many. */
export function BehindNow({ w, apply, go, hire }: { w: World; apply: Apply; go?: (t: string) => void; hire?: () => void }) {
  const all = unhelped(w), list = all.filter((s) => !sender(w, s)), free = supportPlaces(w), n = Math.min(free, list.length), theirs = all.length - list.length; if (!all.length) return null;
  if (!supports(w).length) return go ? <button className="rowbtn" onClick={() => go('team')}><span>{all.length} {all.length === 1 ? 'student is' : 'students are'} behind<small>A support teacher helps them catch up.</small></span><i aria-hidden>›</i></button> : null;
  return <Section title={`Behind, ${all.length}`}>
    {theirs > 0 && <p>{free ? 'Their teachers send them to a support teacher this week.' : 'Their teachers send them when a place is free.'}</p>}
    {!free && <p className="muted small">No free places. All of them would need {Math.ceil(all.length / num(w, 'support.most'))} more {all.length > num(w, 'support.most') ? 'support teachers' : 'support teacher'}.</p>}
    {!free && (hire || go) && <div className="actions"><button className={theirs ? 'primary' : ''} onClick={() => (hire ? hire() : go!('team'))}>Hire a support teacher</button></div>}
    {theirs > 0 && list.length > 0 && <h3>In your own groups, {list.length}</h3>}
    {list.length > 0 && <ul className="list">{list.slice(0, 5).map((s) => <li key={s.id} className="row">{row(w, s)}<button disabled={!free} onClick={() => apply(refer(w, [s.id]))}>Send</button></li>)}</ul>}
    {n > 1 && <div className="actions"><button className="primary" onClick={() => apply(refer(w, list.slice(0, n).map((s) => s.id)))}>{n === list.length ? `Send all ${n}` : `Send the first ${n}`}</button></div>}
  </Section>;
}
/** On the page of a support teacher: who they help now. */
export function Helps({ w, id, apply, report }: { w: World; id: number; apply: Apply; report: (r: { world: World; result: Result }) => void }) {
  const list = helpedBy(w, id), x = w.staff.find((s) => s.id === id)!, wait = riseBlock(w, x);
  return <><h3>Their own groups</h3>{wait ? <p className="muted">{wait}.</p> : <><div className="actions"><button className="primary" onClick={() => report(promote(w, id))}>Make them a teacher</button></div><p className="muted small"><Money n={risePay(w, x)} /> a lesson in place of monthly pay.</p></>}
    <h3>Helps {list.length} of {num(w, 'support.most')}</h3>
    {list.length ? <ul className="list">{list.map((s) => <li key={s.id} className="row">{row(w, s)}<button className="quiet" onClick={() => apply(endSupport(w, s.id))}>Stop</button></li>)}</ul> : <p className="muted">Nobody yet. Send students who are behind.</p>}
    <p className="muted small">Places open again when somebody catches up. Standing in for a teacher takes hours from this help.</p></>;
}
/** On the page of a student. */
export function Extra({ w, s, apply, go }: { w: World; s: Student; apply: Apply; go: (t: string) => void }) {
  const x = supportOf(w, s); if (s.status !== 'active') return null;
  if (x) return <div className="row"><span className="two">Extra help from {first(x)}<small>{num(w, 'support.lessons')} a week, outside lessons</small></span><button className="quiet" onClick={() => apply(endSupport(w, s.id))}>Stop</button></div>;
  if (onTrack(w, s)) return null;
  const by = sender(w, s); if (by && !supportFree(w) && supports(w).length) return <p className="muted small">{first(by)} sends them to a support teacher when a place is free.</p>;
  const y = supportFree(w);
  return <div className="actions">{y ? <button className="primary" onClick={() => apply(refer(w, [s.id]))}>Send to {first(y)} for extra help</button> : supports(w).length ? <button disabled>No free support place</button> : <button onClick={() => go('team')}>Hire a support teacher</button>}</div>;
}
