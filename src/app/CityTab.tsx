import { useState } from 'react';
import type { Result, World } from '../engine/types';
import { DISTRICTS, SPACES, activeStudents, canAdvertise, dist, districtName, num, ownRent, roomCostPerMonth, spaceNow, steps, type SpaceId } from '../engine/core';
import { CHANNELS, campaignBlock, channel, sayLift, expectedLeads, moveCost, placeBlock, pull, running, standing } from '../engine/market';
import { gotText, shareable } from '../engine/results';
import { adAdvice } from '../engine/advice';
import { Verdict } from './Advice';
import { Marketing } from './Marketing';
import { launch, movePlace } from '../engine/cards';
import { monthOf } from '../engine/dates';
import { City, Icon, Year } from './art';
import { Money, Section, Sheet } from './ui';

type Lens = 'name' | 'pay' | 'rent' | 'rivals' | 'demand';
const LENS: [Lens, string][] = [['demand', 'Demand'], ['name', 'Your name'], ['pay', 'Budgets'], ['rent', 'Room prices'], ['rivals', 'Rivals']];

export function CityTab({ w, apply, report }: { w: World; apply: (w: World) => void; report: (r: { world: World; result: Result }) => void }) {
  const [page, setPage] = useState<'map' | 'ads'>('map'), [say, setSay] = useState<'price' | number>();
  const [lens, setLens] = useState<Lens>('demand'), [sel, setSel] = useState(w.business.base), [open, setOpen] = useState<'ads' | 'place'>(), [ch, setCh] = useState('telegram'), [tier, setTier] = useState(0);
  const raw = (l: Lens, d: string) => ({ name: standing(w, d) / 100, pay: dist(w, d, 'income') / 1.6, rent: dist(w, d, 'rent') / 1.5, rivals: dist(w, d, 'rivals') / 1.6, demand: pull(w, d) * dist(w, d, 'density') / 2 })[l];
  const spreadOut = (l: Lens, d: string) => { const all = DISTRICTS.map((x) => raw(l, x.id)), lo = Math.min(...all), hi = Math.max(...all); return l === 'name' ? raw(l, d) : hi - lo < 0.001 ? 0.5 : 0.08 + 0.92 * (raw(l, d) - lo) / (hi - lo); };
  const mine = (d: string) => activeStudents(w).filter((s) => s.district === d).length;
  const live = running(w), here = DISTRICTS.find((d) => d.id === sel)!, rivals = w.rivals.filter((r) => r.district === sel);
  const season = Array.from({ length: 12 }, (_, i) => num(w, `season.m${i + 1}`)), c = channel(ch), budget = c.tiers[tier]!, block = campaignBlock(w, c, sel, budget), leads = expectedLeads(w, c, sel, budget, say) * season[monthOf(w.date) - 1]!;
  const stories = shareable(w).slice(-4).reverse();
  return (
    <main>
      <h1>City</h1>
      <div className="tabs2" role="group" aria-label="Page"><button aria-pressed={page === 'map'} onClick={() => setPage('map')}><Icon name="pin" size={18} />Map</button><button aria-pressed={page === 'ads'} onClick={() => setPage('ads')}><Icon name="level" size={18} />Marketing</button></div>
      {page === 'ads' ? <Marketing w={w} apply={apply} report={report} advertise={() => setOpen('ads')} /> : <>
      <div className="chips" role="group" aria-label="What the height shows">{LENS.map(([id, t]) => <button key={id} aria-pressed={lens === id} onClick={() => setLens(id)}>{t}</button>)}</div>
      <City sel={sel} onSel={setSel} words={(d) => `${districtName(d)}, ${LENS.find(([l]) => l === lens)![1]} ${Math.round(spreadOut(lens, d) * 100)} out of 100, ${mine(d)} students`}
        towers={DISTRICTS.map((d) => ({ id: d.id, v: spreadOut(lens, d.id), pins: mine(d.id), base: d.id === w.business.base, rival: w.rivals.some((r) => r.district === d.id), live: live.some((x) => x.district === d.id) }))} />
      <section className="panel" aria-live="polite">
        <header className="row"><h2>{here.name}</h2>{sel === w.business.base && <i className="tag mine">you teach here</i>}</header>
        <p className="muted small">{here.look}</p>
        <div className="bars">{LENS.map(([l, t]) => <div key={l} role="img" aria-label={`${t}: ${Math.round(spreadOut(l, sel) * 100)} out of 100`}><span>{t}</span><i><b className={l === 'rent' || l === 'rivals' ? 'warm' : ''} style={{ transform: `scaleX(${spreadOut(l, sel)})` }} /></i></div>)}</div>
        {rivals.map((r) => <p key={r.id} className="row small"><span><i className="cube" />{r.name}</span><b className={r.price < w.business.price ? 'bad' : 'good'}><Money n={r.price} /></b></p>)}
        <div className="actions"><button className="primary" onClick={() => setOpen('ads')}>Advertise</button><button onClick={() => setOpen('place')}>Teach here</button></div>
      </section>

      <Section title="The year"><Year values={season} month={monthOf(w.date)} /></Section>

      <p className="muted small">A drawing, not to scale. District names are real, the rivals are invented and most figures are guesses. See More, Assumptions.</p>
      </>}

      {open === 'ads' && <Sheet title="Advertise" onClose={() => setOpen(undefined)}>
        <h2>Advertise in {here.name}</h2>
        {!canAdvertise(w) && <p className="error">Your contract does not allow advertising yet.</p>}
        <div className="tiles">{CHANNELS.map((x) => { const f = expectedLeads(w, x, sel, x.tiers[0]!) / x.tiers[0]!, top = Math.max(...CHANNELS.map((y) => expectedLeads(w, y, sel, y.tiers[0]!) / y.tiers[0]!)); return (
          <button key={x.id} aria-pressed={ch === x.id} onClick={() => setCh(x.id)}><b>{x.name}</b><small>{x.short}</small><span className="mini"><Icon name="people" size={15} /><i><em style={{ transform: `scaleX(${f / top})` }} /></i></span><span className="mini"><Icon name="clock" size={15} />{x.hours} h a week</span></button>); })}</div>
        <h3>Where</h3><select className="where" aria-label="District" value={sel} onChange={(e) => setSel(e.target.value)}>{DISTRICTS.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
        <h3>What it says</h3><div className="says">{([[undefined, 'What you teach', 'Plain'], ['price', 'Your price', 'More people, tighter budgets'], ...stories.map((o) => [o.id, `${o.name}: ${gotText(o)}`, 'Proof. People come with more trust'] as [number, string, string])] as [typeof say, string, string][]).map(([v, t, n]) => <button key={String(v)} aria-pressed={say === v} onClick={() => setSay(v)}><b>{t}</b><small>{n}{sayLift(w, v) > 1 && `, about ${Math.round((sayLift(w, v) - 1) * 100)}% more ask`}</small></button>)}</div>
        {!stories.length && <p className="muted small">When a student reaches a goal and agrees, you can show the result here.</p>}
        <h3>How much</h3><div className="picks wide">{c.tiers.map((n, i) => <button key={n} aria-pressed={tier === i} onClick={() => setTier(i)}><Money n={n} /></button>)}</div>
        <dl className="stats"><div><dt>Runs</dt><dd className="num">{c.days} days</dd></div><div><dt>May ask</dt><dd className="num">about {leads < 1 ? '1 or none' : Math.round(leads)}</dd></div><div><dt>Each</dt><dd><Money n={budget / Math.max(leads, 0.5)} /></dd></div></dl>
        <Verdict a={adAdvice(w, leads, budget)} />
        <p className="muted small">An estimate built on guesses.</p>
        <div className="actions"><button className="primary" disabled={!!block} onClick={() => { apply(launch(w, ch, sel, budget, say)); setOpen(undefined); }}>{block ?? <>Start for <Money n={budget} /></>}</button></div>
      </Sheet>}

      {open === 'place' && <Sheet title="Teach here" onClose={() => setOpen(undefined)}>
        <h2>Teach in {here.name}</h2>
        <p className="muted">Now: {spaceNow(w).name.toLowerCase()} in {districtName(w.business.base)}.</p>
        <PlaceList w={w} d={sel} onPick={(s) => { apply(movePlace(w, s, sel)); setOpen(undefined); }} />
      </Sheet>}
    </main>
  );
}

function PlaceList({ w, d, onPick }: { w: World; d: string; onPick: (s: SpaceId) => void }) {
  const [sure, setSure] = useState<SpaceId>();
  const room = w.groups.filter((g) => !g.closedOn && g.place === 'room').map((g) => g.id), far = activeStudents(w).filter((s) => room.includes(s.groupId!) && steps(s.district, d) > steps(s.district, w.business.base)).length;
  const groups = w.groups.filter((g) => !g.closedOn && g.place === 'room').length, total = (s: SpaceId, at: string) => (s === 'own' ? ownRent(w, at) : roomCostPerMonth(w, s, at) * groups);
  const early = w.business.lease && w.business.lease.until > w.date;
  return (
    <ul className="list spaces">{SPACES.map((s) => { const block = placeBlock(w, s.id, d), first = moveCost(w, s.id, d); return (
      <li key={s.id}>
        <div className="row"><span><b>{s.name}</b><small>{s.short}</small></span><span className="num small"><b><Money n={s.id === 'own' ? ownRent(w, d) : roomCostPerMonth(w, s.id, d)} /></b><small>{s.id === 'own' ? 'a month, all groups' : 'a month, each group'}</small></span></div>
        {sure === s.id
          ? <div className="note">{first > 0 && <p>You pay <b><Money n={first} /></b> today: deposit, first month and furniture.</p>}{early && <p className="bad">You leave your room early and lose the deposit.</p>}{groups > 0 && <p>Your {groups === 1 ? 'room group' : `${groups} room groups`} would cost <b><Money n={total(s.id, d)} /></b> a month. Now it is <Money n={total(w.business.space, w.business.base)} />.{total(s.id, d) < total(w.business.space, w.business.base) ? <b className="good"> That is cheaper.</b> : <b className="bad"> That is not cheaper.</b>}</p>}{far > 0 && <p>{far} {far === 1 ? 'student lives' : 'students live'} further from here.</p>}<div className="actions"><button className="primary" onClick={() => onPick(s.id)}>Move here</button><button className="quiet" onClick={() => setSure(undefined)}>Cancel</button></div></div>
          : <button className="quiet" disabled={!!block} onClick={() => setSure(s.id)}>{block ?? 'Choose'}</button>}
      </li>); })}</ul>
  );
}
