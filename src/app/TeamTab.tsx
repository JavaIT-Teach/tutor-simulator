import { useState } from 'react';
import type { Result, Run, World } from '../engine/types';
import { TASKS, type Role, type TaskId } from '../data/sops';
import { num, onTask, openGroups, groupName } from '../engine/core';
import { all, basic, current, pickVersion, saveSop, switchSop } from '../engine/sop';
import { partingCost } from '../engine/office';
import { hireBlock, hiring, letGo, lookFor, offers, payMore, roleName, trait } from '../engine/staff';
import { record } from '../engine/results';
import { daysBetween, showDate } from '../engine/dates';
import { Figure, Icon } from './art';
import { Review } from './Review';
import { SopEditor } from './SopEditor';
import { brief, patterns } from '../engine/report';
import { TeamMonth, Verdict } from './Advice';
import { hireAdvice } from '../engine/advice';
import { setLeave } from '../engine/cards';
import { ReportBox, Trace } from './Trace';
import { Money, Section, Sheet, T } from './ui';

export function TeamTab({ w, apply, home, go, report, at }: { at?: { task: TaskId; step?: number }; w: World; apply: (w: World) => void; home: () => void; go: (t: string) => void; report: (r: { world: World; result: Result }) => void }) {
  const [open, setOpen] = useState<TaskId | undefined>(at?.task), [who, setWho] = useState<number>(), [role, setRole] = useState<Role>(), [offer, setOffer] = useState(1), [half, setHalf] = useState(true), [sure, setSure] = useState(false);
  const p = w.staff.find((s) => s.id === who), block = hireBlock(w), busy = hiring(w);
  const post = busy && 'on' in busy ? busy : undefined, forWho = (busy as { ctx: { role?: string } } | undefined)?.ctx.role === 'teacher' ? 'a teacher' : 'an assistant';
  const jobs = (x: (typeof w.staff)[number]) => (x.role === 'teacher' ? openGroups(w).filter((g) => g.teacher === x.id).length : TASKS.filter((t) => t.role === 'assistant' && w.sops[t.id]?.on).length);
  const Hiring = () => (
    <div className="hiring">
      {busy && <><p><b>{post ? `Your job post for ${forWho} is out.` : 'Three people want the job.'}</b><small>{post ? `Nobody is hired yet. People answer by ${showDate(post.on)}. Press Continue until then.` : 'Nobody is hired until you choose one.'}</small></p>
        <ol className="hire"><li className="done">Job posted</li><li className={post ? 'on' : 'done'}>People answer</li><li className={post ? '' : 'on'}>You choose</li><li>They start</li></ol>
        {!post && <div className="actions"><button className="primary" onClick={home}>Choose now</button></div>}</>}
      {!busy && block && <><p className="muted">{block}.</p>{!w.business.registeredOn && !w.business.registerDoneOn && <div className="actions"><button onClick={() => go('business')}>Register in Money</button></div>}</>}
      {!busy && !block && <><div className="actions"><button className="primary" onClick={() => setRole('assistant')}>Hire an assistant</button><button className="primary" onClick={() => setRole('teacher')}>Hire a teacher</button></div>
        <p className="muted small">You post a job, three people answer within days, and you choose one. An assistant does messages and payments. A teacher takes over groups.</p></>}
    </div>);
  const hours = role === 'assistant' ? (half ? num(w, 'staff.assistantHours') / 2 : num(w, 'staff.assistantHours')) : undefined, wage = role ? offers(w, role, hours)[offer]! : 0;
  const seek = role && <Sheet title="Post a job" onClose={() => setRole(undefined)}>
        <h2>Post a job for {role === 'teacher' ? 'a teacher' : 'an assistant'}</h2>
        {role === 'assistant' && <><h3>How many hours a week?</h3><div className="picks">{[true, false].map((x) => <button key={String(x)} aria-pressed={half === x} onClick={() => setHalf(x)}>{num(w, 'staff.assistantHours') / (x ? 2 : 1)} hours</button>)}</div></>}
        <h3>What do you offer?</h3>
        <div className="picks">{offers(w, role, hours).map((n, i) => <button key={i} aria-pressed={offer === i} onClick={() => setOffer(i)}><Money n={n} /></button>)}</div>
        <p className="muted small">{role === 'teacher' ? 'For one lesson. ' : 'A month. '}{['Below the usual pay. Weaker people answer, and later.', 'About the usual pay.', 'Above the usual pay. Better people answer.'][offer]}</p>
        <Verdict a={hireAdvice(w, role, wage, hours)} />
        <div className="actions"><button className="primary" onClick={() => { const next = lookFor(w, role, wage, hours), on = next.scheduled.find((x) => x.def === 'applicants')?.on; setRole(undefined); report({ world: next, result: { title: 'Your job post is up', text: `Nobody is hired yet. People answer by ${on ? showDate(on) : 'next week'}. Press Continue, and you will choose between them.`, causes: [], tone: 'good' } }); }}>Post the job</button></div>
        <p className="muted small">You pay nothing until someone starts.</p>
      </Sheet>;
  if (open) return <><TaskPage w={w} t={open} first={at?.task === open ? at.step : undefined} apply={apply} back={() => { setOpen(undefined); scrollTo(0, 0); }} status={busy ? post ? `Your job post is out. People answer by ${showDate(post.on)}.` : 'People have answered your job post. Choose one on Home.' : undefined} hire={!block && !busy ? setRole : undefined} />{seek}</>;
  return (
    <main>
      <h1>Team</h1>
      <Section title={w.staff.length ? 'Who works for you' : 'Nobody works for you yet'}>
        {w.staff.length > 0 && <ul className="list">{w.staff.map((s) => { const groups = openGroups(w).filter((g) => g.teacher === s.id).length, load = s.role === 'teacher' ? groups / 6 : s.minutes / 60 / (s.hours ?? num(w, 'staff.assistantHours')); return (
          <li key={s.id}><button className="rowbtn" onClick={() => setWho(s.id)}><span className="with"><Figure id={s.id} size={54} tone={s.mood >= 58 ? 'good' : s.mood >= 42 ? 'mid' : 'bad'} ring={load * 100} /><span>{s.name}<small>{roleName(s.role)}{s.role === 'teacher' ? groups > 0 && `, ${groups} ${groups === 1 ? 'group' : 'groups'}` : jobs(s) > 0 && `, does ${jobs(s)} of 5 jobs`}</small>{!jobs(s) && <small className="bad">{s.role === 'teacher' ? 'Has no group. Give them one in People' : 'Has nothing to do. Switch jobs on below'}</small>}</span></span><Money n={s.wage} /></button></li>); })}</ul>}
        <Hiring />
      </Section>
      <TeamMonth w={w} />
      {w.staff.length > 0 && <Section title="They may decide without you">
        {w.staff.some((s) => s.role === 'assistant') && <label className="row check"><span>Give new students a group<small>Only a running group that suits them. Everything else still comes to you</small></span><input type="checkbox" checked={w.leave?.place !== false} onChange={(e) => apply(setLeave(w, { place: e.target.checked }))} /></label>}
        {w.staff.some((s) => s.role === 'teacher') && <label className="row check"><span>Prepare their own students for tests<small>You still see every result</small></span><input type="checkbox" checked={w.leave?.tests !== false} onChange={(e) => apply(setLeave(w, { tests: e.target.checked }))} /></label>}
      </Section>}
      <Review w={w} apply={apply} />
      <Section title="Work and steps">
        <ul className="list tasks">{TASKS.map((t) => { const s = w.sops[t.id], on = onTask(w, t.id), last = w.runs.filter((r) => r.task === t.id && r.state !== 'open').slice(-8); return (
          <li key={t.id}><button className="rowbtn" onClick={() => { setOpen(t.id); scrollTo(0, 0); }}>
            <span className="with"><i className={`bead ${on ? 'money' : 'idle'}`}><Icon name={t.icon} size={18} /></i><span>{t.name}<small>{on ? `Your ${t.role} does it` : s?.on ? `Waiting for ${t.role === 'teacher' ? 'a teacher' : 'an assistant'}` : 'You do it. Steps are ready'}</small></span></span>
            <span className="last" role="img" aria-label={last.length ? `Last ${last.length}: ${last.filter((r) => r.state === 'ok').length} went well` : 'Not done yet'}>{last.map((r) => <i key={r.id} className={r.state} />)}</span></button></li>); })}</ul>
      </Section>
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

function TaskPage({ w, t, first, apply, back, status, hire }: { w: World; t: TaskId; apply: (w: World) => void; back: () => void; status?: string; hire?: (r: Role) => void; first?: number }) {
  const [edit, setEdit] = useState<number | true | undefined>(first), [run, setRun] = useState<Run>();
  const task = TASKS.find((x) => x.id === t)!, sop = w.sops[t], v = current(sop), steps = v?.steps ?? basic(w, t), runs = w.runs.filter((r) => r.task === t).slice(-12).reverse();
  if (edit) return <SopEditor w={w} t={t} start={steps} first={edit === true ? undefined : edit} back={() => { setEdit(undefined); scrollTo(0, 0); }} save={(x) => { apply(saveSop(w, t, x)); setEdit(undefined); scrollTo(0, 0); }} />;
  const bad = patterns(w, t), has = (id?: number) => id !== undefined && all(steps).some((s) => s.id === id), change = (id?: number) => { setRun(undefined); setEdit(has(id) ? id : true); scrollTo(0, 0); };
  const nobody = !w.staff.some((s) => s.role === task.role), most = Math.max(1, ...(sop?.versions.map((x) => x.runs) ?? []));
  return (
    <main>
      <button className="link" onClick={back}>‹ Team</button>
      <h1>{task.name}</h1>
      {nobody && <div className="alert"><p><b>No {task.role} works for you yet.</b> You still do this yourself. These steps start when you hire one.</p>{status ? <p>{status}</p> : hire ? <button className="primary" onClick={() => hire(task.role)}>Hire {task.role === 'teacher' ? 'a teacher' : 'an assistant'}</button> : <p>Register as a sole trader before you hire.</p>}</div>}
      <section className="panel">
        <label className="row check"><span><b>{task.role === 'teacher' ? 'Teachers follow these steps' : 'Your assistant does this'}</b><small>{nobody ? `You have no ${task.role} yet` : sop?.on ? 'They follow your steps exactly' : 'Off: it comes to you'}</small></span><input type="checkbox" checked={!!sop?.on} onChange={(e) => apply(switchSop(w, t, e.target.checked))} /></label>
        <SopEditor w={w} t={t} start={steps} view fails={v?.fails} onPick={(id) => setEdit(id)} />
        <div className="actions"><button className="primary" onClick={() => { setEdit(true); scrollTo(0, 0); }}>Change the steps</button></div>
      </section>
      {bad.list.length > 0 && <Section title="What keeps going wrong">
        <p className="muted">From the last {bad.of} {bad.of === 1 ? 'report' : 'reports'} on version {v?.n}.</p>
        <ul className="list keeps">{bad.list.map((x, i) => <li key={i}><b><T>{x.text ?? 'Not one step'}</T></b><span className="count"><i style={{ width: `${x.n / bad.of * 100}%` }} /></span><small>{x.n} of {bad.of}</small><p>{x.said}</p><p className="fix">{x.fix}</p>{has(x.step) && <button className="link" onClick={() => change(x.step)}>Change this step</button>}</li>)}</ul>
      </Section>}
      <Review w={w} apply={apply} />
      {sop && <Section title="Versions">
        <ul className="list versions">{sop.versions.slice().reverse().map((x) => <li key={x.n}>
          <div className="row"><span>Version {x.n}<small>{showDate(x.from, true)}, {x.runs} {x.runs === 1 ? 'time' : 'times'}</small></span>{x.n === sop.use ? <i className="tag mine">in use</i> : <button className="link" onClick={() => apply(pickVersion(w, t, x.n))}>Use this one</button>}</div>
          <div className="split" role="img" aria-label={`${x.ok} went well, ${x.failed} went wrong, ${x.passed} passed to you`} style={{ width: `${Math.max(12, x.runs / most * 100)}%` }}><i className="ok" style={{ flexGrow: x.ok }} /><i className="boss" style={{ flexGrow: x.passed }} /><i className="failed" style={{ flexGrow: x.failed }} /></div>
          {x.runs > 0 && <small>{x.ok} went well, {x.failed} went wrong{x.passed > 0 && `, ${x.passed} came to you`}</small>}</li>)}</ul>
      </Section>}
      {runs.length > 0 && <Section title="Lately"><ul className="list">{runs.map((r) => <li key={r.id}><button className="rowbtn" onClick={() => setRun(r)}><span className="with"><i className={`dot ${r.state}`} /><span>{w.students.find((s) => s.id === r.sid)?.name ?? 'A lesson'}<small>{r.state === 'open' ? 'Still going' : brief(w, r)}</small></span></span><time>{showDate(r.on)}</time></button></li>)}</ul></Section>}
      {run && <Sheet title="What happened" onClose={() => setRun(undefined)}>
        <h2>{w.students.find((s) => s.id === run.sid)?.name ?? 'The lesson'}</h2>
        <p>{run.state === 'open' ? `Still going. The next step is on ${showDate(run.on)}.` : `${(run.end ?? '').replace(/\.$/, '')}.`} <span className="muted">Version {run.v}, {w.staff.find((s) => s.id === run.staff)?.name ?? 'someone who left'}.</span></p>
        {run.state === 'failed' ? <ReportBox w={w} run={run} change={change} open /> : <Trace run={run} />}
      </Sheet>}
    </main>
  );
}
