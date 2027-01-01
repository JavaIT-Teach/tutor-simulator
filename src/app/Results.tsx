import { useState } from 'react';
import type { Outcome, Result, Student, World } from '../engine/types';
import { canAdvertise } from '../engine/core';
import { daysBetween, showDate } from '../engine/dates';
import { BehindNow } from './Support';
import { askToShare, canAsk, comingTests, english, forecast, gotText, needs, nowText, onTrack, outcomes, postStory, record, score, testName } from '../engine/results';
import { Icon } from './art';
import { WhyFail } from './Pros';
import { Section, Sheet } from './ui';

type Report = (r: { world: World; result: Result }) => void;
export const away = (w: World, day: string) => { const d = daysBetween(w.date, day); return d < 14 ? `${Math.max(0, d)} ${d === 1 ? 'day' : 'days'}` : d < 60 ? `${Math.round(d / 7)} weeks` : `${Math.round(d / 30.4)} months`; };

/** English over time, the target, and where they are heading. */
export function Climb({ w, s }: { w: World; s: Student }) {
  const a = s.aim; if (!a) return null;
  const now = english(s), then = forecast(w, s), pts = [...a.hist, [w.date, now] as [string, number]], t0 = pts[0]![0], span = Math.max(1, daysBetween(t0, a.by));
  const lo = Math.min(...pts.map((p) => p[1]), a.want) - 0.25, hi = Math.max(now, a.want, then) + 0.3, X = (d: string) => 8 + Math.min(1, daysBetween(t0, d) / span) * 264, Y = (n: number) => 112 - (n - lo) / (hi - lo) * 92, ok = onTrack(w, s);
  const path = pts.map(([d, n], i) => `${i ? 'L' : 'M'}${X(d).toFixed(1)} ${Y(n).toFixed(1)}`).join(''), first = pts[0]!;
  return (
    <figure className="climb">
      <svg viewBox="0 0 320 134" role="img" aria-label={`English over time. Started at ${score(a.goal, first[1], a.want)}, now ${score(a.goal, now, a.want)}, needs ${needs(a)} by ${showDate(a.by, true)}. ${ok ? 'On track.' : 'Behind.'}`}>
        <path d={`M8 ${Y(a.want)}H280`} className="want" /><text x="286" y={Y(a.want) + 4} className="strong">{score(a.goal, a.want, a.want)}</text>
        <path d={`M${X(w.date)} ${Y(now)}L272 ${Y(then)}`} className="ahead" /><path d={path} className="line" />
        <circle cx={X(t0)} cy={Y(first[1])} r="3.5" className="dot0" /><circle cx={X(w.date)} cy={Y(now)} r="5.5" className="nowdot" />
        <text x="8" y="130">{showDate(t0)}</text><text x="272" y="130" textAnchor="end">{showDate(a.by, true)}</text>
      </svg>
      <figcaption><b className={ok ? 'good' : 'bad'}><Icon name={ok ? 'up' : 'down'} size={17} />{ok ? 'On track' : 'Behind'}</b><span>{testName(a.goal)} in {away(w, a.by)}. Now {nowText(s)}, needs {needs(a)}{a.tries > 1 && `. Try ${a.tries}`}</span></figcaption>
    </figure>
  );
}

/** Tests to come and tests taken. This is what your name is built on. */
export function Results({ w, report, go, apply }: { w: World; apply?: (w: World) => void; report: Report; go: (t: string) => void }) {
  const [id, setId] = useState<number>(), [all, setAll] = useState(false);
  const next = comingTests(w), done = outcomes(w).slice().reverse(), r = record(w), o = done.find((x) => x.id === id);
  if (!next.length && !done.length) return <p className="muted">When somebody joins, their goal and test date appear here.</p>;
  return (
    <div className="results">{outcomes(w).length > 2 && <WhyFail w={w} report={report} go={go} />}{apply && <BehindNow w={w} apply={apply} go={go} />}<Section title="Did they reach their goals?">
      {!done.length && <p className="muted">Nobody has taken a test yet. How well you teach, how often they come and how much time is left decide the result.</p>}
      {r.all > 0 && <><p className="big"><b className="num">{r.met} of {r.all}</b> reached their goal in the last year</p><div className="marks" aria-hidden="true">{outcomes(w).slice(-24).map((x) => <i key={x.id} className={x.met ? 'met' : 'miss'} />)}</div></>}
      {next.length > 0 && <><h3>Next tests</h3><ul className="list">{next.slice(0, all ? 99 : 4).map((s) => { const ok = onTrack(w, s); return <li key={s.id} className="row"><span>{s.name}<small>{testName(s.aim!.goal)}, needs {needs(s.aim!)}</small></span><span className="num"><b className={ok ? 'good' : 'bad'}>{ok ? 'On track' : 'Behind'}</b><small>in {away(w, s.aim!.by)}</small></span></li>; })}</ul>
        {next.length > 4 && !all && <button className="link" onClick={() => setAll(true)}>All {next.length}</button>}</>}
      {done.length > 0 && <><h3>Taken</h3><ul className="list">{done.slice(0, 8).map((x) => <li key={x.id}><button className="rowbtn" onClick={() => setId(x.id)}><span className="with"><i className={`stamp ${x.met ? 'met' : 'miss'}`}><Icon name={x.met ? 'do' : 'cross'} size={18} /></i><span>{x.name}<small>{cap(gotText(x))}</small></span></span><time>{showDate(x.date)}</time></button></li>)}</ul></>}
      {o && <OneResult w={w} o={o} report={(x) => { setId(undefined); report(x); }} close={() => setId(undefined)} />}
    </Section></div>
  );
}
const cap = (t: string) => t[0]!.toUpperCase() + t.slice(1);
function OneResult({ w, o, report, close }: { w: World; o: Outcome; report: Report; close: () => void }) {
  const why = w.log.find((l) => l.date === o.date && l.title.startsWith(`${o.name} `) && l.title.endsWith('their goal'));
  return (
    <Sheet title={o.name} onClose={close}>
      <h2>{o.name}: {gotText(o)}</h2>
      <dl className="stats"><div><dt>Started</dt><dd>{score(o.goal, o.start, o.want)}</dd></div><div><dt>Needed</dt><dd>{needs(o)}</dd></div><div><dt>With you</dt><dd className="num">{o.months} {o.months === 1 ? 'month' : 'months'}</dd></div></dl>
      {why && why.causes.length > 0 && <><h3>What decided it</h3><ul className="causes">{why.causes.map((c, i) => <li key={i} className="plain"><span><Icon name={(c.points ?? 0) >= 0 ? 'up' : 'down'} size={16} /> {c.label}</span></li>)}</ul></>}
      <Share w={w} o={o} report={report} />
    </Sheet>
  );
}
/** Ask first, then post. A result can also go into an advert. */
export function Share({ w, o, report }: { w: World; o: Outcome; report: Report }) {
  if (!o.met) return null;
  if (canAsk(w, o)) return <div className="actions"><button onClick={() => report(askToShare(w, o.id))}>Ask to share this result</button></div>;
  if (o.share === 'no') return <p className="muted small">They asked you to keep it private.</p>;
  if (o.share !== 'yes') return null;
  return o.posted ? <p className="muted small">Posted on {showDate(o.posted, true)}. You can still use it in adverts.</p>
    : <div className="actions"><button disabled={!canAdvertise(w)} onClick={() => report(postStory(w, o.id))}>{canAdvertise(w) ? 'Post it in your channel, free' : 'Your contract does not allow posts yet'}</button></div>;
}
