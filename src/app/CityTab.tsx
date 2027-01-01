import { centerHere } from '../engine/economy';
import { centerPrice } from '../engine/solo';
import { books } from '../engine/grow';
import { useState } from 'react';
import type { Result, World } from '../engine/types';
import { DISTRICTS, SPACES, activeStudents, allSites, managerOf, roomsAt, usedShare, siteOf, sitesOf, canAdvertise, dist, districtName, num, ownRent, roomCostPerMonth, spaceNow, steps, type SpaceId } from '../engine/core';
import { CHANNELS, campaignBlock, channel, sayLift, expectedLeads, moveCost, placeBlock, pull, running, standing } from '../engine/market';
import { addRoom, dropRoom, roomAdvice, roomBlock, roomPrice, closeSite, hereAlready, openSite, siteAdvice, siteBlock, siteCost, siteMoney, siteNeeds } from '../engine/sites';
import { gotText, shareable } from '../engine/results';
import { adAdvice } from '../engine/advice';
import { Verdict } from './Advice';
import { Marketing } from './Marketing';
import { Chain } from './Chain';
import { CrewBox } from './TeamTab';
import { launch, movePlace } from '../engine/cards';
import { monthOf } from '../engine/dates';
import { City, Icon, Year } from './art';
import { Money, Section, Sheet } from './ui';

type Lens = 'name' | 'pay' | 'rent' | 'rivals' | 'demand';
const LENS: [Lens, string][] = [['demand', 'Demand'], ['name', 'Your name'], ['pay', 'Budgets'], ['rent', 'Room prices'], ['rivals', 'Rivals']];

export function CityTab({ w, apply, report, go, start }: { start?: 'map' | 'ads' | 'chain'; w: World; go: (t: string) => void; apply: (w: World) => void; report: (r: { world: World; result: Result }) => void }) {
  const [page, setPage] = useState<'map' | 'ads' | 'chain'>(start ?? 'map'), [say, setSay] = useState<'price' | number | undefined>(() => shareable(w).at(-1)?.id);
  const [lens, setLens] = useState<Lens>('demand'), [sel, setSel] = useState(w.business.base), [open, setOpen] = useState<'ads' | 'place' | 'new' | number>(), [ch, setCh] = useState('telegram'), [tier, setTier] = useState(0);
  const raw = (l: Lens, d: string) => ({ name: standing(w, d) / 100, pay: dist(w, d, 'income') / 1.6, rent: dist(w, d, 'rent') / 1.5, rivals: dist(w, d, 'rivals') / 1.6, demand: pull(w, d) * dist(w, d, 'density') / 2 })[l];
  const spreadOut = (l: Lens, d: string) => { const all = DISTRICTS.map((x) => raw(l, x.id)), lo = Math.min(...all), hi = Math.max(...all); return l === 'name' ? raw(l, d) : hi - lo < 0.001 ? 0.5 : 0.08 + 0.92 * (raw(l, d) - lo) / (hi - lo); };
  const mine = (d: string) => activeStudents(w).filter((s) => s.district === d).length;
  const live = running(w), here = DISTRICTS.find((d) => d.id === sel)!, rivals = w.rivals.filter((r) => r.district === sel);
  const season = Array.from({ length: 12 }, (_, i) => num(w, `season.m${i + 1}`)), c = channel(ch), budget = c.tiers[tier]!, block = campaignBlock(w, c, sel, budget), leads = expectedLeads(w, c, sel, budget, say) * season[monthOf(w.date) - 1]!;
  const stories = shareable(w).slice(-4).reverse();
  return (
    <main>
      <div className="row head"><h1>City</h1><button onClick={() => { setPage('map'); setOpen('new'); }}><Icon name="plus" size={19} />New location</button></div>
      <div className="tabs2 three" role="group" aria-label="Page"><button aria-pressed={page === 'map'} onClick={() => setPage('map')}><Icon name="pin" size={18} />Map</button><button aria-pressed={page === 'ads'} onClick={() => setPage('ads')}><Icon name="level" size={18} />Marketing</button><button aria-pressed={page === 'chain'} onClick={() => setPage('chain')}><Icon name="plus" size={18} />Growth</button></div>
      {page === 'ads' ? <Marketing w={w} apply={apply} report={report} advertise={() => setOpen('ads')} /> : page === 'chain' ? <Chain w={w} apply={apply} report={report} go={go} place={() => { setPage('map'); setSel(w.business.base); setOpen('place'); }} open={(d) => { if (d) setSel(d); setPage('map'); setOpen('new'); }} /> : <>
      <div className="chips" role="group" aria-label="What the height shows">{LENS.map(([id, t]) => <button key={id} aria-pressed={lens === id} onClick={() => setLens(id)}>{t}</button>)}</div>
      <City sel={sel} onSel={setSel} words={(d) => `${districtName(d)}, ${LENS.find(([l]) => l === lens)![1]} ${Math.round(spreadOut(lens, d) * 100)} out of 100, ${mine(d)} students`}
        towers={DISTRICTS.map((d) => ({ id: d.id, v: spreadOut(lens, d.id), pins: mine(d.id), base: hereAlready(w, d.id), rival: centerHere(w, d.id) || w.rivals.some((r) => r.district === d.id), live: live.some((x) => x.district === d.id) }))} />
      <section className="panel" aria-live="polite">
        <header className="row"><h2>{here.name}</h2>{hereAlready(w, sel) && <i className="tag mine">you teach here</i>}</header>
        <p className="muted small">{here.look}</p>
        <div className="bars">{LENS.map(([l, t]) => <div key={l} role="img" aria-label={`${t}: ${Math.round(spreadOut(l, sel) * 100)} out of 100`}><span>{t}</span><i><b className={l === 'rent' || l === 'rivals' ? 'warm' : ''} style={{ transform: `scaleX(${spreadOut(l, sel)})` }} /></i></div>)}</div>
        {centerHere(w, sel) && <p className="row small"><span><i className="cube" />City center in a school</span><b className={centerPrice(w) < w.business.price ? 'bad' : 'good'}><Money n={centerPrice(w)} /></b></p>}
        {rivals.map((r) => <p key={r.id} className="row small"><span><i className="cube" />{r.name}</span><b className={r.price < w.business.price ? 'bad' : 'good'}><Money n={r.price} /></b></p>)}
        <div className="actions"><button className="primary" onClick={() => setOpen('ads')}>Advertise</button>{!hereAlready(w, sel) && <button onClick={() => setOpen('new')}>Open here too</button>}{(sel === w.business.base || !hereAlready(w, sel)) && <button className="quiet" onClick={() => setOpen('place')}>{sel === w.business.base ? 'Change the room' : 'Move here'}</button>}</div>
      </section>

      <Section title={sitesOf(w).length ? `Your ${sitesOf(w).length + 1} locations` : 'Your location'}>
        <ul className="list">{allSites(w).map((at) => { const m = siteMoney(w, at); return <li key={at ?? 0}><button className="rowbtn" onClick={() => setOpen(at ?? 0)}><span>{districtName(siteOf(w, at).base)}<small>{spaceNow(w, at).name}, {m.groups} {m.groups === 1 ? 'group' : 'groups'}</small></span><span className={m.left < 0 ? 'bad' : 'good'}>{m.left > 0 && '+'}<Money n={m.left} /></span></button></li>; })}</ul>
      </Section>

      <Section title="The year"><Year values={season} month={monthOf(w.date)} /></Section>

      <p className="muted small">Not to scale. Rivals are invented, most figures are guesses.</p>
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
        <Verdict a={adAdvice(w, leads, budget)} />
        <p className="muted small">{c.days} days. An estimate built on guesses.</p>
        <div className="actions"><button className="primary" disabled={!!block} onClick={() => { apply(launch(w, ch, sel, budget, say)); setOpen(undefined); }}>{block ?? <>Start for <Money n={budget} /></>}</button></div>
      </Sheet>}

      {open === 'place' && <Sheet title="Move here" onClose={() => setOpen(undefined)}>
        <h2>{sel === w.business.base ? 'Change the room' : `Move to ${here.name}`}</h2>
        <p className="muted">Now: {spaceNow(w).name.toLowerCase()} in {districtName(w.business.base)}.</p>
        <PlaceList w={w} d={sel} onPick={(s) => { apply(movePlace(w, s, sel)); setOpen(undefined); }} />
      </Sheet>}

      {open === 'new' && <NewPlace w={w} from={sel} go={go} close={() => setOpen(undefined)} report={report} advertise={() => setOpen('ads')} />}
      {typeof open === 'number' && <OnePlace w={w} at={open || undefined} close={() => setOpen(undefined)} apply={apply} />}
    </main>
  );
}

/** One more place to teach. It needs a student and an account rep. */
function NewPlace({ w, from, go, close, report, advertise }: { w: World; from: string; go: (t: string) => void; close: () => void; report: (r: { world: World; result: Result }) => void; advertise: () => void }) {
  const lives = (id: string) => w.students.filter((s) => s.district === id && (s.status === 'active' || s.status === 'waiting')).length, free = DISTRICTS.filter((d) => !hereAlready(w, d.id)), most = [...free].sort((a, b) => lives(b.id) - lives(a.id))[0], [d, setD] = useState(free.some((x) => x.id === from) ? from : most?.id ?? from), [kind, setKind] = useState<SpaceId>('own');
  const has = siteNeeds(w), ready = has.student && has.assistant, block = siteBlock(w, kind, d), cost = siteCost(w, kind, d);
  return <Sheet title="New location" onClose={close}>
    <h2>Open another location</h2>
    {!ready ? <>
      <p className="muted">First you need:</p>
      <ul className="list">{([['One student', has.student], ['One account rep', has.assistant]] as const).map(([t, ok]) => <li key={t} className="row"><span>{t}</span><b className={ok ? 'good' : 'bad'}>{ok ? 'Yes' : 'Not yet'}</b></li>)}</ul>
      <div className="actions">{!has.assistant && <button className="primary" onClick={() => go('team')}>Hire an account rep</button>}{!has.student && <button className={has.assistant ? 'primary' : ''} onClick={advertise}>Find a student</button>}</div>
    </> : <>
      <h3>Where?</h3><select className="where" aria-label="District" value={d} onChange={(e) => setD(e.target.value)}>{free.map((x) => <option key={x.id} value={x.id}>{x.name}, {lives(x.id)} of your people</option>)}</select>
      <h3>What kind?</h3>
      <div className="picks">{SPACES.filter((s) => s.id !== 'classroom' && s.id !== 'home').sort((a) => (a.id === 'own' ? -1 : 0)).map((s) => <button key={s.id} aria-pressed={kind === s.id} onClick={() => setKind(s.id)}>{s.name}</button>)}</div>
      <p className="muted small">{SPACES.find((s) => s.id === kind)!.short}. {kind === 'own' ? 'One rent for all groups.' : 'You pay for each group.'}</p>
      <Verdict a={siteAdvice(w, kind, d)} />
      <div className="actions"><button className="primary" disabled={!!block} onClick={() => { close(); report(openSite(w, kind, d)); }}>{block ?? (cost ? <>Open for <Money n={cost} /></> : 'Open it')}</button></div>
    </>}
  </Sheet>;
}
function OnePlace({ w, at, close, apply }: { w: World; at?: number; close: () => void; apply: (w: World) => void }) {
  const [sure, setSure] = useState(false), [more, setMore] = useState(false), x = siteOf(w, at), m = siteMoney(w, at), left = (w.real && books(w).find((b) => !b.online && b.at === at)?.left) || m.left, early = x.lease && x.lease.until > w.date;
  return <Sheet title="Location" onClose={close}>
    <h2>{districtName(x.base)}</h2>
    <p>{spaceNow(w, at).name}{at ? '' : ', your first location'}.{x.lease && <> Rent <Money n={x.lease.monthly} /> a month.</>}</p>
    <dl className="stats"><div><dt>Groups</dt><dd className="num">{m.groups}</dd></div><div><dt>Students</dt><dd className="num">{m.students}</dd></div><div><dt>Left a month</dt><dd className={left < 0 ? 'bad' : 'good'}><Money n={left} /></dd></div></dl>
    {x.space === 'own' && <><h3>Who works here</h3><p className="row"><span>Manager</span><b>{managerOf(w, at)?.name ?? 'You'}</b></p><CrewBox w={w} at={at} apply={apply} /></>}
    {x.space === 'own' && <><h3>{roomsAt(w, at) === 1 ? 'One room' : `${roomsAt(w, at)} rooms`}, {Math.min(100, Math.round(usedShare(w, at) * 100))}% full</h3>{!more ? <div className="actions"><button onClick={() => setMore(true)}>Rent one more room</button>{roomsAt(w, at) > 1 && <button className="quiet" onClick={() => apply(dropRoom(w, at))}>Give one back</button>}</div> : <><Verdict a={roomAdvice(w, at)} /><div className="actions"><button className="primary" disabled={!!roomBlock(w, at)} onClick={() => { apply(addRoom(w, at)); setMore(false); }}>{roomBlock(w, at) ?? <>Rent it for <Money n={roomPrice(w, at).today} /></>}</button><button className="quiet" onClick={() => setMore(false)}>Cancel</button></div></>}</>}
    {at && !sure && <div className="actions"><button className="quiet" onClick={() => setSure(true)}>Close this location</button></div>}
    {at && sure && <div className="note">{early && <p className="bad">You leave early and lose the deposit, <Money n={x.lease!.deposit} />.</p>}<p>{m.groups ? 'Its groups go to your first location, or online if there is no room.' : 'It has no groups.'}</p><div className="actions"><button className="danger" onClick={() => { apply(closeSite(w, at)); close(); }}>Close it</button><button className="quiet" onClick={() => setSure(false)}>Cancel</button></div></div>}
  </Sheet>;
}

function PlaceList({ w, d, onPick }: { w: World; d: string; onPick: (s: SpaceId) => void }) {
  const [sure, setSure] = useState<SpaceId>();
  const room = w.groups.filter((g) => !g.closedOn && g.place === 'room' && !g.at).map((g) => g.id), far = activeStudents(w).filter((s) => room.includes(s.groupId!) && steps(s.district, d) > steps(s.district, w.business.base)).length;
  const groups = w.groups.filter((g) => !g.closedOn && g.place === 'room' && !g.at).length, total = (s: SpaceId, at: string) => (s === 'own' ? ownRent(w, at) : roomCostPerMonth(w, s, at) * groups);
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
