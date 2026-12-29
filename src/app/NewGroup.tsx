import { useEffect, useRef, useState } from 'react';
import type { Part, Pattern, Result, World } from '../engine/types';
import { PARTS, groupMax, groupName, num, patternName, roomCostPerMonth, slotsIn, spotTaken, startTime, teachers, type Spot } from '../engine/core';
import { groupHours, openGroup, starters, suggested, type NewGroup as Plan } from '../engine/places';
import { levelName } from '../engine/cards';
import { Figure, Icon, moodTone } from './art';
import { Money, Sheet, calm } from './ui';

const TAKEN = { job: 'job', teacher: 'taken', room: 'room busy' };

/** Choose a time, then who to ask. The group opens if at least one person says yes. */
export function NewGroup({ w, onClose, report }: { w: World; onClose: () => void; report: (r: { world: World; result: Result }) => void }) {
  const team = teachers(w), [teacher, setTeacher] = useState<number>(), [place, setPlace] = useState<'room' | 'online'>('room'), [spot, setSpot] = useState<Spot>(), [own, setOwn] = useState<number[]>();
  const free = spot && !spotTaken(w, spot, teacher, place) ? spot : undefined, plan: Plan | undefined = free && { spot: free, place, teacher };
  const list = plan ? starters(w, plan) : [], max = groupMax(w, place), sel = own ?? (plan ? suggested(w, plan) : []), time = plan && groupHours(w, plan);
  const pick = (id: number) => setOwn(sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]);
  const who = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (spot) who.current?.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' }); }, [spot]);
  const income = list.filter((x) => sel.includes(x.s.id) && x.s.status === 'waiting').reduce((n, x) => n + x.s.price, 0);
  return (
    <Sheet title="New group" onClose={onClose}>
      <h2>New group</h2>
      {team.length > 0 && <><h3>Who teaches?</h3><div className="picks">{[undefined, ...team.map((t) => t.id)].map((t) => <button key={t ?? 0} aria-pressed={teacher === t} onClick={() => { setTeacher(t); setOwn(undefined); }}>{t ? team.find((x) => x.id === t)!.name.split(' ')[0] : 'You'}</button>)}</div></>}
      <h3>Where?</h3>
      <div className="picks">{(['room', 'online'] as const).map((p) => <button key={p} aria-pressed={place === p} onClick={() => { setPlace(p); setOwn(undefined); }}>{p === 'room' ? 'In a room' : 'Online'}</button>)}</div>
      <h3>When?</h3>
      {(['A', 'B'] as Pattern[]).map((pattern) => <div key={pattern} className="times" role="group" aria-label={patternName(pattern, w.setup.lessonsPerWeek)}>
        <b>{patternName(pattern, w.setup.lessonsPerWeek)}</b>
        <div>{PARTS.map((part: Part) => <div key={part}>{Array.from({ length: slotsIn(w) }, (_, slot) => {
          const s = { pattern, part, slot }, no = spotTaken(w, s, teacher, place), on = free?.pattern === pattern && free.part === part && free.slot === slot;
          return <button key={slot} disabled={!!no} aria-pressed={on} onClick={() => { setSpot(s); setOwn(undefined); }}>{startTime(w, part, slot)}{no && <small>{TAKEN[no]}</small>}</button>;
        })}</div>)}</div>
      </div>)}
      {plan && time && <>
        <h3 ref={who}>Who do you ask? {sel.length} of {max}</h3>
        {!list.length && <p className="muted">Nobody is waiting, and you asked all your students not long ago.</p>}
        <ul className="list asks">{list.slice(0, 24).map(({ s, worry }) => { const on = sel.includes(s.id); return <li key={s.id}><button className="rowbtn" aria-pressed={on} disabled={!on && sel.length >= max} onClick={() => pick(s.id)}>
          <span className="with"><Figure id={s.id} size={44} tone={s.status === 'active' ? moodTone(s) : undefined} /><span>{s.name}, {levelName(s.level)}<small className={worry.length ? '' : 'good'}>{worry.length ? worry.join(', ') : 'this suits them'}</small></span></span>
          <i className="tick">{on && <Icon name="do" size={18} />}</i></button></li>; })}</ul>
        <p className="small muted">{place === 'room' && w.business.space !== 'own' && <>The room costs <Money n={roomCostPerMonth(w)} /> a month. </>}{income > 0 && <>The new students would pay <Money n={income} /> a month. </>}{time.hours > 0 && `It takes about ${Math.round(time.hours)} hours of your week.`}{time.hours > 0 && time.rest < num(w, 'time.restNeed') && <b className="bad"> You would rest too little.</b>}</p>
        <div className="actions"><button className="primary" disabled={!sel.length} onClick={() => { onClose(); report(openGroup(w, plan, sel)); }}>{sel.length ? `Ask ${sel.length === 1 ? '1 person' : `${sel.length} people`} for ${groupName(w, plan.spot).split(', ').at(-1)}` : 'Choose someone'}</button></div>
      </>}
    </Sheet>
  );
}
