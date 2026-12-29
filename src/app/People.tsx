import { useState } from 'react';
import type { Student, World } from '../engine/types';
import { activeStudents, canTeach, factorCauses, isRegistered, membersOf, openGroups, patternName, roomCostPerMonth, waiting } from '../engine/core';
import { closeGroup, levelName, moveGroup, placeNow } from '../engine/cards';
import { lessonParts, lessonQuality } from '../engine/sim';
import { daysBetween, showDate } from '../engine/dates';
import { Causes, Money, Section, Sheet } from './ui';

const mood = (s: Student) => (s.satisfaction >= 78 ? 'Very happy' : s.satisfaction >= 65 ? 'Happy' : s.satisfaction >= 55 ? 'Unsure' : 'Unhappy');
const cap = (t: string) => t[0]!.toUpperCase() + t.slice(1);

export function People({ w, apply, home }: { w: World; apply: (w: World) => void; home: () => void }) {
  const [sid, setSid] = useState<number>(), [gid, setGid] = useState<number>(), [sure, setSure] = useState(false);
  const groups = openGroups(w), list = waiting(w), s = w.students.find((x) => x.id === sid), g = groups.find((x) => x.id === gid);
  const close = () => { setGid(undefined); setSure(false); };
  const ready = canTeach(w) && isRegistered(w);
  return (
    <main>
      <h1>People</h1>
      {!groups.length && !list.length && <p className="muted">No students yet. More outreach hours bring more enquiries. Set them in the You tab.</p>}
      {groups.map((x) => {
        const m = membersOf(w, x.id), income = m.filter((q) => q.status === 'active').reduce((t, q) => t + q.price, 0), left = income - (x.place === 'room' ? roomCostPerMonth(w) : 0);
        return (
          <Section key={x.id} title={`${patternName(x.pattern, w.setup.lessonsPerWeek)}, ${x.part}`} aside={<button className="link" onClick={() => setGid(x.id)}>Details</button>}>
            <p className="muted small">{cap(x.place)} · after room cost <b className={left < 0 ? 'bad' : 'good'}><Money n={left} /></b> a month</p>
            <ul className="list">{m.map((q) => <li key={q.id}><button className="rowbtn" onClick={() => setSid(q.id)}><span>{q.name} <small>{levelName(q.level)}</small></span><span className={q.satisfaction < 55 ? 'bad' : 'muted'}>{q.status === 'paused' ? 'Paused' : mood(q)}</span></button></li>)}</ul>
          </Section>
        );
      })}
      {list.length > 0 && <Section title={`Waiting list, ${list.length}`}>
        {!ready && <p className="muted small">{canTeach(w) ? 'Register as a sole trader before you place them.' : 'You can place them once your job ends.'}</p>}
        <ul className="list">{list.map((q) => <li key={q.id} className="row"><span>{q.name} <small>{levelName(q.level)}, {q.part}s, {daysBetween(q.waitingSince!, w.date)} days</small></span>
          <button className="quiet" disabled={!ready} onClick={() => { apply(placeNow(w, q.id)); home(); }}>Place</button></li>)}</ul>
      </Section>}
      {s && <Sheet title={s.name} onClose={() => setSid(undefined)}>
        <h2>{s.name}</h2>
        <p>{mood(s)}. {s.adult ? 'Adult' : 'School pupil'}, {levelName(s.level)}, here for {s.goal}.</p>
        <dl className="stats"><div><dt>Pays</dt><dd><Money n={s.price} /></dd></div><div><dt>Joined</dt><dd>{s.joinedOn ? showDate(s.joinedOn) : ''}</dd></div><div><dt>Came to</dt><dd className="num">{s.attended} of {s.attended + s.missed}</dd></div></dl>
        <h3>What shaped how they feel</h3>
        <Causes list={[...factorCauses(s, 1), ...factorCauses(s, -1)]} />
        {!factorCauses(s, 1).length && !factorCauses(s, -1).length && <p className="muted">Too early to say.</p>}
      </Sheet>}
      {g && <Sheet title="Group" onClose={close}>
        <h2>{patternName(g.pattern, w.setup.lessonsPerWeek)}, {g.part}</h2>
        <p>Lessons run at about {Math.round(lessonQuality(w, g.id))} out of 100 with your current week.</p>
        <Causes list={lessonParts(w, g.id).map((p) => ({ ...p, points: Math.round(p.points!) }))} />
        <div className="actions">
          <button onClick={() => { apply(moveGroup(w, g.id, g.place === 'room' ? 'online' : 'room')); close(); }}>{g.place === 'room' ? 'Move it online' : 'Move it into a room'}</button>
          {sure ? <button className="danger" onClick={() => { apply(closeGroup(w, g.id)); close(); }}>Close it, {membersOf(w, g.id).length} students leave</button> : <button className="quiet" onClick={() => setSure(true)}>Close this group</button>}
        </div>
      </Sheet>}
      {activeStudents(w).length > 0 && <p className="muted small">You see how people seem. What they really think stays with them.</p>}
    </main>
  );
}
