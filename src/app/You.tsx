import { useState } from 'react';
import type { Result, World } from '../engine/types';
import { showDate } from '../engine/dates';
import { ending, endings, sellPrice, settleDown, story, type EndKind } from '../engine/grow';
import { canAdvertise, money, num, prepNeeded, week, working } from '../engine/core';
import { setPlan } from '../engine/cards';
import { spareHours } from '../engine/advice';
import { enquiryRate } from '../engine/sim';
import { Ring } from './art';
import { Path, Work } from './Work';
import { Life } from './Life';
import { Section, Sheet, Stepper, T } from './ui';

const tone = (v: number) => (v >= 55 ? 'good' : v >= 35 ? 'mid' : 'bad');

const DONE = { small: 'You chose to stay small', back: 'You went back to a job', sell: 'You sold your business', chain: 'Your business ran without you' } as const;
/** Good ways to settle. None of them ends the game. */
function Endings({ w, report }: { w: World; report: (r: { world: World; result: Result }) => void }) {
  const [kind, setKind] = useState<EndKind>(), e = kind && ending(w, kind), busy = w.inbox.length > 0;
  return <Section title="Where this can lead">
    <ul className="list">{endings(w).map((x) => <li key={x.kind}><button className="rowbtn" onClick={() => setKind(x.kind)}><span>{x.name}<small>{x.need ?? x.short}</small></span>{x.ready && <b className="small good">Ready</b>}</button></li>)}</ul>
    {e && <Sheet title={e.name} onClose={() => setKind(undefined)}>
      <h2>{e.name}</h2><p>{e.short}</p>
      <dl className="lines">{[...story(w), ...(kind === 'sell' && e.ready ? [['A buyer would pay', money(sellPrice(w))] as [string, string]] : [])].map(([t, v]) => <div key={t} className="row"><dt>{t}</dt><dd><b><T>{v}</T></b></dd></div>)}</dl>
      {e.ready && e.warn && <p className="bad">{e.warn}</p>}
      <p className="muted small">{e.need ? <>Still missing: {e.need.charAt(0).toLowerCase() + e.need.slice(1)}.</> : busy ? 'Answer the open messages first.' : 'This closes a chapter. You can play on.'}</p>
      <div className="actions"><button className={e.warn ? 'danger' : 'primary'} disabled={!e.ready || busy} onClick={() => { setKind(undefined); report(settleDown(w, e.kind)); }}>{e.name}</button></div>
    </Sheet>}
  </Section>;
}
export function You({ w, apply, go, report }: { report: (r: { world: World; result: Result }) => void; w: World; apply: (w: World) => void; go: (t: string) => void }) {
  const k = week(w), p = w.plan, restNeed = num(w, 'time.restNeed'), prep = prepNeeded(w);
  const room = (v: number) => v + Math.max(0, Math.floor(k.rest));
  const bars: [string, number, string][] = [['Job', k.job, 'b1'], ['Extra work', k.extra, 'b2'], ['Lessons', k.lessons, 'b3'], ['Messages and team', k.admin, 'b8'], ['Preparation', k.prep, 'b4'], ['Outreach', k.outreach, 'b5'], ['Family', k.family, 'b6'], ['For yourself', k.own, 'b9'], ['Training your team', k.coach, 'b2'], ['Rest', Math.max(0, k.rest), 'b7']];
  const spare = spareHours(w), rate = (o: number) => enquiryRate({ ...w, plan: { ...p, outreach: o } }).rate, more = Math.max(0.05, (rate(p.outreach + 3) - rate(p.outreach)) * 30);
  return (
    <main>
      <h1>{w.setup.name || 'You'}</h1>
      <section className="gauges"><Ring label="Energy" value={w.me.energy} tone={tone(w.me.energy)} /><Ring label="Health" value={w.me.health} tone={tone(w.me.health)} /><Ring label="Home" value={w.me.family} tone={tone(w.me.family)} /></section>
      {w.small ? <Section title="Small, on purpose"><p>Since {showDate(w.small, true)}. A second branch would end it.</p></Section> : <Path w={w} />}
      {working(w) && <Work w={w} apply={apply} go={go} />}
      <Life w={w} apply={apply} />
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
      {!working(w) && <Work w={w} apply={apply} go={go} />}
      {w.real && !working(w) && <Endings w={w} report={report} />}
      {!!w.chapters?.length && <Section title="Finished chapters"><ul className="list">{w.chapters.slice().reverse().map((c, i) => <li key={i} className="row"><span>{DONE[c.kind]}<small>{showDate(c.on, true)}</small></span></li>)}</ul></Section>}
    </main>
  );
}
