import { owedLessons } from '../engine/solo';
import { useEffect, useRef, useState } from 'react';
import type { Card, Result, World } from '../engine/types';
import { activeStudents, canTeach, daysIn, cash, cashRunsOut, holiday, isOff, monthlyPicture, unpaid } from '../engine/core';
import { addDays, daysBetween, dayOf, showDate, weekday } from '../engine/dates';
import { upcoming } from '../engine/sim';
import { adResult, nextRoi, percent, roi } from '../engine/market';
import { viewCard } from '../engine/cards';
import { findEvent } from '../engine/effects';
import { running as plansOf } from '../engine/meeting';
import { NAMES, measure, progress, showGoal } from '../engine/quest';
import { Figure, Icon, Room, Runway, Sign, Thing, moodTone } from './art';
import { Notes } from './Advice';
import { Climb } from './Results';
import { Money, Short, T, Tags, calm } from './ui';

export function outlook(w: World): { word: string; text: string; tone: 'good' | 'mid' | 'bad' } {
  const end = cashRunsOut(w);
  if (cash(w) < 0) return { word: 'In trouble', text: 'You owe more than you have.', tone: 'bad' };
  if (!end) return { word: 'Steady', text: 'At this pace, cash does not run out.', tone: 'good' };
  const d = daysBetween(w.date, end);
  return { word: `Until ${showDate(end)}`, text: `At this pace, cash lasts until about ${showDate(end, true)}.`, tone: d < 60 ? 'bad' : 'mid' };
}

/** The one number that says if an advert paid. */
function Roi({ w, id }: { w: World; id: number }) {
  const a = w.campaigns.find((x) => x.id === id); if (!a) return null;
  const r = adResult(w, a), n = roi(r), next = nextRoi(w, a, r);
  return <><p className="big"><b className={`num ${n > 0 ? 'good' : n < 0 ? 'bad' : ''}`}>{percent(n)}</b> ROI so far</p><p className="muted small">{n > 0 ? 'It paid for itself.' : n === 0 ? 'You got your money back.' : <><Money n={r.spent - r.earned} /> short so far.</>}{next ? ` Next month: ${percent(next.roi)}.` : ''}</p></>;
}

/** How a talk is going, as four bars. */
const GOING = ['Going badly', 'Not convinced', 'Thinking', 'Ready'];
const Going = ({ n }: { n: number }) => <p className={`going g${n}`}><i aria-hidden>{[1, 2, 3, 4].map((k) => <em key={k} className={k <= n ? 'on' : ''} />)}</i>{GOING[n - 1]}</p>;

/** What came of the last choice, in one line. The reasons are one tap away. */
function Told({ r, more }: { r: Result; more: () => void }) {
  return <button className={`told ${r.tone ?? ''}`} onClick={more} aria-label={`${r.title}. See why`}><Icon name={r.tone === 'good' ? 'up' : r.tone === 'bad' ? 'down' : 'do'} size={20} /><span><T>{r.title}</T></span><i aria-hidden>›</i></button>;
}
function CardBox({ w, card, count, onChoose }: { w: World; card: Card; count: number; onChoose: (id: string) => void }) {
  const v = viewCard(w, card), talk = card.def === 'talk' ? w.talks.find((t) => t.id === card.ctx.tid) : undefined;
  const s = w.students.find((x) => x.id === (card.ctx.sid ?? talk?.sid)), who = s?.id ?? Number(card.ctx.cid ?? talk?.cid ?? card.ctx.wid ?? 0), known = s?.status === 'active' || s?.status === 'paused';
  const pic = (id: number) => [...w.staff, ...w.candidates].find((x) => x.id === id)?.face;
  // a story card always says where it came from
  const why = findEvent(w, card.def) ? card.causes[0]?.label : undefined;
  // the answer is marked, then the card leaves; a second tap cannot answer the next card by mistake
  const [picked, setPicked] = useState<string>(), [past, setPast] = useState(false), [every, setEvery] = useState(false), done = useRef(false);
  const answer = (id: string) => { if (done.current) return; done.current = true; if (calm()) { onChoose(id); return; } setPicked(id); setTimeout(() => onChoose(id), 260); };
  // at most four answers at first: the best one, the first two and the last. The others are one tap away
  const list = v.choices, few = every || list.length < 5 || card.def === 'runner' ? list : list.filter((c, i) => i < 2 || c.best !== undefined || (card.def === 'place' && i === list.findIndex((x) => /^(room|online):/.test(x.id))) || (talk ? c.id === 'decide' : i === list.length - 1));
  return (
    <article className={`card${picked ? ' leaving' : ''}`}>
      <header className="card-top">
        <div>{count > 1 && <p className="dots" role="img" aria-label={`${count} things are waiting`}>{Array.from({ length: Math.min(count, 6) }, (_, i) => <i key={i} className={i ? '' : 'on'} />)}</p>}<h2><T>{v.title}</T></h2></div>
        {who ? <Figure id={who} face={pic(who)} size={76} ring={known ? s!.progress : undefined} tone={known ? moodTone(s!) : undefined} /> : <Thing name={v.dept} />}
      </header>
      {v.quote && <blockquote><T>{`“${v.quote}”`}</T></blockquote>}
      {v.facts && <ul className="facts">{v.facts.map(([k, t]) => <li key={k + t}><Icon name={k} size={18} /><T>{t}</T></li>)}</ul>}
      {v.lines && <div className="chat" aria-live="polite">{v.lines.length > 2 && !past && <button className="dotmore" aria-label="Show the earlier talk" onClick={() => setPast(true)}>•••</button>}{v.lines.slice(past ? 0 : -2).map((l, i) => <p key={`${l.text}${i}`} className={l.note ? 'aside' : l.me ? 'me' : ''}>{l.me && <Sign text={l.text} size={20} />}<T>{l.text}</T></p>)}</div>}
      {v.level && <Going n={v.level} />}
      {v.body && <p className={v.lines ? 'muted' : ''}><Short>{v.body}</Short></p>}
      {card.def === 'adReport' && <Roi w={w} id={Number(card.ctx.ad)} />}
      {['soon', 'ready'].includes(card.def) && s && <Climb w={w} s={s} />}
      {['goal', 'missed', 'projectEnd'].includes(card.def) && card.causes.length > 0 && <ul className="why">{card.causes.filter((c) => card.def !== 'projectEnd' || (c.points && c.label !== 'Starting chance')).slice(0, 4).map((c, i) => <li key={i} className={(c.points ?? 0) >= 0 ? 'good' : 'bad'}><Icon name={(c.points ?? 0) >= 0 ? 'up' : 'down'} size={17} /><span>{c.label}</span></li>)}</ul>}
      {v.views && <ul className="views">{v.views.map((x) => <li key={x.role}><Figure id={x.id} face={pic(x.id)} size={52} /><p><b>{x.name}</b> <small>{x.role}</small><br />“{x.text}”</p></li>)}</ul>}
      {why && !v.views && <p className="muted small">Why: {why}</p>}
      {v.stats && <dl className="stats">{v.stats.map(([k, x]) => <div key={k}><dt>{k}</dt><dd className="num"><T>{x}</T></dd></div>)}</dl>}
      {!!v.asks?.length && <div className="asks"><small>{v.left === 1 ? 'One more question' : 'Ask first, two questions'}</small><div>{v.asks.map((a) => <button key={a.id} onClick={() => { if (!done.current) onChoose(a.id); }}>{a.label}</button>)}</div></div>}
      <div className="choices">
        {few.map((c) => (
          <button key={c.id} disabled={!!c.locked} className={`${c.best !== undefined ? 'best' : ''}${picked === c.id ? ' picked' : ''}`} onClick={() => answer(c.id)}>
            {c.best !== undefined && <em className="ribbon"><Icon name="star" size={15} />Best fit{c.best && `: ${c.best}`}</em>}
            {c.who ? <i className="sign pic"><Figure id={c.who} face={pic(c.who)} size={56} /></i> : <Sign text={c.label} />}
            <div><span><T>{c.label}</T></span>
            {c.locked ? <span className="tags"><small><Icon name="lock" size={16} /><T>{c.locked}</T></small></span> : c.hint && <Tags hint={c.hint} />}</div>
          </button>
        ))}
        {few.length < list.length && <button className="quiet" onClick={() => setEvery(true)}>{list.length - few.length} more ways</button>}
      </div>
    </article>
  );
}

/** The next three weeks as a strip that slides left as days pass. */
function Strip({ w }: { w: World }) {
  const next = upcoming(w, 20);
  return (
    <div className="strip" aria-hidden="true">
      {Array.from({ length: 21 }, (_, i) => {
        const d = addDays(w.date, i), marks = next.filter((n) => n.date === d);
        return (
          <div key={d} className={`day${i === 0 ? ' now' : ''}${weekday(d) === 0 || holiday(d) ? ' rest' : ''}`}>
            <span>{'SMTWTFS'[weekday(d)]}</span><b className="num">{dayOf(d)}</b>
            <i>{[...new Set(marks.map((m) => m.kind))].map((k) => <em key={k} className={k} />)}</i>
          </div>
        );
      })}
    </div>
  );
}

/** Cash at the end of each week so far, and a straight line forward. */
function curve(w: World) {
  const net = monthlyPicture(w).net / 30.4, now = cash(w), from = Math.min(120, Math.max(14, daysIn(w)));
  const past = Array.from({ length: 18 }, (_, i) => { const d = addDays(w.date, -Math.round(from * (1 - i / 17))); return w.ledger.reduce((s, e) => (e.paidOn && !e.void && e.paidOn <= d ? s + e.amount : s), 0); });
  const first = past.find((v) => v) ?? now;
  return { past: past.map((v) => v || first), next: Array.from({ length: 12 }, (_, i) => now + net * 15 * (i + 1)) };
}
/** What came in and went out since the last look, rising from the balance. */
function Change({ w }: { w: World }) {
  const now = cash(w), was = useRef(now), [list, setList] = useState<{ id: number; n: number }[]>([]), next = useRef(0);
  useEffect(() => {
    const n = now - was.current; was.current = now;
    if (!n || calm()) return;
    const id = next.current++; setList((l) => [...l.slice(-2), { id, n }]);
    const t = setTimeout(() => setList((l) => l.filter((x) => x.id !== id)), 1100);
    return () => clearTimeout(t);
  }, [now]);
  return <span className="floats" aria-hidden="true">{list.map((x) => <i key={x.id} className={x.n > 0 ? 'good' : 'bad'}>{x.n > 0 ? '+' : ''}<Money n={x.n} /></i>)}</span>;
}
/** The big goal, how far you are and how long you have. */
function Goal({ w }: { w: World }) {
  const q = w.quest, now = q && measure(w, q.kind), extra = [...new Set((w.twists ?? []).map((t) => t.label))], plans = plansOf(w); if (!q && !extra.length && !plans.length) return null;
  return <section className="panel quest">
    {q && <><div className="row"><h2>{q.title}</h2><time>{daysBetween(w.date, q.until)} days left</time></div>
      <progress value={progress(w, q)} max={1} aria-label={`${q.title}: ${Math.round(progress(w, q) * 100)}%`} />
      <p className="row small"><span>{NAMES[q.kind]}</span><b className={`num ${q.how === 'keep' ? (now! >= q.goal ? 'good' : 'bad') : ''}`}><T>{showGoal(q.kind, now!)}</T> {q.how === 'keep' ? '/ stay above ' : 'of '}<T>{showGoal(q.kind, q.goal)}</T></b></p></>}
    {plans.length > 0 && <><h2 className={q ? 'sub' : ''}>Plans running</h2><ul className="list">{plans.map((p) => <li key={p.id} className="row"><span>{p.title}<small>{p.who}{p.bad ? ', in trouble' : ''}</small></span><time>{p.days} days</time></li>)}</ul></>}
    {extra.length > 0 && <p className="muted small">In the city now: {extra.join(', ').toLowerCase()}.</p>}
  </section>;
}
const KIND = { money: 'coin', cost: 'coin', life: 'sun', key: 'goal' } as const;

export function Home({ w, onChoose, go, running, told, more }: { told?: Result; more: () => void; w: World; onChoose: (card: number, id: string) => void; go: (t: string) => void; running: boolean }) {
  const owe = owedLessons(w), o = outlook(w), m = monthlyPicture(w), owed = unpaid(w).reduce((s, e) => s + e.amount, 0), c = curve(w);
  const card = w.inbox[0];
  const next = upcoming(w, 45).filter((u, i, all) => u.kind !== 'cost' || all.findIndex((x) => x.kind === 'cost') === i).slice(0, 3);
  return (
    <main className="home">
      {told && !running && <Told r={told} more={more} />}
      {card
        ? <CardBox key={card.id} w={w} card={card} count={w.inbox.length} onChoose={(id) => onChoose(card.id, id)} />
        : <div className="stage"><Strip w={w} /><Room w={w} moving={running} /><p className="clear">{isOff(w) ? `You are off until ${showDate(w.me.offUntil!)}.` : hintFor(w, go)}</p></div>}
      <section className="panel top">
        <div className="row"><p className="cash"><Money n={cash(w)} glide /><Change w={w} /></p><b className={`pill ${o.tone}`}>{o.word}</b></div>
        {owe >= Math.max(1, cash(w)) * 0.1 && <p className="muted small"><Money n={owe} /> of it is for lessons you still owe.</p>}
        <Runway past={c.past} next={c.next} label={o.text} />
        <dl className="stats">
          <div><dt>A month</dt><dd className={m.net < 0 ? 'bad' : 'good'}><Money n={m.net} glide /></dd></div>
          <div><dt>Students</dt><dd className="num">{activeStudents(w).length}</dd></div>
          <div><dt>{owed ? 'Owed to you' : 'Energy'}</dt><dd className="num">{owed ? <Money n={owed} /> : Math.round(w.me.energy)}</dd></div>
        </dl>
      </section>
      <Goal w={w} />
      {!card && <Notes w={w} go={go} />}
      {!card && <section className="panel">
        <h2>Coming up</h2>
        <ul className="list next">{next.map((u, i) => <li key={i} className="row"><span><i className={`bead ${u.kind}`}><Icon name={KIND[u.kind]} size={17} /></i><T>{u.label}</T></span><time>{showDate(u.date)}</time></li>)}</ul>
      </section>}
    </main>
  );
}

function hintFor(w: World, go: (t: string) => void) {
  const link = (tab: string, t: string) => <button className="link" onClick={() => go(tab)}>{t}</button>;
  if (w.job.status === 'employed' && (!canTeach(w) || w.business.registeredOn)) return <>{link('you', 'Your job and your plan')}</>;
  if (!w.business.registeredOn && !w.business.registerDoneOn) return <>Next step: {link('business', 'register')}.</>;
  const post = w.scheduled.find((x) => x.def === 'applicants');
  if (post) return <>People answer your job post by {showDate(post.on)}.</>;
  if (w.students.some((s) => s.status === 'waiting') && w.business.registeredOn) return <>{link('people', 'People are waiting')}.</>;
  if (!w.students.some((s) => s.status === 'active')) return <>No students yet. {link('city', 'Advertise')}.</>;
  return null;
}
