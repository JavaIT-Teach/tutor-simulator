import { useState } from 'react';
import type { Part, World } from '../engine/types';
import { PARTS, lessonDays, myGroups, num, partBusy, payIn, working } from '../engine/core';
import { giveNotice, noticeEnd } from '../engine/cards';
import { WORKPLACES, applyBlock, applyFor, askBoss, bossBlock, correctJob, courseBlock, jobOdds, lookBlock, takeCourse, typicalPay, workplace } from '../engine/job';
import { STEPS, leap, needs, stepNow } from '../engine/path';
import { monthOf, showDate } from '../engine/dates';
import { AmountField, HoursField, Money, Section, Sheet } from './ui';

/** The seven steps from a job to a chain, and what the next one needs. */
export function Path({ w }: { w: World }) {
  const at = stepNow(w), list = needs(w, at);
  return <Section title={STEPS[at]}>
    <div className="path" role="img" aria-label={`Step ${at + 1} of ${STEPS.length}: ${STEPS[at]}`}>{STEPS.map((s, i) => <i key={s} className={i < at ? 'done' : i === at ? 'now' : ''} />)}</div>
    {at < STEPS.length - 1 && <><p className="muted small">Next: {STEPS[at + 1]!.toLowerCase()}</p>
      <ul className="needs">{list.map((n) => <li key={n.label}><div className="row"><span>{n.label}</span><b className={`num ${n.now >= 1 ? 'good' : ''}`}>{n.text}</b></div><span className="track"><i className={n.now >= 1 ? 'full' : ''} style={{ transform: `scaleX(${n.now})` }} /></span></li>)}</ul></>}
  </Section>;
}

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** One week at a glance: where the job is, where your own lessons are, and what is free. */
function Timetable({ w }: { w: World }) {
  const mine = myGroups(w), at = (p: Part, d: number) => mine.some((g) => g.part === p && lessonDays(g.pattern, w.setup.lessonsPerWeek).includes(d));
  return <div className="jobweek" role="img" aria-label={`Your job takes your ${w.setup.busyParts.join('s and ')}s. You teach ${mine.length} ${mine.length === 1 ? 'group' : 'groups'} of your own.`}>
    <span />{DAYS.map((d) => <span key={d}>{d[0]}</span>)}
    {PARTS.map((p) => [<span key={p} className="part">{p[0]!.toUpperCase() + p.slice(1)}</span>, ...DAYS.map((d, i) => <i key={p + d} className={partBusy(w, p) ? 'job' : at(p, i + 1) ? 'own' : ''} />)])}
  </div>;
}

/** Three numbers before the biggest decision. */
function Leave({ w, apply, close }: { w: World; apply: (w: World) => void; close: () => void }) {
  const x = leap(w), top = Math.max(x.now, x.high, x.living, 1), bar = (n: number) => ({ transform: `scaleX(${Math.max(0.01, Math.min(1, n / top))})` });
  return <Sheet title="Leave your job" onClose={close}>
    <h2>{x.word}</h2>
    <p className="muted small">A usual month in the first year. A forecast can be wrong.</p>
    <ul className="leap">
      <li><div className="row"><span>You earn now</span><b><Money n={x.now} /></b></div><span className="track"><i className="full" style={bar(x.now)} /></span></li>
      <li><div className="row"><span>After leaving</span><b><Money n={x.low} /> to <Money n={x.high} /></b></div><span className="track two"><i style={bar(x.high)} /><i className="full" style={bar(x.low)} /></span></li>
      <li><div className="row"><span>You need to live</span><b><Money n={x.living} /></b></div><span className="track"><i className="plain" style={bar(x.living)} /></span></li>
      <li><div className="row"><span>You could lose</span><b className={x.burn > 0 ? 'bad' : ''}><Money n={x.burn} /></b></div>{x.out && <small className="bad">If it goes slowly, your money ends in month {x.out}.</small>}</li>
    </ul>
    <p>Your last day would be <b>{showDate(noticeEnd(w), true)}</b>.</p>
    <div className="actions"><button className={x.tone === 'good' ? 'primary' : 'danger'} onClick={() => { apply(giveNotice(w)); close(); }}>Give notice</button><button className="quiet" onClick={close}>Stay for now</button></div>
  </Sheet>;
}

const word = (p: number) => (p >= 0.65 ? ['Good chance', 'good'] : p >= 0.35 ? ['Possible', 'mid'] : ['Small chance', 'bad']) as [string, string];
function Jobs({ w, apply, close }: { w: World; apply: (w: World) => void; close: () => void }) {
  const wait = lookBlock(w);
  return <Sheet title="Other workplaces" onClose={close}>
    <h2>Work somewhere else</h2>{wait && <p className="muted small">{wait}.</p>}
    <ul className="list jobs">{WORKPLACES.map((j) => { const no = applyBlock(w, j.id), [t, tone] = word(jobOdds(w, j.id)); return <li key={j.id}>
      <div className="row"><span><b>{j.name}</b><small>{j.short}</small></span><span className="num small"><b><Money n={typicalPay(w, j.id)} /></b><small>{j.hours} h a week</small></span></div>
      {!wait && <div className="row"><b className={`small ${no ? 'muted' : tone}`}>{no ?? t}</b>{!no && <button onClick={() => { apply(applyFor(w, j.id)); close(); }}>Apply</button>}</div>}
    </li>; })}</ul>
  </Sheet>;
}

function Fix({ w, apply, close }: { w: World; apply: (w: World) => void; close: () => void }) {
  const [pay, setPay] = useState<number | undefined>(w.job.salary), [hours, setHours] = useState<number | undefined>(w.setup.jobHours), ok = !!pay && !!hours && hours >= 1 && hours <= 70;
  return <Sheet title="Your pay and hours" onClose={close}>
    <h2>Your pay and hours</h2>
    <AmountField label="Salary a month, after tax" value={pay} onChange={setPay} /><HoursField label="Hours a week" value={hours} onChange={setHours} />
    <div className="actions"><button className="primary" disabled={!ok} onClick={() => { apply(correctJob(w, pay!, hours!)); close(); }}>Save</button></div>
  </Sheet>;
}
export function Work({ w, apply, go }: { w: World; apply: (w: World) => void; go: (t: string) => void }) {
  const [open, setOpen] = useState<'leave' | 'jobs' | 'fix'>(), at = w.job.status, pay = payIn(w, monthOf(w.date)), boss = bossBlock(w), course = courseBlock(w);
  return <Section title="Your job">
    {working(w) ? <>
      <p className="row jobline"><span>{w.job.kind ? workplace(w.job.kind).name : 'Your workplace'}<small>{w.setup.jobHours} hours a week</small></span><b><Money n={pay} /></b></p>
      {pay < w.job.salary && <p className="muted small">Fewer groups in summer, so less pay.</p>}
      <Timetable w={w} /><p className="jobkey small"><span><i className="job" />Job</span><span><i className="own" />Your students</span><span><i />Free</span></p>
      {at === 'notice' && <p>Your last day is <b>{showDate(w.job.endsOn!, true)}</b>.</p>}
    </> : <p>You work for yourself.</p>}
    {w.job.next && <p>You start at a new place on <b>{showDate(w.job.next.on, true)}</b>.</p>}
    <div className="actions stack">
      {at === 'employed' && <button disabled={!!boss} onClick={() => { apply(askBoss(w)); go('home'); }}>{boss ?? 'Talk to your boss'}</button>}
      {working(w) && <button onClick={() => setOpen('fix')}>Correct my pay and hours</button>}
      <button onClick={() => setOpen('jobs')}>{working(w) ? 'Look for another job' : 'Go back to a job'}</button>
      <button disabled={!!course} onClick={() => apply(takeCourse(w))}>{course ?? <>Take a teaching course, <Money n={num(w, 'job.course')} /></>}</button>
      {at === 'employed' && <button className="primary" onClick={() => setOpen('leave')}>Should I leave?</button>}
    </div>
    {open === 'fix' && <Fix w={w} apply={apply} close={() => setOpen(undefined)} />}
    {open === 'leave' && <Leave w={w} apply={apply} close={() => setOpen(undefined)} />}
    {open === 'jobs' && <Jobs w={w} apply={apply} close={() => setOpen(undefined)} />}
  </Section>;
}
