import { startTransition, useEffect, useState } from 'react';
import type { Result, Student, World } from '../engine/types';
import { CONTACTS, LEARNED } from '../data/talk';
import { districtName, activeStudents, allSites, roomWord, siteOf, sitesOf, roomBusy, canTakeGroup, canTeach, cash, teachers, factorCauses, isRegistered, membersOf, openGroups, groupMax, groupName, money, waiting } from '../engine/core';
import { earlyNote } from '../engine/early';
import { askRaise, canCheckIn, checkIn, closeGroup, levelName, meetContact, meetingBlock, moveGroup, placeNow, raiseGroup } from '../engine/cards';
import { lessonParts, lessonQuality } from '../engine/sim';
import { teacherParts } from '../engine/team';
import { Figure, Icon, moodTone, Sign } from './art';
import { groupMoney } from '../engine/advice';
import { askMove, giftCost, mergeInto, mergeLocked, mergeTargets, moveWorries, placesFor, recommended, type Ask, type Place } from '../engine/places';
import { assign, teacherOf } from '../engine/staff';
import { wantsTeacher } from '../engine/sales';
import { payerOf } from '../engine/people';
import { daysBetween, showDate } from '../engine/dates';
import { Extra } from './Support';
import { NewGroup } from './NewGroup';
import { Climb, Results, away } from './Results';
import { levelOf, testName } from '../engine/results';
import { Fold, Causes, Money, Section, Sheet, Tags } from './ui';

const mood = (s: Student) => (s.satisfaction >= 78 ? 'Very happy' : s.satisfaction >= 65 ? 'Happy' : s.satisfaction >= 55 ? 'Unsure' : 'Unhappy');
const cap = (t: string) => t[0]!.toUpperCase() + t.slice(1);
const closeness = (n: number) => (n >= 60 ? 'Close' : n >= 40 ? 'Warm' : n >= 22 ? 'Polite' : 'Distant');

/** Show the first few, then the rest in small steps while the phone has time. */
function useGrow(total: number) {
  const [n, setN] = useState(5);
  useEffect(() => { if (n >= total) return; const t = setTimeout(() => startTransition(() => setN(n + 8)), n === 5 ? 260 : 30); return () => clearTimeout(t); }, [n, total]);
  return n;
}
export function People({ w, apply, home, report, go, start }: { start?: 'groups' | 'results'; go: (t: string) => void; w: World; apply: (w: World) => void; home: () => void; report: (r: { world: World; result: Result }) => void }) {
  const [sid, setSid] = useState<number>(), [gid, setGid] = useState<number>(), [cid, setCid] = useState<number>(), [ask, setAsk] = useState<'close' | 'raise' | 'move' | 'teacher'>(), [to, setTo] = useState<Place>();
  const groups = openGroups(w), list = waiting(w), s = w.students.find((x) => x.id === sid), g = groups.find((x) => x.id === gid), c = w.contacts.find((x) => x.id === cid);
  const close = () => { setGid(undefined); setSid(undefined); setCid(undefined); setAsk(undefined); setTo(undefined); };
  // a long list appears at once and fills up behind the first few, so the tab opens without a pause
  const shown = useGrow(groups.length);
  const ready = canTeach(w) && isRegistered(w), busy = w.inbox.length > 0;
  const asked = s?.movedAsk ? daysBetween(s.movedAsk, w.date) : 99, places = s && ask === 'move' ? placesFor(w, s) : [], top = recommended(places);
  const rep = w.staff.find((x) => x.role === 'assistant' && x.id === s?.rep);
  const money1 = g && groupMoney(w, g);
  /** Someone whose level or time does not match the group they are in. */
  const misfit = (q: Student) => { const x = w.groups.find((k) => k.id === q.groupId)!, others = membersOf(w, x.id).filter((m) => m.id !== q.id); return x.part !== q.part || (others.length > 0 && others.every((m) => m.level !== q.level)); };
  const name = (x: (typeof groups)[number]) => groupName(w, x);
  const [fresh, setFresh] = useState(false), [page, setPage] = useState<'groups' | 'results'>(start ?? 'groups');
  return (
    <main>
      <div className="row head"><h1>People</h1><button disabled={!ready} onClick={() => setFresh(true)}><Icon name="plus" size={19} />New group</button></div>
      <div className="tabs2" role="group" aria-label="Page"><button aria-pressed={page === 'groups'} onClick={() => setPage('groups')}><Icon name="people" size={18} />Groups</button><button aria-pressed={page === 'results'} onClick={() => setPage('results')}><Icon name="goal" size={18} />Results</button></div>
      {fresh && <NewGroup w={w} onClose={() => setFresh(false)} report={report} />}
      {page === 'results' ? <Results w={w} apply={apply} report={report} go={go} /> : <>
      {!groups.length && !list.length && <p className="muted">No students yet. Advertise in City.</p>}
      {groups.slice(0, shown).map((x) => {
        const m = membersOf(w, x.id), sum = groupMoney(w, x), left = sum.left;
        return (
          <Section key={x.id} title={name(x)} aside={<button className="link" onClick={() => setGid(x.id)}>Details</button>}>
            <p className="muted small">{cap(x.part)}, {x.place === 'room' ? roomWord(w, x.at).replace('In', 'in') : 'online'}{x.teacher ? ` · ${teacherOf(w, x)?.name.split(' ')[0] ?? 'No teacher'}` : ''} · <b className={left < 0 ? 'bad' : 'good'}>{left > 0 && '+'}<Money n={left} /></b> a month</p>
            {x.start && <p className="muted small">{earlyNote(w, x)}</p>}
            {left < 0 && <button className="link warnline" onClick={() => setGid(x.id)}><Icon name="warn" size={16} />Has {sum.count}, needs {sum.need}</button>}
            <div className="faces">{m.map((q) => <button key={q.id} onClick={() => setSid(q.id)} aria-label={`${q.name}, ${levelName(q.level)}, ${q.status === 'paused' ? 'paused' : mood(q)}, ${Math.round(q.progress)}% of the way to their goal`}><Figure id={q.id} ring={q.progress} tone={moodTone(q)} off={q.status === 'paused'} size={62} /><span>{q.name}</span><small>{levelOf(q)}</small></button>)}</div>
          </Section>
        );
      })}
      {list.length > 0 && <Section title={`Waiting list, ${list.length}`}>
        {!ready && <p className="muted small">{canTeach(w) ? 'Register in Money before you place them.' : 'Your contract does not allow private lessons.'}</p>}
        <ul className="list">{list.map((q) => <li key={q.id} className="row"><span>{q.name} <small>{levelName(q.level)}, {q.part}s, {daysBetween(q.waitingSince!, w.date)} days</small></span>
          <button className="quiet" disabled={!ready} onClick={() => { apply(placeNow(w, q.id)); home(); }}>Place</button></li>)}</ul>
      </Section>}
      {w.contacts.length > 0 && <Fold title={`Contacts, ${w.contacts.length}`}>
        <ul className="list">{w.contacts.map((x) => <li key={x.id}><button className="rowbtn" onClick={() => setCid(x.id)}><span className="with"><Figure id={x.id} size={46} /><span>{x.name}<small>{CONTACTS[x.kind].role}</small></span></span><span className={x.dealUntil && x.dealUntil >= w.date ? 'good' : 'muted'}>{x.dealUntil && x.dealUntil >= w.date ? 'Deal' : closeness(x.stance)}</span></button></li>)}</ul>
      </Fold>}
      {activeStudents(w).length > 0 && <p className="key small muted"><i className="good" />happy <i className="mid" />unsure <i className="bad" />unhappy</p>}
      </>}

      {s && <Sheet title={s.name} onClose={close}>
        <header className="card-top"><h2>{s.name}</h2><Figure id={s.id} ring={s.progress} tone={moodTone(s)} size={84} /></header>
        <p>{mood(s)}. {districtName(s.district)}. {s.adult ? 'Adult' : 'School pupil'}, {levelOf(s)}, here for {s.goal}.{s.parent && ` You deal with ${s.parent.name}, the ${s.parent.relation}.`}</p>
        {rep && <p className="muted small">Account rep: {rep.name}{wantsTeacher(w, s) && '. Looks for another teacher for them'}</p>}
        <Climb w={w} s={s} />
        <Extra w={w} s={s} apply={apply} go={go} />
        <p className="muted">{s.mind.known ? `${LEARNED[s.mind.priority].note}.` : `You do not know yet what matters most to ${payerOf(s)}.`}</p>
        <dl className="stats"><div><dt>{s.off ? 'Pays online' : 'Pays'}</dt><dd><Money n={s.price} /></dd></div><div><dt>{s.aim ? testName(s.aim.goal) : 'Goal'}</dt><dd className="num">{s.aim ? away(w, s.aim.by) : `${Math.round(s.progress)}%`}</dd></div><div><dt>Came to</dt><dd className="num">{s.attended} of {s.attended + s.missed}</dd></div></dl>
        {s.status === 'active' && !ask && <div className="actions">
          <button disabled={!canCheckIn(w, s)} onClick={() => { close(); report(checkIn(w, s.id)); }}>Catch up{!canCheckIn(w, s) && ', later'}</button>
          <button disabled={busy || !canCheckIn(w, s)} onClick={() => setAsk('raise')}>Ask for more</button>
          <button disabled={asked < 14} onClick={() => setAsk('move')}>Ask to change group{asked < 14 && ', later'}</button>
        </div>}
        {s.status === 'active' && !ask && !canCheckIn(w, s) && <p className="muted small">You talked on {showDate(s.talkedOn!)}. Give it a month.</p>}
        {ask === 'raise' && <><h3>How much more?</h3><div className="actions">{[10, 20, 30].map((p) => <button key={p} onClick={() => { apply(askRaise(w, s.id, p)); close(); home(); }}>{p}% more</button>)}</div></>}
        {ask === 'move' && !to && <><h3>Which group would suit {s.name}?</h3>
          <div className="choices">{places.slice(0, 8).map((x) => { const worry = moveWorries(w, s, x); return <button key={x.id} className={x === top ? 'best' : ''} onClick={() => setTo(x)}>{x === top && <em className="ribbon"><Icon name="star" size={15} />Best fit{x.why && `: ${x.why}`}</em>}<span>{x.label}</span><Tags hint={x.hint} />{worry.length > 0 && <span className="tags"><small className="t-maybe"><Icon name="swap" size={16} />{cap(worry.join(', '))}</small></span>}</button>; })}</div>
          <button className="link" disabled={!ready} onClick={() => { close(); setFresh(true); }}>Open a new group at another time</button>
          {!places.length && <p className="muted">No other place is free right now.</p>}</>}
        {ask === 'move' && to && <><h3>Ask {payerOf(s)} first</h3><p>{to.label}. They move only if they say yes.</p>
          <div className="choices">{([['plain', '“Would another group be all right?”', ''], ['why', '“I think you would learn faster there.”', 'Takes time and energy'], ['gift', '“And 10% off next month, for the trouble.”', `Costs ${money(giftCost(s))}`]] as [Ask, string, string][]).map(([k, t, h]) => <button key={k} disabled={k === 'gift' && cash(w) < giftCost(s)} onClick={() => { close(); report(askMove(w, s.id, to.id, k)); }}><Sign text={k === 'gift' ? '10% off' : k === 'why' ? 'lesson' : 'ask about'} /><div><span>{t}</span>{h && <Tags hint={h} />}</div></button>)}</div>
          <button className="link" onClick={() => setTo(undefined)}>Choose another group</button></>}
        {s.mind.memory.length > 0 && <><h3>Between you</h3><ul className="list">{s.mind.memory.slice(-5).reverse().map((m, i) => <li key={i} className="row"><span>{m.text}</span><time>{showDate(m.date)}</time></li>)}</ul></>}
        <h3>What shaped how they feel</h3>
        <Causes list={[...factorCauses(s, 1), ...factorCauses(s, -1)]} />
        {!factorCauses(s, 1).length && !factorCauses(s, -1).length && <p className="muted">Too early to say.</p>}
      </Sheet>}

      {c && <Sheet title={c.name} onClose={close}>
        <h2>{c.name}</h2>
        <p>{CONTACTS[c.kind].role}. You met on {showDate(c.metOn, true)} and have had {c.meetings} {c.meetings === 1 ? 'meeting' : 'meetings'}.</p>
        <p><b>{CONTACTS[c.kind].topic}.</b> {c.dealUntil && c.dealUntil >= w.date ? `${CONTACTS[c.kind].deal}${c.kind === 'employer' ? '' : ` Until ${showDate(c.dealUntil, true)}.`}` : 'This usually takes more than one meeting, and some people need a season or two.'}</p>
        <p className="muted">{[c.mind.known && `${LEARNED[c.mind.priority].note}.`, c.hint].filter(Boolean).join(' ')}</p>
        {c.mind.memory.length > 0 && <ul className="list">{c.mind.memory.slice(-4).reverse().map((m, i) => <li key={i} className="row"><span>{m.text}</span><time>{showDate(m.date)}</time></li>)}</ul>}
        <div className="actions"><button className="primary" disabled={busy || !!meetingBlock(w, c)} onClick={() => { apply(meetContact(w, c.id)); close(); home(); }}>Ask for a meeting</button></div>
        {(meetingBlock(w, c) || busy) && <p className="muted small">{meetingBlock(w, c) ?? 'Deal with what is waiting on Home first'}.</p>}
      </Sheet>}

      {g && <Sheet title="Group" onClose={close}>
        <h2>{name(g)}</h2>
        <p>{g.teacher === -1 ? <b className="bad">Nobody teaches this group. Lessons are being cancelled.</b> : g.teacher ? `${teacherOf(w, g)?.name} teaches it. ${g.lastQuality ? `The last lesson was worth about ${Math.round(g.lastQuality)} out of 100.` : 'No lesson yet.'}` : `Lessons run at about ${Math.round(lessonQuality(w, g.id))} out of 100 with your current week.`}</p>
        {g.teacher !== -1 && <Causes list={[...lessonParts(w, g.id), ...(teacherOf(w, g) ? teacherParts(teacherOf(w, g)!) : [])].map((p) => ({ ...p, points: Math.round(p.points!) }))} />}
        {g.start && <p>{earlyNote(w, g)}. Then they pay the full price.</p>}
        <dl className="stats"><div><dt>They pay</dt><dd><Money n={money1!.fees} /></dd></div><div><dt>Room{money1!.pay > 0 && ' and teacher'}</dt><dd><Money n={money1!.room + money1!.pay} /></dd></div><div><dt>Left for you</dt><dd className={money1!.left < 0 ? 'bad' : 'good'}><Money n={money1!.left} /></dd></div></dl>
        {money1!.left < 0 && !ask && <div className="fixes"><h3>What would help</h3>
          {mergeTargets(w, g).map((x) => <button key={x.to.id} disabled={mergeLocked(w, g)} onClick={() => { close(); report(mergeInto(w, g.id, x.to.id)); }}><b>Join it with {name(x.to)}</b><small>{mergeLocked(w, g) ? 'You asked them not long ago. Wait two weeks' : <>You ask {x.n === 1 ? 'one person' : `${x.n} people`}{x.saves > 0 && <>, and save <Money n={x.saves} /> a month</>}{x.worry.length > 0 && `. For them: ${x.worry.join(', ')}`}</>}</small></button>)}
          {g.place === 'room' && siteOf(w, g.at).space !== 'own' && <button onClick={() => { apply(moveGroup(w, g.id, 'online')); close(); }}><b>Teach it online</b><small>Saves <Money n={money1!.room} /> a month. Those who want a room will be unhappy</small></button>}
          <p className="muted small">Or fill it: it needs {Math.max(1, money1!.need - money1!.count)} more {money1!.need - money1!.count === 1 ? 'student' : 'students'} to stop losing money{money1!.need > groupMax(w, g.place, g.at) ? ', which is more than fit in' : ''}.</p></div>}
        {membersOf(w, g.id).length > 0 && !ask && <><h3>Move someone</h3><div className="faces">{membersOf(w, g.id).map((q) => { const best = recommended(placesFor(w, q)), better = q.status === 'active' && best && best.fit > 40 && misfit(q); return <button key={q.id} disabled={q.status !== 'active'} onClick={() => { setGid(undefined); setSid(q.id); setAsk(q.movedAsk && daysBetween(q.movedAsk, w.date) < 14 ? undefined : 'move'); }}><Figure id={q.id} ring={q.progress} tone={moodTone(q)} size={56} /><span>{q.name}</span><small>{levelName(q.level)}{better && <b className="tag mine">better fit</b>}</small></button>; })}</div></>}
        {!ask && <div className="actions">
          <button disabled={g.place !== 'room' && roomBusy(w, { ...g, slot: g.slot ?? 0 }, undefined, g.id)} onClick={() => { apply(moveGroup(w, g.id, g.place === 'room' ? 'online' : 'room')); close(); }}>{g.place === 'room' ? 'Move it online' : sitesOf(w).length ? `Move it to ${districtName(w.business.base)}` : 'Move it into a room'}</button>
          {sitesOf(w).length > 0 && allSites(w).filter((at) => (g.place === 'room' ? at !== g.at : !!at)).map((at) => { const no = membersOf(w, g.id).length > groupMax(w, 'room', at) || roomBusy(w, { ...g, slot: g.slot ?? 0 }, at, g.id); return <button key={at ?? 0} disabled={no} onClick={() => { apply(moveGroup(w, g.id, 'room', at)); close(); }}>Move it to {districtName(siteOf(w, at).base)}{no && ', no room then'}</button>; })}
          {(teachers(w).length > 0 || g.teacher) && <button onClick={() => setAsk('teacher')}>Change the teacher</button>}
          <button disabled={busy} onClick={() => setAsk('raise')}>Raise everyone’s price</button>
          <button className="quiet" onClick={() => setAsk('close')}>Close this group</button>
        </div>}
        {ask === 'teacher' && <><h3>Who teaches it?</h3><div className="actions">{[undefined, ...teachers(w).map((t) => t.id)].filter((t) => t !== g.teacher).map((t) => <button key={t ?? 0} disabled={!canTakeGroup(w, g.id, t)} onClick={() => { apply(assign(w, g.id, t)); close(); }}>{t ? w.staff.find((x) => x.id === t)!.name : 'You'}{!canTakeGroup(w, g.id, t) && ', busy then'}</button>)}</div></>}
        {ask === 'raise' && <><p>One message to everyone is quick. Talking to each person takes longer and usually goes better.</p><div className="actions">{[10, 20].map((p) => <button key={p} onClick={() => { apply(raiseGroup(w, g.id, p)); close(); home(); }}>{p}% more</button>)}</div></>}
        {ask === 'close' && <div className="actions"><button className="danger" onClick={() => { apply(closeGroup(w, g.id)); close(); }}>Close it, {membersOf(w, g.id).length} students leave</button><button className="quiet" onClick={() => setAsk(undefined)}>Cancel</button></div>}
      </Sheet>}
    </main>
  );
}
