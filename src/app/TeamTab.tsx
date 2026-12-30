import { useState } from 'react';
import type { Run, World } from '../engine/types';
import { TASKS, type Role, type TaskId } from '../data/sops';
import { num, onTask, openGroups, groupName } from '../engine/core';
import { basic, current, pickVersion, saveSop, switchSop } from '../engine/sop';
import { partingCost } from '../engine/office';
import { hireBlock, hiring, letGo, lookFor, offers, payMore, roleName, trait } from '../engine/staff';
import { daysBetween, showDate } from '../engine/dates';
import { Figure, Icon } from './art';
import { Review } from './Review';
import { SopEditor } from './SopEditor';
import { Trace } from './Trace';
import { Money, Section, Sheet } from './ui';

export function TeamTab({ w, apply, home }: { w: World; apply: (w: World) => void; home: () => void }) {
  const [open, setOpen] = useState<TaskId>(), [who, setWho] = useState<number>(), [role, setRole] = useState<Role>(), [sure, setSure] = useState(false);
  const p = w.staff.find((s) => s.id === who), block = hireBlock(w), busy = hiring(w);
  if (open) return <TaskPage w={w} t={open} apply={apply} back={() => { setOpen(undefined); scrollTo(0, 0); }} />;
  return (
    <main>
      <h1>Team</h1>
      <Section title={w.staff.length ? 'People' : 'Only you so far'}>
        {w.staff.length > 0 && <ul className="list">{w.staff.map((s) => { const groups = openGroups(w).filter((g) => g.teacher === s.id).length, load = s.role === 'teacher' ? groups / 6 : s.minutes / 60 / num(w, 'staff.assistantHours'); return (
          <li key={s.id}><button className="rowbtn" onClick={() => setWho(s.id)}><span className="with"><Figure id={s.id} size={54} tone={s.mood >= 58 ? 'good' : s.mood >= 42 ? 'mid' : 'bad'} ring={load * 100} /><span>{s.name}<small>{roleName(s.role)}{s.role === 'teacher' && `, ${groups} ${groups === 1 ? 'group' : 'groups'}`}</small></span></span><Money n={s.wage} /></button></li>); })}</ul>}
        {!w.staff.length && <p className="muted">Every message, payment and lesson is yours. Someone can take work over, but they do exactly what your steps say.</p>}
        {busy ? <p className="row"><span>{busy.def === 'applicants' && 'on' in busy ? `People are answering. Ready by ${showDate(busy.on)}.` : 'Three people are waiting for your answer.'}</span>{!('on' in busy) && <button onClick={home}>See them</button>}</p>
          : block ? <p className="muted small">{block}.</p>
            : <div className="actions"><button onClick={() => setRole('assistant')}>Find an assistant</button><button onClick={() => setRole('teacher')}>Find a teacher</button></div>}
      </Section>
      <Review w={w} apply={apply} />
      <Section title="Work and steps">
        <ul className="list tasks">{TASKS.map((t) => { const s = w.sops[t.id], on = onTask(w, t.id), last = w.runs.filter((r) => r.task === t.id && r.state !== 'open').slice(-8); return (
          <li key={t.id}><button className="rowbtn" onClick={() => { setOpen(t.id); scrollTo(0, 0); }}>
            <span className="with"><i className={`bead ${on ? 'money' : 'idle'}`}><Icon name={t.icon} size={18} /></i><span>{t.name}<small>{on ? `Your ${t.role} does it` : s?.on ? `Waiting for ${t.role === 'teacher' ? 'a teacher' : 'an assistant'}` : 'You do it. Steps are ready'}</small></span></span>
            <span className="last" role="img" aria-label={last.length ? `Last ${last.length}: ${last.filter((r) => r.state === 'ok').length} went well` : 'Not done yet'}>{last.map((r) => <i key={r.id} className={r.state} />)}</span></button></li>); })}</ul>
      </Section>
      {role && <Sheet title="Find someone" onClose={() => setRole(undefined)}>
        <h2>{role === 'teacher' ? 'Find a teacher' : 'Find an assistant'}</h2>
        <p className="muted">{role === 'teacher' ? 'Paid for each lesson.' : `About ${num(w, 'staff.assistantHours')} hours a week, paid monthly.`} What you offer decides who answers.</p>
        <div className="choices">{offers(w, role).map((n, i) => <button key={n} onClick={() => { apply(lookFor(w, role, n)); setRole(undefined); }}><span><Money n={n} /> {role === 'teacher' ? 'a lesson' : 'a month'}</span><span className="tags"><small><Icon name="people" size={16} />{['Below the usual', 'About the usual', 'Above the usual'][i]}</small></span></button>)}</div>
      </Sheet>}
      {p && <Sheet title={p.name} onClose={() => { setWho(undefined); setSure(false); }}>
        <header className="card-top"><h2>{p.name}</h2><Figure id={p.id} size={84} tone={p.mood >= 58 ? 'good' : p.mood >= 42 ? 'mid' : 'bad'} ring={100} /></header>
        <p>{roleName(p.role)} since {showDate(p.from, true)}. {p.about}. {p.mood >= 58 ? 'Seems happy here.' : p.mood >= 42 ? 'Has been quiet lately.' : 'Looks at the clock a lot.'}{p.offUntil && p.offUntil >= w.date && ` Away until ${showDate(p.offUntil)}.`}</p>
        {(p.seen || daysBetween(p.from, w.date) > 30) && <dl className="stats"><div><dt>With people</dt><dd>{trait(p.warm)}</dd></div>{p.role === 'teacher' && <div><dt>Teaching</dt><dd>{trait(p.skill)}</dd></div>}<div><dt>This week</dt><dd className="num">{Math.round(p.minutes / 6) / 10} h</dd></div></dl>}
        {p.role === 'teacher' && <ul className="list">{openGroups(w).filter((g) => g.teacher === p.id).map((g) => <li key={g.id}>{groupName(w, g)}, {g.place}</li>)}</ul>}
        {p.role === 'teacher' && !openGroups(w).some((g) => g.teacher === p.id) && <p className="muted">No groups yet. Open a group in People and change its teacher, or choose them when you place a student.</p>}
        {!sure ? <div className="actions"><button onClick={() => { apply(payMore(w, p.id, 10)); setWho(undefined); }}>Pay 10% more</button><button className="quiet" onClick={() => setSure(true)}>Let them go</button></div>
          : <><p>You pay <Money n={partingCost(w, p)} /> on top of what they are owed. The rest of the team will notice.</p><div className="actions"><button className="danger" onClick={() => { apply(letGo(w, p.id)); setWho(undefined); setSure(false); }}>Let {p.name.split(' ')[0]} go</button><button className="quiet" onClick={() => setSure(false)}>Cancel</button></div></>}
      </Sheet>}
    </main>
  );
}

function TaskPage({ w, t, apply, back }: { w: World; t: TaskId; apply: (w: World) => void; back: () => void }) {
  const [edit, setEdit] = useState<number | true>(), [run, setRun] = useState<Run>();
  const task = TASKS.find((x) => x.id === t)!, sop = w.sops[t], v = current(sop), steps = v?.steps ?? basic(w, t), runs = w.runs.filter((r) => r.task === t).slice(-12).reverse();
  if (edit) return <SopEditor w={w} t={t} start={steps} first={edit === true ? undefined : edit} back={() => { setEdit(undefined); scrollTo(0, 0); }} save={(x) => { apply(saveSop(w, t, x)); setEdit(undefined); scrollTo(0, 0); }} />;
  const nobody = !w.staff.some((s) => s.role === task.role), most = Math.max(1, ...(sop?.versions.map((x) => x.runs) ?? []));
  return (
    <main>
      <button className="link" onClick={back}>‹ Team</button>
      <h1>{task.name}</h1>
      <section className="panel">
        <label className="row check"><span><b>{task.role === 'teacher' ? 'Teachers follow these steps' : 'Your assistant does this'}</b><small>{nobody ? `You have no ${task.role} yet` : sop?.on ? 'They follow your steps exactly' : 'Off: it comes to you'}</small></span><input type="checkbox" checked={!!sop?.on} onChange={(e) => apply(switchSop(w, t, e.target.checked))} /></label>
        <SopEditor w={w} t={t} start={steps} view fails={v?.fails} onPick={(id) => setEdit(id)} />
        <div className="actions"><button className="primary" onClick={() => { setEdit(true); scrollTo(0, 0); }}>Change the steps</button></div>
      </section>
      <Review w={w} apply={apply} />
      {sop && <Section title="Versions">
        <ul className="list versions">{sop.versions.slice().reverse().map((x) => <li key={x.n}>
          <div className="row"><span>Version {x.n}<small>{showDate(x.from, true)}, {x.runs} {x.runs === 1 ? 'time' : 'times'}</small></span>{x.n === sop.use ? <i className="tag mine">in use</i> : <button className="link" onClick={() => apply(pickVersion(w, t, x.n))}>Use this one</button>}</div>
          <div className="split" role="img" aria-label={`${x.ok} went well, ${x.failed} went wrong, ${x.passed} passed to you`} style={{ width: `${Math.max(12, x.runs / most * 100)}%` }}><i className="ok" style={{ flexGrow: x.ok }} /><i className="boss" style={{ flexGrow: x.passed }} /><i className="failed" style={{ flexGrow: x.failed }} /></div>
          {x.runs > 0 && <small>{x.ok} went well, {x.failed} went wrong{x.passed > 0 && `, ${x.passed} came to you`}</small>}</li>)}</ul>
      </Section>}
      {runs.length > 0 && <Section title="Lately"><ul className="list">{runs.map((r) => <li key={r.id}><button className="rowbtn" onClick={() => setRun(r)}><span className="with"><i className={`dot ${r.state}`} /><span>{w.students.find((s) => s.id === r.sid)?.name ?? 'A lesson'}<small>{r.state === 'open' ? 'Still going' : r.end}</small></span></span><time>{showDate(r.on)}</time></button></li>)}</ul></Section>}
      {run && <Sheet title="What happened" onClose={() => setRun(undefined)}>
        <h2>{w.students.find((s) => s.id === run.sid)?.name ?? 'The lesson'}</h2>
        <p>{run.state === 'open' ? `Still going. The next step is on ${showDate(run.on)}.` : `${(run.end ?? '').replace(/\.$/, '')}.`} <span className="muted">Version {run.v}, {w.staff.find((s) => s.id === run.staff)?.name ?? 'someone who left'}.</span></p>
        <Trace run={run} />
      </Sheet>}
    </main>
  );
}
