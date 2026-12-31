import { useState } from 'react';
import type { Result, World } from '../engine/types';
import { canAdvertise, districtName, num } from '../engine/core';
import { addDays, daysBetween, showDate } from '../engine/dates';
import { everybody, adResult, adResults, channel, freeResults, judge, nextRoi, percent, roi, running, studentWorth, type AdRow } from '../engine/market';
import { setThanks } from '../engine/cards';
import { canAsk, gotText, outcomes } from '../engine/results';
import { Share } from './Results';
import { Icon } from './art';
import { Money, Section, Sheet } from './ui';

const short = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1000 ? `${Math.round(n / 1000)}k` : String(n));
const times = (r: AdRow) => (r.spent ? r.earned / r.spent : 0);
const Back = ({ r, early }: { r: AdRow; early?: boolean }) => <b className={`num ${roi(r) > 0 ? 'good' : roi(r) < 0 && !early ? 'bad' : ''}`}>{percent(roi(r))}</b>;

/** People lost at every step, from seeing an advert to staying. */
function Funnel({ r }: { r: AdRow }) {
  const rows: [string, number, number][] = [['Saw it', r.seen, 0], ['Asked', r.asked, r.seen], ['Came to a trial or joined', r.tried, r.asked], ['Joined', r.joined, r.asked], ['Still with you', r.now, r.joined]], top = Math.max(1, r.asked);
  return <ol className="steps-down">{rows.map(([t, n, of], i) => <li key={t}><span>{t}</span><b className="num">{short(n)}</b><small className="num">{of ? `${i === 1 ? (n / of * 100).toFixed(2) : Math.round(n / of * 100)}%` : ''}</small><i aria-hidden="true"><em className={i ? '' : 'all'} style={{ transform: `scaleX(${i ? n / top : 1})` }} /></i></li>)}</ol>;
}

export function Marketing({ w, apply, report, advertise }: { w: World; apply: (w: World) => void; report: (r: { world: World; result: Result }) => void; advertise: () => void }) {
  const [span, setSpan] = useState(0), [open, setOpen] = useState<number>();
  const since = span ? addDays(w.date, -span) : '', { total: t, by } = adResults(w, since), live = running(w), free = freeResults(w), worth = studentWorth(w), top = Math.max(1, ...by.map((x) => times(x.row)));
  const past = w.campaigns.filter((c) => c.from >= since).slice().reverse(), one = w.campaigns.find((c) => c.id === open), row = one && adResult(w, one), stories = outcomes(w).filter((o) => o.met && (canAsk(w, o) || (o.share === 'yes' && !o.posted))).reverse(), market = num(w, 'price.market');
  const each = (n: number, of: number) => (of ? <Money n={n / of} /> : 'none yet');
  return (
    <>
      <div className="marketing"><div className="actions"><button className="primary" disabled={!canAdvertise(w)} onClick={advertise}>{canAdvertise(w) ? 'Start an advert' : 'Your contract does not allow adverts yet'}</button></div>
      {w.campaigns.length > 0 && <Section title="Did your adverts pay?">
        <div className="picks" role="group" aria-label="Adverts started in">{([[0, 'All time'], [180, '6 months'], [90, '3 months']] as const).map(([n, x]) => <button key={n} aria-pressed={span === n} onClick={() => setSpan(n)}>{x}</button>)}</div>
        {t.spent ? <>
          <p className="big"><Back r={t} /> ROI on your adverts</p>
          <p className="muted small">ROI is what came back beyond the cost. 0% means you only got your money back. +100% means you doubled it.</p>
          <dl className="stats"><div><dt>Spent</dt><dd><Money n={t.spent} /></dd></div><div><dt>Came back</dt><dd><Money n={t.earned} /></dd></div><div><dt>Your hours</dt><dd className="num">{t.hours} h</dd></div>
            <div><dt>One enquiry</dt><dd>{each(t.spent, t.asked)}</dd></div><div><dt>One student</dt><dd>{each(t.spent, t.joined)}</dd></div><div><dt>Became students</dt><dd className="num">{t.asked ? `${Math.round(t.joined / t.asked * 100)}%` : 'none yet'}</dd></div></dl>
          <Funnel r={t} />
          <p className="muted small">“Came back” is money these students have really paid, before rooms, tax and your time.{worth && <> An average student has paid you <Money n={worth.paid} />. An advert that finds one for less than that can pay off.</>}</p>
        </> : <p className="muted">No adverts started in this time.</p>}
      </Section>}
      {!w.campaigns.length && <p className="muted">You have not advertised yet. When you do, this page shows what each advert cost, how many asked and joined, and how much money came back.</p>}

      {by.length > 0 && <Section title="Channel by channel"><ul className="list back">{by.map(({ ch, row: r }) => { const v = judge(r); return <li key={ch.id}>
        <div className="row"><span>{ch.name}</span><Back r={r} /></div>
        <div className="even" role="img" aria-label={`ROI ${percent(roi(r))}`}><i style={{ transform: `scaleX(${times(r) / Math.max(top, 1.25)})` }} /><u style={{ left: `${100 / Math.max(top, 1.25)}%` }} /></div>
        <small><Money n={r.spent} /> spent, {r.asked} asked, {r.joined} joined{r.joined > 0 && <>, <Money n={r.spent / r.joined} /> for one student</>}{v.tone === 'mid' && r.asked < 3 ? '. Too few to judge' : ''}</small></li>; })}</ul><p className="key small muted"><u />The line is 0%: you get your money back.</p></Section>}

      {past.length > 0 && <Section title="Every advert"><ul className="list">{past.slice(0, 12).map((c) => { const r = adResult(w, c), on = c.until >= w.date, v = judge(r, on ? undefined : daysBetween(c.until, w.date)); return <li key={c.id}><button className="rowbtn" onClick={() => setOpen(c.id)}><span>{channel(c.channel).name}<small>{districtName(c.district)}, {showDate(c.from, true)}</small></span><span className="num"><Back r={r} early={on || v.tone === 'mid'} /><small>{on ? `Running, ${r.asked} asked` : v.word}</small></span></button></li>; })}</ul></Section>}

      {stories.length > 0 && <Section title="Results you can use"><ul className="list">{stories.slice(0, 5).map((o) => <li key={o.id}><b>{o.name}</b><small> {gotText(o)}</small><Share w={w} o={o} report={report} /></li>)}</ul></Section>}

      {free.length > 0 && <Section title="Without adverts"><ul className="list">{free.map(({ id, name, row: r }) => <li key={id} className="row"><span>{name}<small>{r.asked} asked, {r.joined} joined{r.spent > 0 && <>, <Money n={r.spent} /> in thank-yous</>}</small></span><b><Money n={r.earned} /></b></li>)}</ul></Section>}
      <Section title="Thank-you for a friend"><div className="picks">{[0, 0.1, 0.2].map((k) => { const n = Math.round(market * k / 10_000) * 10_000; return <button key={k} aria-pressed={w.business.thanks === n} onClick={() => apply(setThanks(w, n))}>{n ? <Money n={n} /> : 'Nothing'}</button>; })}</div></Section>
      {live.length > 0 && <p className="muted small">{live.length} {live.length === 1 ? 'advert is' : 'adverts are'} running now. Numbers move every day.</p>}

      {one && row && <Sheet title="Advert" onClose={() => setOpen(undefined)}>
        <h2>{channel(one.channel).name} in {districtName(one.district)}</h2>
        <p className="muted small">{showDate(one.from, true)} to {showDate(one.until, true)}. {one.say === 'price' ? 'It talked about your price.' : one.say ? `It showed ${w.results?.find((o) => o.id === one.say)?.name ?? 'a student'}’s result.` : 'A plain advert.'}</p>
        <p><b className={judge(row, daysBetween(one.until, w.date)).tone}>{judge(row, one.until >= w.date ? undefined : daysBetween(one.until, w.date)).word}</b>{row.paidBack && `. You had your money back on ${showDate(row.paidBack, true)}, ${daysBetween(one.from, row.paidBack)} days after the start.`}{nextRoi(w, one, row) && ` One more month from those who stayed makes the ROI ${percent(nextRoi(w, one, row)!.roi)}.`}</p>
        <dl className="stats"><div><dt>Spent</dt><dd><Money n={row.spent} /></dd></div><div><dt>Came back</dt><dd><Money n={row.earned} /></dd></div><div><dt>ROI</dt><dd><Back r={row} early={judge(row, daysBetween(one.until, w.date)).tone === 'mid'} /></dd></div><div><dt>One enquiry</dt><dd>{each(row.spent, row.asked)}</dd></div><div><dt>One student</dt><dd>{each(row.spent, row.joined)}</dd></div><div><dt>Expected</dt><dd className="num">{Math.max(1, Math.round(one.expected))} to ask</dd></div></dl>
        <Funnel r={row} />
        {everybody(w).some((s) => s.campaign === one.id && s.joinedOn) && <><h3>Who joined</h3><ul className="list">{everybody(w).filter((s) => s.campaign === one.id && s.joinedOn).map((s) => <li key={s.id} className="row"><span>{s.name}</span><small>{s.status === 'left' ? 'left' : 'still here'}</small></li>)}</ul></>}
        <p className="muted small"><Icon name="warn" size={15} /> How many saw it is an estimate built on a guess.</p>
      </Sheet>}
      </div>
    </>
  );
}
