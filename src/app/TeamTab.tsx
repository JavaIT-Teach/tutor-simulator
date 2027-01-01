import { useState } from 'react';
import type { Result, Role, Staff, World } from '../engine/types';
import { startHours, ROLES, branches, canAdvertise, crewOf, crewPay, districtName, managerOf, siteOf, num, openGroups, groupName } from '../engine/core';
import { AD_BUDGETS, adSpent, moveManager, needs, onFilm, setAdBudget, setCrew, teamByPlace } from '../engine/leaders';
import { partingCost } from '../engine/office';
import { hireBlock, hiring, letGo, lookFor, offers, payMore, roleName, trait } from '../engine/staff';
import { record } from '../engine/results';
import { daysBetween, showDate } from '../engine/dates';
import { Figure, Icon } from './art';
import { TeamMonth, Verdict } from './Advice';
import { hireAdvice } from '../engine/advice';
import { agencyAdvice } from '../engine/chain';
import { RepBranch, Sales } from './Sales';
import { busyOf, lonely } from '../engine/sales';
import { helpedBy } from '../engine/support';
import { BehindNow, Helps } from './Support';
import { Books, Next, WhyFail } from './Pros';
import { mayPlace } from '../engine/auto';
import { setAssumption, setLeave } from '../engine/cards';
import { Fold, Money, Section, Sheet, Stepper } from './ui';

const DOES: Record<Role, string> = { support: 'Helps students who fall behind, and stands in when a teacher is away.', assistant: 'Wins people over, keeps your students and solves their problems.', teacher: 'Teaches your groups and gives trial lessons.', marketing: 'Asks people to be filmed, posts the videos and runs your adverts.', hr: 'Hires people, trains the weak ones and replaces those who stay weak.', manager: 'Runs one branch: cleaner, security, teachers and repairs.', finance: 'Does the tax papers, shows where money is lost and what to do.', sales: 'Leads the account reps: how many students each one takes, and where.', head: 'Finds out why students fail, trains teachers, offers fixes.' };
const JOBS = ['assistant', 'sales', 'teacher', 'support', 'manager', 'marketing', 'head', 'hr', 'finance'] as const;
/** Decisions you can keep for yourself. */
const MAY = [['assistant', 'enquiry', 'Answer new people'], ['assistant', 'place', 'Arrange the groups'], ['assistant', 'leaving', 'Talk to people who want to stop'], ['assistant', 'refer', 'Send students to a better branch or teacher'], ['assistant', 'reps', 'Move and hire account reps when needed'], ['assistant', 'goal', 'Talk to students after a test'], ['assistant', 'debts', 'Split payments that stay late'], ['teacher', 'trial', 'Give trial lessons'], ['teacher', 'tests', 'Prepare their own students for tests'], ['support', 'stand', 'Teach when a teacher is away'], ['teacher', 'support', 'Send students to a support teacher'], ['head', 'support', 'Send students to a support teacher'], ['marketing', 'film', 'Ask people to be filmed'], ['marketing', 'ads', 'Run adverts inside the budget'], ['hr', 'hire', 'Hire teachers without asking'], ['hr', 'quits', 'Talk to staff who want to leave'], ['hr', 'coach', 'Train weak people'], ['hr', 'swap', 'Replace teachers and account reps who stay weak'], ['manager', 'cover', 'Find substitute teachers'], ['manager', 'crew', 'Hire a cleaner and security, replace broken things']] as const;
/** Everybody shares this one. */
const DAILY = 'Solve small daily problems';

export function TeamTab({ w, apply, home, go, report }: { w: World; apply: (w: World) => void; home: () => void; go: (t: string) => void; report: (r: { world: World; result: Result }) => void }) {
  const [who, setWho] = useState<number>(), [role, setRole] = useState<Role>(), [offer, setOffer] = useState(1), [share, setShare] = useState(w.staff.some((s) => s.role === 'assistant') ? 1 : 4), [sure, setSure] = useState(false), [list, setList] = useState(false), [at, setAt] = useState<number>();
  const p = w.staff.find((s) => s.id === who), block = hireBlock(w, 'hr') === 'You have one already' ? hireBlock(w) : hireBlock(w, 'hr'), busy = hiring(w);
  const post = busy && 'on' in busy ? busy : undefined, forRole = (busy as { ctx: { role?: string } } | undefined)?.ctx.role as Role | undefined;
  const Hiring = () => (
    <div className="hiring">
      {busy && <><p><b>{post ? `Your job post for ${ROLES[forRole ?? 'assistant'].a} is out.` : 'Three people want the job.'}</b><small>{post ? `Answers by ${showDate(post.on)}` : ''}</small></p>
        <ol className="hire"><li className="done">Job posted</li><li className={post ? 'on' : 'done'}>People answer</li><li className={post ? '' : 'on'}>You choose</li><li>They start</li></ol>
        {!post && <div className="actions"><button className="primary" onClick={home}>Choose now</button></div>}</>}
      {!busy && block && <><p className="muted">{block}.</p>{!w.business.registeredOn && !w.business.registerDoneOn && <div className="actions"><button onClick={() => go('business')}>Register in Money</button></div>}</>}
      {!busy && !block && <><div className="actions"><button className="primary" onClick={() => setList(true)}><Icon name="plus" size={19} />Hire somebody</button></div></>}
    </div>);
  const hours = role === 'assistant' ? num(w, 'staff.assistantHours') / share : undefined, wage = role ? offers(w, role, hours)[offer]! : 0, open = branches(w).filter((x) => !managerOf(w, x)), spots = branches(w), where = role === 'manager' ? (open.includes(at) ? at : open[0]) : role === 'assistant' && spots.length ? (spots.includes(at) ? at : lonely(w)[0] ?? spots[0]) : undefined;
  const stop = role && hireBlock(w, role, where);
  const verdict = (r: Role) => { const h = r === 'assistant' ? (w.staff.some((s) => s.role === r) ? num(w, 'staff.assistantHours') : startHours(w)) : undefined; return hireAdvice(w, r, offers(w, r, h)[1]!, h, r === 'manager' ? open[0] : undefined); };
  const choice = list && <Sheet title="Hire somebody" onClose={() => setList(false)}>
    <h2>Who do you need?</h2>
    <ul className="list">{JOBS.map((r) => { const no = hireBlock(w, r, r === 'manager' ? open[0] : undefined), a = verdict(r); return <li key={r}><button className="rowbtn" disabled={!!no} onClick={() => { setList(false); setOffer(1); setRole(r); }}><span>{ROLES[r].name}<small>{DOES[r]}</small></span><b className={`small ${no ? 'muted' : a.tone === 'mid' ? '' : a.tone}`}>{no ?? a.word}</b></button></li>; })}
      <li><button className="rowbtn" onClick={() => { setList(false); go('growth'); }}><span>Expansion agency<small>Says where to open the next branch, and when to wait.</small></span><b className={`small ${w.agency ? 'muted' : agencyAdvice(w).tone}`}>{w.agency ? 'Works for you' : agencyAdvice(w).word}</b></button></li></ul>
  </Sheet>;
  const seek = role && <Sheet title="Post a job" onClose={() => setRole(undefined)}>
        <h2>Post a job for {ROLES[role].a}</h2>
        <p className="muted">{DOES[role]}</p>
        {role === 'assistant' && <><h3>How many hours a week?</h3><div className="picks">{[4, 2, 1].map((x) => <button key={x} aria-pressed={share === x} onClick={() => setShare(x)}>{num(w, 'staff.assistantHours') / x} hours</button>)}</div></>}
        {role === 'manager' && open.length > 1 && <><h3>Which branch?</h3><div className="picks">{open.map((x) => <button key={x ?? 0} aria-pressed={where === x} onClick={() => setAt(x)}>{districtName(siteOf(w, x).base)}</button>)}</div></>}
        {role === 'assistant' && spots.length > 1 && <><h3>Which branch?</h3><div className="picks">{spots.map((x) => <button key={x ?? 0} aria-pressed={where === x} onClick={() => setAt(x)}>{districtName(siteOf(w, x).base)}</button>)}</div></>}
        <h3>What do you offer?</h3>
        <div className="picks">{offers(w, role, hours).map((n, i) => <button key={i} aria-pressed={offer === i} onClick={() => setOffer(i)}><Money n={n} /></button>)}</div>
        <p className="muted small">{role === 'teacher' ? 'A lesson' : 'A month'}{['. Weaker people answer.', ', the usual pay.', '. Better people answer.'][offer]}</p>
        <Verdict a={hireAdvice(w, role, wage, hours, where)} />
        {stop ? <><p className="bad"><b>You cannot post this yet.</b> {stop}.</p>{/trader|company/i.test(stop) && <div className="actions"><button className="primary" onClick={() => { setRole(undefined); go('business'); }}>Open Money</button></div>}</>
          : <div className="actions"><button className="primary" onClick={() => { const next = lookFor(w, role, wage, hours, where), on = next.scheduled.find((x) => x.def === 'applicants')?.on; setRole(undefined); report({ world: next, result: { title: 'Your job post is up', text: `People answer by ${on ? showDate(on) : 'next week'}. Press Continue on Home until then.`, causes: [], tone: 'good' } }); }}>Post the job</button></div>}
      </Sheet>;
  // a short list needs no folders
  const places = teamByPlace(w), sorted = places.length > 1 && w.staff.length > 5;
  const row = (s: Staff, also: string[] = []) => { const groups = openGroups(w).filter((g) => g.teacher === s.id).length, load = s.role === 'teacher' ? groups / 6 : s.role === 'assistant' ? Math.min(1, busyOf(w, s)) : s.role === 'support' ? Math.min(1, helpedBy(w, s.id).length / num(w, 'support.most')) : 1; return (
          <li key={s.id}><button className="rowbtn" onClick={() => setWho(s.id)}><span className="with"><Figure id={s.id} face={s.face} size={54} tone={s.mood >= 58 ? 'good' : s.mood >= 42 ? 'mid' : 'bad'} ring={load * 100} /><span>{s.name}<small>{roleName(s.role)}{s.role === 'teacher' ? groups > 0 && `, ${groups} ${groups === 1 ? 'group' : 'groups'}` : s.role === 'manager' ? (!sorted && managerOf(w, s.at) === s ? `, ${districtName(siteOf(w, s.at).base)}` : '') : s.role === 'support' ? `, helps ${helpedBy(w, s.id).length} of ${num(w, 'support.most')}` : s.role === 'assistant' && `, ${s.hours ?? num(w, 'staff.assistantHours')} hours a week`}</small>{s.role === 'manager' && managerOf(w, s.at) !== s && <small className="bad">Has no branch</small>}{also.length > 0 && <small>Also in {also.join(', ')}</small>}{s.role === 'teacher' && !groups && <small className="bad">{mayPlace(w) ? `Waits for a group of ${num(w, 'rule.teacher')}` : 'Has no group. Give them one in People'}</small>}</span></span><Money n={s.wage} /></button></li>);
  };
  return (
    <main>
      <h1>Team</h1>
      <Section title={w.staff.length ? 'Who works for you' : 'Nobody works for you yet'}>
        {!sorted ? w.staff.length > 0 && <ul className="list">{w.staff.map((s) => row(s))}</ul>
          : places.map((c) => { const sad = c.people.filter((x) => x.s.mood < 42).length; return <Fold key={c.id} title={c.name} aside={<span className="muted small">{c.people.length} {c.people.length === 1 ? 'person' : 'people'}{sad > 0 && <b className="bad">, {sad} unhappy</b>}</span>}><ul className="list">{c.people.map((x) => row(x.s, x.also))}</ul></Fold>; })}
        <Hiring />
      </Section>
      <BehindNow w={w} apply={apply} hire={hireBlock(w, 'support') ? undefined : () => { setOffer(1); setRole('support'); }} />
      <Sales w={w} apply={apply} pick={setWho} hire={(r, x) => { setOffer(1); setShare(1); setAt(x); setRole(r); }} />
      <Next w={w} pick={(p) => { if (p === 'agency') go('growth'); else if (p === 'accountant') go('business'); else { setOffer(1); setRole(p); } }} />
      <TeamMonth w={w} />
      {w.staff.length > 0 && <Fold title="They may decide">
        {MAY.filter(([r, k], i, all) => w.staff.some((s) => s.role === r) && !all.slice(0, i).some(([q, j]) => j === k && w.staff.some((s) => s.role === q))).map(([, k, label]) => <label key={k} className="row check"><span>{label}</span><input type="checkbox" checked={w.leave?.[k] !== false} onChange={(e) => apply(setLeave(w, { [k]: e.target.checked }))} /></label>)}
        <label className="row check"><span>{DAILY}</span><input type="checkbox" checked={w.leave?.daily !== false} onChange={(e) => apply(setLeave(w, { daily: e.target.checked }))} /></label>
        {mayPlace(w) && <><h3>Rules for groups</h3>
          <Stepper label="Students for a room" unit="" value={num(w, 'rule.room')} min={1} max={num(w, 'group.max') + 1} onChange={(n) => apply(setAssumption(w, 'rule.room', n))} />
          <Stepper label="Students for a hired teacher" unit="" value={num(w, 'rule.teacher')} min={1} max={num(w, 'group.max') + 1} onChange={(n) => apply(setAssumption(w, 'rule.teacher', n))} />
          <p className="muted small">Smaller groups are online, and you teach until then. Nobody moves if it would lose money.</p></>}
      </Fold>}
      {choice}
      {seek}
      {p && <Sheet title={p.name} onClose={() => { setWho(undefined); setSure(false); }}>
        <header className="card-top"><h2>{p.name}</h2><Figure id={p.id} face={p.face} size={96} tone={p.mood >= 58 ? 'good' : p.mood >= 42 ? 'mid' : 'bad'} ring={100} /></header>
        <p>{roleName(p.role)} since {showDate(p.from, true)}. {p.about}. {p.mood >= 58 ? 'Seems happy here.' : p.mood >= 42 ? 'Has been quiet lately.' : 'Looks at the clock a lot.'}{p.offUntil && p.offUntil >= w.date && ` Away until ${showDate(p.offUntil)}.`}</p>
        {(p.seen || daysBetween(p.from, w.date) > 30) && <dl className="stats"><div><dt>With people</dt><dd>{trait(p.warm)}</dd></div>{(p.role === 'teacher' || p.role === 'support') && <div><dt>Teaching</dt><dd>{trait(p.skill)}</dd></div>}{!['teacher', 'assistant', 'support'].includes(p.role) && <div><dt>At the job</dt><dd>{trait(p.skill)}</dd></div>}{p.role === 'teacher' && <div><dt>This week</dt><dd className="num">{Math.round(p.minutes / 6) / 10} h</dd></div>}</dl>}
        {p.role === 'assistant' && <RepBranch w={w} p={p} apply={apply} />}
        {p.role === 'support' && <Helps w={w} id={p.id} apply={apply} report={(r) => { setWho(undefined); report(r); }} />}
        {p.role === 'marketing' && <Director w={w} apply={apply} />}
        {p.role === 'hr' && <Wanted w={w} />}
        {p.role === 'finance' && <Books w={w} go={(t) => { setWho(undefined); go(t); }} report={(r) => { setWho(undefined); report(r); }} />}
        {p.role === 'head' && <WhyFail w={w} report={(r) => { setWho(undefined); report(r); }} />}
        {p.role === 'manager' && <Branch w={w} id={p.id} apply={apply} />}
        {p.role === 'teacher' && record(w, p.id, '').all > 0 && <p><b>{record(w, p.id, '').met} of {record(w, p.id, '').all}</b> of their students reached their goal.</p>}
        {p.role === 'teacher' && <ul className="list">{openGroups(w).filter((g) => g.teacher === p.id).map((g) => <li key={g.id}>{groupName(w, g)}, {g.place}</li>)}</ul>}
        {p.role === 'teacher' && !openGroups(w).some((g) => g.teacher === p.id) && <p className="muted">No groups yet. Open a group in People and change its teacher, or choose them when you place a student.</p>}
        {!sure ? <div className="actions"><button onClick={() => { apply(payMore(w, p.id, 10)); setWho(undefined); }}>Pay 10% more</button><button className="quiet" onClick={() => setSure(true)}>Let them go</button></div>
          : <><p>You pay <Money n={partingCost(w, p)} /> on top of what they are owed. The rest of the team will notice.</p><div className="actions"><button className="danger" onClick={() => { apply(letGo(w, p.id)); setWho(undefined); setSure(false); }}>Let {p.name.split(' ')[0]} go</button><button className="quiet" onClick={() => setSure(false)}>Cancel</button></div></>}
      </Sheet>}
    </main>
  );
}

function Director({ w, apply }: { w: World; apply: (w: World) => void }) {
  const f = onFilm(w);
  return <><dl className="stats"><div><dt>Agreed to be filmed</dt><dd className="num">{f.students + f.teachers}</dd></div><div><dt>Said no</dt><dd className="num">{f.no}</dd></div><div><dt>Followers</dt><dd className="num">{w.business.audience}</dd></div></dl>
    {!canAdvertise(w) && <p className="muted small">Your contract does not allow posts and adverts yet.</p>}
    <h3>Adverts, at most a month</h3><div className="picks">{AD_BUDGETS.map((n) => <button key={n} aria-pressed={(w.adBudget ?? 0) === n} onClick={() => apply(setAdBudget(w, n))}>{n ? <Money n={n} /> : 'Nothing'}</button>)}</div>
    <p className="muted small"><Money n={adSpent(w)} /> spent this month. They skip an advert that should not pay off. Results are in City, Marketing.</p></>;
}
function Wanted({ w }: { w: World }) {
  const list = needs(w);
  return <><h3>Who you need now</h3>{list.length ? <ul className="list">{list.map((n, i) => <li key={i}>{ROLES[n.role].name}<small>{n.why}</small></li>)}</ul> : <p className="muted">Nobody. Your team is the right size.</p>}
    <p className="muted small">They hire teachers and account reps, and replace people who leave. They ask you before every new monthly salary.</p></>;
}
export function Branch({ w, id, apply }: { w: World; id: number; apply: (w: World) => void }) {
  const p = w.staff.find((s) => s.id === id)!, runs = managerOf(w, p.at) === p, free = branches(w).filter((x) => !managerOf(w, x));
  return <>{runs ? <><h3>{districtName(siteOf(w, p.at).base)}</h3><CrewBox w={w} at={p.at} apply={apply} /></> : <p className="bad">They have no branch to run.</p>}
    {free.length > 0 && <div className="actions">{free.map((x) => <button key={x ?? 0} onClick={() => apply(moveManager(w, id, x))}>Move to {districtName(siteOf(w, x).base)}</button>)}</div>}</>;
}
/** The people who work in one branch. */
export function CrewBox({ w, at, apply }: { w: World; at?: number; apply: (w: World) => void }) {
  const c = crewOf(w, at);
  return <>{([['cleaner', 'Cleaner', 'Better lessons in a clean room'], ['guard', 'Security', 'Parents feel safer']] as const).map(([k, t, why]) => <label key={k} className="row check"><span>{t}<small>{why}, <Money n={crewPay(w, k)} /> a month</small></span><input type="checkbox" checked={c[k]} onChange={(e) => apply(setCrew(w, k, e.target.checked, at))} /></label>)}</>;
}
