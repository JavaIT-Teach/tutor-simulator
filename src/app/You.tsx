import { useState } from 'react';
import type { World } from '../engine/types';
import { canAdvertise, cashRunsOut, num, prepNeeded, week } from '../engine/core';
import { giveNotice, noticeEnd, setPlan } from '../engine/cards';
import { spareHours } from '../engine/advice';
import { enquiryRate } from '../engine/sim';
import { showDate } from '../engine/dates';
import { Ring } from './art';
import { Section, Stepper, T } from './ui';

const tone = (v: number) => (v >= 55 ? 'good' : v >= 35 ? 'mid' : 'bad');

export function You({ w, apply }: { w: World; apply: (w: World) => void }) {
  const [sure, setSure] = useState(false);
  const k = week(w), p = w.plan, restNeed = num(w, 'time.restNeed'), prep = prepNeeded(w);
  const room = (v: number) => v + Math.max(0, Math.floor(k.rest));
  const bars: [string, number, string][] = [['Job', k.job, 'b1'], ['Extra work', k.extra, 'b2'], ['Lessons', k.lessons, 'b3'], ['Messages and team', k.admin, 'b8'], ['Preparation', k.prep, 'b4'], ['Outreach', k.outreach, 'b5'], ['Family', k.family, 'b6'], ['Training your team', k.coach, 'b2'], ['Rest', Math.max(0, k.rest), 'b7']];
  const spare = spareHours(w), rate = (o: number) => enquiryRate({ ...w, plan: { ...p, outreach: o } }).rate, more = Math.max(0.05, (rate(p.outreach + 3) - rate(p.outreach)) * 30);
  const now = cashRunsOut(w), end = noticeEnd(w), then = cashRunsOut(w, end);
  return (
    <main>
      <h1>{w.setup.name || 'You'}</h1>
      <section className="gauges"><Ring label="Energy" value={w.me.energy} tone={tone(w.me.energy)} /><Ring label="Health" value={w.me.health} tone={tone(w.me.health)} /><Ring label="Home" value={w.me.family} tone={tone(w.me.family)} /></section>
      <Section title="Your week">
        <div className="weekbar" role="img" aria-label={bars.filter(([, v]) => v > 0).map(([t, v]) => `${t} ${Math.round(v)} hours`).join(', ')}>{bars.map(([t, v, c]) => v > 0 && <i key={t} className={c} style={{ flexGrow: v }} />)}</div>
        <ul className="legend">{bars.filter(([, v]) => v > 0).map(([t, v, c]) => <li key={t}><i className={c} />{t} <b className="num">{Math.round(v * 10) / 10}</b></li>)}</ul>
        <Stepper label="Preparation" value={p.prep} max={room(p.prep)} onChange={(n) => apply(setPlan(w, { ...p, prep: n }))} />
        <Stepper label="Outreach" value={p.outreach} max={room(p.outreach)} onChange={(n) => apply(setPlan(w, { ...p, outreach: n }))} />
        <Stepper label="Family" value={p.family} max={room(p.family)} onChange={(n) => apply(setPlan(w, { ...p, family: n }))} />
        {w.staff.length > 0 && <Stepper label="Train your team" value={p.coach ?? 0} max={room(p.coach ?? 0)} onChange={(n) => apply(setPlan(w, { ...p, coach: n }))} />}
        {spare >= 4 && <div className="fixes"><h3>You have {spare} hours to spare</h3>
          {canAdvertise(w) && <button onClick={() => apply(setPlan(w, { ...p, outreach: p.outreach + 3 }))}><b>3 more hours finding students</b><small>About {more < 0.95 ? '1 more enquiry every ' + Math.max(2, Math.round(1 / more)) + ' months' : `${Math.round(more)} more ${Math.round(more) === 1 ? 'enquiry' : 'enquiries'} a month`}</small></button>}
          <button onClick={() => apply(setPlan(w, { ...p, prep: p.prep + 3 }))}><b>3 more hours on your own course</b><small>{p.prep < prep ? 'Better lessons at once' : 'Better lessons, slowly'}</small></button>
          {w.staff.length > 0 && <button onClick={() => apply(setPlan(w, { ...p, coach: (p.coach ?? 0) + 2 }))}><b>2 hours training your team</b><small>They get better, slowly</small></button>}
        </div>}
        <p className="muted small">{k.rest < restNeed ? <b className="bad">Too little rest. Your energy will fall.</b> : ''} {prep > 0 && `Groups need ${Math.round(prep * 10) / 10} h of preparation.`} {!canAdvertise(w) && 'Your contract does not allow outreach yet.'}</p>
      </Section>
      {!!w.quests?.length && <Section title={`Big goals, ${w.quests.filter((q) => q.won).length} won`}>
        <ul className="list">{w.quests.slice(-8).reverse().map((q, i) => <li key={i} className="row"><span>{q.title}<small><T>{q.goal}</T></small></span><b className={q.won ? 'good' : 'bad'}>{q.won ? 'Won' : 'Lost'}</b></li>)}</ul>
      </Section>}
      <Section title="Your job">
        {w.job.status === 'left' && <p>{w.setup.hasJob ? `You left on ${showDate(w.job.endsOn!, true)}. You work for yourself now.` : 'You work for yourself.'}</p>}
        {w.job.status === 'notice' && <p>Notice given. Your last day is {showDate(w.job.endsOn!, true)}.</p>}
        {w.job.status === 'employed' && <>
          <p>If you give notice today, your last day is <b>{showDate(end, true)}</b>. {then ? <>With nothing else coming in, cash would last until about <b>{showDate(then, true)}</b>.</> : 'Cash would still hold.'}</p>
          {!now && <p className="muted small">If you stay, cash does not run out.</p>}
          {sure ? <div className="actions"><button className="danger" onClick={() => { apply(giveNotice(w)); setSure(false); }}>Yes, give notice</button><button className="quiet" onClick={() => setSure(false)}>Not yet</button></div>
            : <button onClick={() => setSure(true)}>Give notice</button>}
        </>}
      </Section>
    </main>
  );
}
