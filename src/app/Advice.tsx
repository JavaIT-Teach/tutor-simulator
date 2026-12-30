import type { World } from '../engine/types';
import { advise, teamMonthly, type Advice } from '../engine/advice';
import { task } from '../engine/sop';
import type { TaskId } from '../data/sops';
import { Icon } from './art';
import { Money, Section, T } from './ui';

const SIGN = { good: 'do', mid: 'warn', bad: 'cross' } as const;
/** A plain verdict before you spend anything, with the sums behind it. */
export function Verdict({ a }: { a: Advice }) {
  return <div className={`verdict ${a.tone}`} aria-live="polite"><b><Icon name={SIGN[a.tone]} size={18} />{a.word}</b><ul>{a.lines.map((x, i) => <li key={i}><T>{x}</T></li>)}</ul></div>;
}
/** The two things that matter most today. */
export function Notes({ w, go }: { w: World; go: (t: string) => void }) {
  const list = advise(w).slice(0, 2); if (!list.length) return null;
  return <section className="panel notes"><h2>Worth a look</h2>{list.map((n, i) => <div key={i} className={n.tone}><p><T>{n.text}</T></p><button className="link" onClick={() => go(n.go)}>{n.act}</button></div>)}</section>;
}
const DONE: Record<string, string> = { place: 'Found a group for someone', tests: 'Talked about a test' };
/** What you did not have to do yourself. */
export function TeamMonth({ w }: { w: World }) {
  const m = teamMonthly(w); if (!w.staff.length) return null;
  return <Section title="What they did for you">
    <dl className="stats"><div><dt>Things handled</dt><dd className="num">{m.count}</dd></div><div><dt>Hours you save</dt><dd className="num">{m.hours} a week</dd></div><div><dt>They cost</dt><dd><Money n={m.cost} /></dd></div></dl>
    {m.count > 0 && <ul className="list">{m.by.map(([k, n]) => <li key={k} className="row"><span>{DONE[k] ?? task(k as TaskId).name}</span><b className="num">{n}</b></li>)}</ul>}
    <p className="muted small">In the last 30 days. {m.count === 0 ? 'Nothing yet. Work reaches them when somebody writes, pays late or misses lessons.' : m.bad > 0 ? `${m.bad} went wrong. Open a job below to see why.` : 'Nothing went wrong.'}</p>
  </Section>;
}
