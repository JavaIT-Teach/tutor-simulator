import { useState } from 'react';
import type { World, Part, PrivateWork, Setup, StudentsRule } from '../engine/types';
import { validDate } from '../engine/dates';
import { Place, Recover } from './Rescue';
import { HoursField, NumField, Pick } from './ui';

type Draft = Partial<Setup>;
export const FIRST_DAY = '2027-01-01';
const blank = (): Draft => ({
  name: '', startDate: FIRST_DAY, yearsTeaching: 2, hasJob: true, jobHours: 40, busyParts: ['afternoon', 'evening'], noticeAmount: 14, noticeUnit: 'days',
  price: 500_000, lessonMinutes: 90, lessonsPerWeek: 3,
});
/** Round, invented figures for people who want to look around first. */
const EXAMPLE: Draft = { monthlyExpenses: 6_000_000, savings: 15_000_000, salary: 8_500_000, privateWork: 'noPaidWork', employerStudents: 'banned' };

export function SetupForm({ start, again, load, onDone, onCancel }: { start?: Setup; /** Figures from an earlier career, for a new one. */ again?: Setup; load?: (w: World) => void; onDone: (s: Setup) => void; onCancel?: () => void }) {
  const [d, setD] = useState<Draft>(() => start ?? (again ? { ...blank(), ...again, startDate: FIRST_DAY, hasJob: true, price: blank().price } : blank()));
  const [tried, setTried] = useState(false);
  const set = (x: Draft) => setD((o) => ({ ...o, ...x }));
  const missing: string[] = [];
  if (!validDate(d.startDate ?? '')) missing.push('start date');
  if (!d.monthlyExpenses) missing.push('monthly living costs');
  if (d.savings === undefined) missing.push('savings');
  if (!d.price) missing.push('your price');
  if (!d.lessonMinutes || d.lessonMinutes < 30 || d.lessonMinutes > 240) missing.push('lesson length from 30 to 240 minutes');
  if (d.yearsTeaching === undefined) missing.push('years of teaching');
  if (d.hasJob) {
    if (!d.salary) missing.push('salary');
    if (!d.jobHours || d.jobHours > 70) missing.push('job hours from 1 to 70');
    if (d.noticeAmount === undefined || d.noticeAmount > 365) missing.push('notice period');
    if (!d.privateWork) missing.push('what your contract says about private work');
    if (!d.employerStudents) missing.push('what your contract says about taking students');
  }
  const submit = () => {
    if (missing.length) { setTried(true); return; }
    onDone({ ...(d as Setup), salary: d.hasJob ? d.salary! : 0, jobHours: d.hasJob ? d.jobHours! : 0, privateWork: d.hasJob ? d.privateWork! : 'allowed', employerStudents: d.hasJob ? d.employerStudents! : 'allowed' });
  };
  const togglePart = (p: Part) => set({ busyParts: d.busyParts!.includes(p) ? d.busyParts!.filter((x) => x !== p) : [...d.busyParts!, p] });
  return (
    <main className="setup">
      <h1>{start ? 'Your setup' : again ? 'A new start, 1 January 2027' : 'Run your own tutoring practice'}</h1>
      <p className="muted">{start ? 'Change anything that was wrong or is new. Your career carries on.' : again ? 'You are a hired teacher again. Your old career is kept as a copy. Check your figures.' : 'You are a hired English teacher in Tashkent. What you build next is up to you.'}</p>
      <p className="note">What you type stays on this phone. The game does not send it anywhere.</p>
      {!start && <Place />}
      {load && !again && <details className="panel fold"><summary>Continue an earlier career</summary><Recover load={load} /></details>}
      {!start && !again && <button className="quiet" onClick={() => set(EXAMPLE)}>Fill in example figures</button>}

      <h2>You</h2>
      <label className="field"><span>Name (optional)</span><span className="input"><input value={d.name ?? ''} maxLength={30} autoComplete="off" onChange={(e) => set({ name: e.target.value })} /></span></label>
      {!start && <label className="field"><span>Day one</span><span className="input"><input type="date" value={d.startDate} onChange={(e) => set({ startDate: e.target.value })} /></span></label>}
      <NumField label="Years of teaching" value={d.yearsTeaching} onChange={(n) => set({ yearsTeaching: n })} />
      <NumField label="Living costs a month" unit="sum" value={d.monthlyExpenses} onChange={(n) => set({ monthlyExpenses: n })} note="Rent, food, transport, family. Everything." />
      {!start && <NumField label="Savings" unit="sum" value={d.savings} onChange={(n) => set({ savings: n })} />}

      <h2>Your job</h2>
      {!start && <Pick label="Do you have a job now?" value={d.hasJob ? 'y' : 'n'} options={[['y', 'Yes'], ['n', 'No']]} onChange={(v) => set({ hasJob: v === 'y' })} />}
      {d.hasJob && <>
        <NumField label="Salary a month, after tax" unit="sum" value={d.salary} onChange={(n) => set({ salary: n })} />
        <HoursField label="Hours a week, with travel" value={d.jobHours} onChange={(n) => set({ jobHours: n })} />
        <fieldset className="field"><legend>When does it keep you busy?</legend>
          <div className="picks">{(['morning', 'afternoon', 'evening'] as Part[]).map((p) => <button type="button" key={p} aria-pressed={d.busyParts!.includes(p)} onClick={() => togglePart(p)}>{p[0]!.toUpperCase() + p.slice(1)}s</button>)}</div>
        </fieldset>
        <NumField label="Notice to leave" value={d.noticeAmount} onChange={(n) => set({ noticeAmount: n })} />
        <Pick label="Counted in" value={d.noticeUnit} options={[['days', 'Days'], ['months', 'Months']]} onChange={(v) => set({ noticeUnit: v })} note="Press reports give 14 days as the usual legal notice. Your contract may say something else." />
        <Pick<PrivateWork> label="Private teaching while employed" value={d.privateWork} options={[['allowed', 'Allowed'], ['noPaidWork', 'No paid private work'], ['noWorkNoAds', 'No work and no advertising']]} onChange={(v) => set({ privateWork: v })} />
        <Pick<StudentsRule> label="Taking your employer’s students" value={d.employerStudents} options={[['allowed', 'Not mentioned'], ['banned', 'Not allowed']]} onChange={(v) => set({ employerStudents: v })} note="The game blocks what your contract forbids." />
      </>}

      <h2>Your lessons</h2>
      <NumField label="Price for one student, a month" unit="sum" value={d.price} onChange={(n) => set({ price: n })} note="Ordinary centers ask 600,000 to 750,000. New teachers usually ask less." />
      <NumField label="Lesson length" unit="minutes" value={d.lessonMinutes} onChange={(n) => set({ lessonMinutes: n })} />
      <Pick label="Lessons a week" value={d.lessonsPerWeek} options={[[2, 'Two'], [3, 'Three']]} onChange={(v) => set({ lessonsPerWeek: v as 2 | 3 })} />

      {tried && missing.length > 0 && <p className="error" role="alert">Still needed: {missing.join(', ')}.</p>}
      <div className="actions">
        <button className="primary" onClick={submit}>{start ? 'Save changes' : 'Start day one'}</button>
        {onCancel && <button className="quiet" onClick={onCancel}>{again ? 'Keep playing the old career' : 'Cancel'}</button>}
      </div>
    </main>
  );
}
