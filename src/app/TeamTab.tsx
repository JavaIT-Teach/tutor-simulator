import { useState } from 'react';
import type { Result, Role, World } from '../engine/types';
import { num, openGroups, groupName } from '../engine/core';
import { partingCost } from '../engine/office';
import { hireBlock, hiring, letGo, lookFor, offers, payMore, roleName, trait } from '../engine/staff';
import { record } from '../engine/results';
import { daysBetween, showDate } from '../engine/dates';
import { Figure } from './art';
import { TeamMonth, Verdict } from './Advice';
import { hireAdvice } from '../engine/advice';
import { mayPlace } from '../engine/auto';
import { setAssumption, setLeave } from '../engine/cards';
import { Fold, Money, Section, Sheet, Stepper } from './ui';

const DOES: Record<Role, string> = { assistant: 'Answers new people, arranges your groups and chases late payments.', teacher: 'Teaches your groups and gives trial lessons.' };
/** Decisions you can keep for yourself. */
const MAY = [['assistant', 'enquiry', 'Answer new people'], ['assistant', 'place', 'Arrange the groups'], ['assistant', 'leaving', 'Talk to people who want to stop'], ['teacher', 'trial', 'Give trial lessons'], ['teacher', 'tests', 'Prepare their own students for tests']] as const;

export function TeamTab({ w, apply, home, go, report }: { w: World; apply: (w: World) => void; home: () => void; go: (t: string) => void; report: (r: { world: World; result: Result }) => void }) {
  const [who, setWho] = useState<number>(), [role, setRole] = useState<Role>(), [offer, setOffer] = useState(1), [half, setHalf] = useState(true), [sure, setSure] = useState(false);
  const p = w.staff.find((s) => s.id === who), block = hireBlock(w), busy = hiring(w);
  const post = busy && 'on' in busy ? busy : undefined, forWho = (busy as { ctx: { role?: string } } | undefined)?.ctx.role === 'teacher' ? 'a teacher' : 'an assistant';
  const Hiring = () => (
    <div className="hiring">
      {busy && <><p><b>{post ? `Your job post for ${forWho} is out.` : 'Three people want the job.'}</b><small>{post ? `Answers by ${showDate(post.on)}` : ''}</small></p>
        <ol className="hire"><li className="done">Job posted</li><li className={post ? 'on' : 'done'}>People answer</li><li className={post ? '' : 'on'}>You choose</li><li>They start</li></ol>
        {!post && <div className="actions"><button className="primary" onClick={home}>Choose now</button></div>}</>}
      {!busy && block && <><p className="muted">{block}.</p>{!w.business.registeredOn && !w.business.registerDoneOn && <div className="actions"><button onClick={() => go('business')}>Register in Money</button></div>}</>}
      {!busy && !block && <><div className="actions"><button className="primary" onClick={() => setRole('assistant')}>Hire an assistant</button><button className="primary" onClick={() => setRole('teacher')}>Hire a teacher</button></div></>}
    </div>);
  const hours = role === 'assistant' ? (half ? num(w, 'staff.assistantHours') / 2 : num(w, 'staff.assistantHours')) : undefined, wage = role ? offers(w, role, hours)[offer]! : 0;
  const seek = role && <Sheet title="Post a job" onClose={() => setRole(undefined)}>
        <h2>Post a job for {role === 'teacher' ? 'a teacher' : 'an assistant'}</h2>
        <p className="muted">{DOES[role]}</p>
        {role === 'assistant' && <><h3>How many hours a week?</h3><div className="picks">{[true, false].map((x) => <button key={String(x)} aria-pressed={half === x} onClick={() => setHalf(x)}>{num(w, 'staff.assistantHours') / (x ? 2 : 1)} hours</button>)}</div></>}
        <h3>What do you offer?</h3>
        <div className="picks">{offers(w, role, hours).map((n, i) => <button key={i} aria-pressed={offer === i} onClick={() => setOffer(i)}><Money n={n} /></button>)}</div>
        <p className="muted small">{role === 'teacher' ? 'A lesson' : 'A month'}{['. Weaker people answer.', ', the usual pay.', '. Better people answer.'][offer]}</p>
        <Verdict a={hireAdvice(w, role, wage, hours)} />
        <div className="actions"><button className="primary" onClick={() => { const next = lookFor(w, role, wage, hours), on = next.scheduled.find((x) => x.def === 'applicants')?.on; setRole(undefined); report({ world: next, result: { title: 'Your job post is up', text: `People answer by ${on ? showDate(on) : 'next week'}. Then you choose.`, causes: [], tone: 'good' } }); }}>Post the job</button></div>
      </Sheet>;
  return (
    <main>
      <h1>Team</h1>
      <Section title={w.staff.length ? 'Who works for you' : 'Nobody works for you yet'}>
        {w.staff.length > 0 && <ul className="list">{w.staff.map((s) => { const groups = openGroups(w).filter((g) => g.teacher === s.id).length, load = s.role === 'teacher' ? groups / 6 : s.minutes / 60 / (s.hours ?? num(w, 'staff.assistantHours')); return (
          <li key={s.id}><button className="rowbtn" onClick={() => setWho(s.id)}><span className="with"><Figure id={s.id} size={54} tone={s.mood >= 58 ? 'good' : s.mood >= 42 ? 'mid' : 'bad'} ring={load * 100} /><span>{s.name}<small>{roleName(s.role)}{s.role === 'teacher' ? groups > 0 && `, ${groups} ${groups === 1 ? 'group' : 'groups'}` : `, ${s.hours ?? num(w, 'staff.assistantHours')} hours a week`}</small>{s.role === 'teacher' && !groups && <small className="bad">{mayPlace(w) ? `Waits for a group of ${num(w, 'rule.teacher')}` : 'Has no group. Give them one in People'}</small>}</span></span><Money n={s.wage} /></button></li>); })}</ul>}
        <Hiring />
      </Section>
      <TeamMonth w={w} />
      {w.staff.length > 0 && <Fold title="They may decide">
        {MAY.filter(([r]) => w.staff.some((s) => s.role === r)).map(([, k, label]) => <label key={k} className="row check"><span>{label}</span><input type="checkbox" checked={w.leave?.[k] !== false} onChange={(e) => apply(setLeave(w, { [k]: e.target.checked }))} /></label>)}
        {mayPlace(w) && <><h3>Rules for groups</h3>
          <Stepper label="Students for a room" unit="" value={num(w, 'rule.room')} min={1} max={num(w, 'group.max') + 1} onChange={(n) => apply(setAssumption(w, 'rule.room', n))} />
          <Stepper label="Students for a hired teacher" unit="" value={num(w, 'rule.teacher')} min={1} max={num(w, 'group.max') + 1} onChange={(n) => apply(setAssumption(w, 'rule.teacher', n))} />
          <p className="muted small">Smaller groups are online, and you teach until then. Nobody moves if it would lose money.</p></>}
      </Fold>}
      {seek}
      {p && <Sheet title={p.name} onClose={() => { setWho(undefined); setSure(false); }}>
        <header className="card-top"><h2>{p.name}</h2><Figure id={p.id} size={84} tone={p.mood >= 58 ? 'good' : p.mood >= 42 ? 'mid' : 'bad'} ring={100} /></header>
        <p>{roleName(p.role)} since {showDate(p.from, true)}. {p.about}. {p.mood >= 58 ? 'Seems happy here.' : p.mood >= 42 ? 'Has been quiet lately.' : 'Looks at the clock a lot.'}{p.offUntil && p.offUntil >= w.date && ` Away until ${showDate(p.offUntil)}.`}</p>
        {(p.seen || daysBetween(p.from, w.date) > 30) && <dl className="stats"><div><dt>With people</dt><dd>{trait(p.warm)}</dd></div>{p.role === 'teacher' && <div><dt>Teaching</dt><dd>{trait(p.skill)}</dd></div>}<div><dt>This week</dt><dd className="num">{Math.round(p.minutes / 6) / 10} h</dd></div></dl>}
        {p.role === 'teacher' && record(w, p.id, '').all > 0 && <p><b>{record(w, p.id, '').met} of {record(w, p.id, '').all}</b> of their students reached their goal.</p>}
        {p.role === 'teacher' && <ul className="list">{openGroups(w).filter((g) => g.teacher === p.id).map((g) => <li key={g.id}>{groupName(w, g)}, {g.place}</li>)}</ul>}
        {p.role === 'teacher' && !openGroups(w).some((g) => g.teacher === p.id) && <p className="muted">No groups yet. Open a group in People and change its teacher, or choose them when you place a student.</p>}
        {!sure ? <div className="actions"><button onClick={() => { apply(payMore(w, p.id, 10)); setWho(undefined); }}>Pay 10% more</button><button className="quiet" onClick={() => setSure(true)}>Let them go</button></div>
          : <><p>You pay <Money n={partingCost(w, p)} /> on top of what they are owed. The rest of the team will notice.</p><div className="actions"><button className="danger" onClick={() => { apply(letGo(w, p.id)); setWho(undefined); setSure(false); }}>Let {p.name.split(' ')[0]} go</button><button className="quiet" onClick={() => setSure(false)}>Cancel</button></div></>}
      </Sheet>}
    </main>
  );
}
