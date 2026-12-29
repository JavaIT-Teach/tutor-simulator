import type { Card, World } from '../engine/types';
import { activeStudents, cash, cashRunsOut, holiday, isOff, monthlyPicture, unpaid } from '../engine/core';
import { addDays, daysBetween, dayOf, showDate, weekday } from '../engine/dates';
import { upcoming } from '../engine/sim';
import { viewCard } from '../engine/cards';
import { Money, Section, T } from './ui';

export function outlook(w: World): { word: string; text: string; tone: 'good' | 'mid' | 'bad' } {
  const end = cashRunsOut(w);
  if (cash(w) < 0) return { word: 'In trouble', text: 'You owe more than you have.', tone: 'bad' };
  if (!end) return { word: 'Steady', text: 'At this pace, cash does not run out.', tone: 'good' };
  const d = daysBetween(w.date, end);
  return { word: d < 60 ? 'Tight' : d < 180 ? 'Watch it' : 'Fine for now', text: `At this pace, cash lasts until about ${showDate(end, true)}.`, tone: d < 60 ? 'bad' : 'mid' };
}

function CardBox({ w, card, count, onChoose }: { w: World; card: Card; count: number; onChoose: (id: string) => void }) {
  const v = viewCard(w, card);
  return (
    <article className="card" key={card.id}>
      {count > 1 && <p className="muted small">1 of {count} things</p>}
      <h2><T>{v.title}</T></h2>
      {v.quote && <blockquote><T>{`“${v.quote}”`}</T></blockquote>}
      {v.lines && <div className="chat" aria-live="polite">{v.lines.map((l, i) => <p key={`${l.text}${i}`} className={l.note ? 'aside' : l.me ? 'me' : ''}><T>{l.text}</T></p>)}</div>}
      <p className={v.lines ? 'muted' : ''}><T>{v.body}</T></p>
      {v.stats && <dl className="stats">{v.stats.map(([k, x]) => <div key={k}><dt>{k}</dt><dd className="num"><T>{x}</T></dd></div>)}</dl>}
      <div className="choices">
        {v.choices.map((c) => (
          <button key={c.id} disabled={!!c.locked} onClick={() => onChoose(c.id)}>
            <span><T>{c.label}</T></span>
            {(c.locked || c.hint) && <small><T>{c.locked ?? c.hint!}</T></small>}
          </button>
        ))}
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

export function Home({ w, onChoose, go }: { w: World; onChoose: (card: number, id: string) => void; go: (t: string) => void }) {
  const o = outlook(w), m = monthlyPicture(w), owed = unpaid(w).reduce((s, e) => s + e.amount, 0);
  const card = w.inbox[0];
  const next = upcoming(w, 45).filter((u, i, all) => u.kind !== 'cost' || all.findIndex((x) => x.kind === 'cost') === i).slice(0, 5);
  const latest = w.log.slice(-4).reverse();
  return (
    <main>
      <section className="top">
        <p className={`status ${o.tone}`}><b>{o.word}.</b> {o.text}</p>
        <p className="cash"><Money n={cash(w)} glide /></p>
        <dl className="stats">
          <div><dt>A usual month</dt><dd className={m.net < 0 ? 'bad' : 'good'}><Money n={m.net} glide /></dd></div>
          <div><dt>Students</dt><dd className="num">{activeStudents(w).length}</dd></div>
          <div><dt>{owed ? 'Owed to you' : 'Energy'}</dt><dd className="num">{owed ? <Money n={owed} /> : Math.round(w.me.energy)}</dd></div>
        </dl>
      </section>
      <Strip w={w} />
      {card
        ? <CardBox w={w} card={card} count={w.inbox.length} onChoose={(id) => onChoose(card.id, id)} />
        : <p className="clear">{isOff(w) ? `You are off until ${showDate(w.me.offUntil!)}.` : 'Nothing needs you right now.'} {hintFor(w, go)}</p>}
      <Section title="Coming next">
        <ul className="list">{next.map((u, i) => <li key={i} className="row"><span><em className={`dot ${u.kind}`} /><T>{u.label}</T></span><time>{showDate(u.date)}</time></li>)}</ul>
      </Section>
      <Section title="Lately" aside={<button className="link" onClick={() => go('history')}>All history</button>}>
        <ul className="list">{latest.map((l) => <li key={l.id} className="row"><span><T>{l.title}</T></span><time>{showDate(l.date)}</time></li>)}</ul>
      </Section>
    </main>
  );
}

function hintFor(w: World, go: (t: string) => void) {
  const link = (tab: string, t: string) => <button className="link" onClick={() => go(tab)}>{t}</button>;
  if (w.job.status === 'employed') return <>When you are ready to leave, {link('you', 'give notice')}.</>;
  if (!w.business.registeredOn && !w.business.registerDoneOn) return <>Before you can take paying students, {link('business', 'register')}.</>;
  if (w.students.some((s) => s.status === 'waiting') && w.business.registeredOn) return <>People are waiting. {link('people', 'Find them a place')}.</>;
  if (!w.students.some((s) => s.status === 'active') && w.plan.outreach < 6) return <>Few people know about you yet. {link('you', 'Give outreach more hours')}.</>;
  return null;
}
