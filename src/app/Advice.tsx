import type { World } from '../engine/types';
import { advise, teamMonthly, type Advice } from '../engine/advice';
import { showDate } from '../engine/dates';
import { Icon } from './art';
import { Fold, Money, T } from './ui';

const SIGN = { good: 'do', mid: 'warn', bad: 'cross' } as const;
/** A plain verdict before you spend anything: a word, three figures, and the sums for those who want them. */
export function Verdict({ a }: { a: Advice }) {
  return <div className={`verdict ${a.tone}`} aria-live="polite"><b><Icon name={SIGN[a.tone]} size={20} />{a.word}</b>
    <dl className="stats">{a.nums.map(([k, v]) => <div key={k}><dt>{k}</dt><dd><T>{v}</T></dd></div>)}</dl>
    {a.key && <p><T>{a.key}</T></p>}
    <details><summary>Why?</summary><ul>{a.lines.map((x, i) => <li key={i}><T>{x}</T></li>)}</ul></details></div>;
}
/** The one thing that matters most today. */
export function Notes({ w, go }: { w: World; go: (t: string) => void }) {
  const n = advise(w)[0]; if (!n) return null;
  return <button className={`panel tip ${n.tone}`} onClick={() => go(n.go)}><Icon name={SIGN[n.tone]} size={22} /><span><T>{n.text}</T></span><i aria-hidden>›</i></button>;
}
const DONE: Record<string, string> = { enquiry: 'Answered new people', trial: 'Gave trial lessons', late: 'Chased late payments', absent: 'Asked about missed lessons', progress: 'Sent progress reports', leaving: 'Talked to people who wanted to stop', place: 'Found a group for someone', goal: 'Talked after a passed test', missed: 'Talked after a failed test', debts: 'Split late payments', cold: 'Won back cold contacts', found: 'Found new people', newTeacher: 'Offered another teacher', newBranch: 'Offered a closer branch', spread: 'Moved account reps between branches', hours: 'Gave account reps longer hours', daily: 'Solved small daily problems', coach: 'Trained weak people', swap: 'Replaced weak people', tests: 'Talked about a test', move: 'Moved people between groups', open: 'Opened groups', room: 'Moved groups into a room', online: 'Moved groups online', teacher: 'Changed who teaches', film: 'Asked people about filming', post: 'Weeks of posts and videos', ads: 'Started adverts', hired: 'Hired people', keep: 'Talked to staff who wanted to go', cover: 'Found a substitute teacher', stand: 'Taught for somebody who was away', support: 'Sent to a support teacher', caught: 'Helped somebody catch up', fix: 'Replaced broken things', crew: 'Hired branch staff' };
/** What you did not have to do yourself. */
export function TeamMonth({ w }: { w: World }) {
  const m = teamMonthly(w); if (!w.staff.length) return null;
  return <Fold title="Last 30 days" aside={<span className="muted small">{m.count} done{m.bad > 0 && <b className="bad">, {m.bad} badly</b>}</span>}>
    <dl className="stats"><div><dt>Saves you</dt><dd className="num">{m.hours} h a week</dd></div><div><dt>Costs</dt><dd><Money n={m.cost} /></dd></div></dl>
    <ul className="list">{m.by.map(([k, n]) => <li key={k} className="row"><span>{DONE[k] ?? 'Other work'}</span><b className="num">{n}</b></li>)}</ul>
    {m.changes.length > 0 && <><h3>What changed</h3><ul className="list">{m.changes.map((x, i) => <li key={i} className="row"><span>{x.note}</span><time>{showDate(x.on)}</time></li>)}</ul></>}
    {m.notes.length > 0 && <><h3>What went badly</h3><ul className="list">{m.notes.map((x, i) => <li key={i} className="row"><span>{x.note}</span><time>{showDate(x.on)}</time></li>)}</ul></>}
  </Fold>;
}
