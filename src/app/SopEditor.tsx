import { useState } from 'react';
import type { Step, World } from '../engine/types';
import { ACTS, CONDS, TASKS, WAITS, type Act, type TaskId } from '../data/sops';
import { act, compile, label, numbers, say } from '../engine/sop';
import { Icon } from './art';
import { Sheet, T } from './ui';

type Side = 'yes' | 'no';
/** Where a block sits: the If blocks above it, then its place in that list. */
type At = { path: [number, Side][]; i: number };
const icon = (s: Step) => (s.t === 'wait' ? 'clock' : s.t === 'if' ? 'fork' : act(s.a)?.kind ?? 'do');
const all = (xs: Step[]): Step[] => xs.flatMap((s) => (s.t === 'if' ? [s, ...all(s.yes), ...all(s.no)] : [s]));
const inside = (xs: Step[], path: At['path'], f: (l: Step[]) => Step[]): Step[] => {
  if (!path.length) return f(xs);
  const [[id, side], ...rest] = path as [[number, Side], ...At['path']];
  return xs.map((s) => (s.id === id && s.t === 'if' ? { ...s, [side]: inside(s[side], rest, f) } : s));
};

export function SopEditor({ w, t, start, example, view, fails, back, save }: { w: World; t: TaskId; start: Step[]; example?: Step[]; view?: boolean; fails?: Record<number, number>; back?: () => void; save?: (s: Step[]) => void }) {
  const [draft, setDraft] = useState<Step[]>(start), [adding, setAdding] = useState<At>(), [sel, setSel] = useState<{ at: At; step: Step; n: number }>(), [kind, setKind] = useState<'say' | 'do' | 'if' | 'wait' | 'hand'>('say'), [swap, setSwap] = useState(false);
  const steps = view ? start : draft;
  const task = TASKS.find((x) => x.id === t)!, no = numbers(steps), size = all(steps).length, changed = JSON.stringify(steps) !== JSON.stringify(start);
  const minutes = t === 'lesson' ? compile(steps).reduce((m, o) => m + (o.op === 'do' ? act(o.step.a)?.min ?? 0 : 0), 0) : 0;
  const put = (s: Step, at: At) => { setDraft(inside(draft, at.path, (l) => (swap ? l.map((x, i) => (i === at.i ? s : x)) : [...l.slice(0, at.i), s, ...l.slice(at.i)]))); setAdding(undefined); setSwap(false); };
  const id = () => Math.max(0, ...all(draft).map((s) => s.id), ...(w.sops[t]?.versions.flatMap((v) => all(v.steps).map((s) => s.id)) ?? [])) + 1;
  const move = (at: At, by: number) => { setDraft(inside(draft, at.path, (l) => { const x = [...l]; [x[at.i], x[at.i + by]] = [x[at.i + by]!, x[at.i]!]; return x; })); setSel(undefined); };
  const drop = (at: At) => { setDraft(inside(draft, at.path, (l) => l.filter((_, i) => i !== at.i))); setSel(undefined); };
  const siblings = (at: At) => { let l = draft; for (const [q, side] of at.path) { const s = l.find((x) => x.id === q); if (s?.t === 'if') l = s[side]; } return l; };
  const Plus = ({ at, text }: { at: At; text?: string }) => view ? null : <button className={text ? 'add wide' : 'add'} aria-label={text ? undefined : 'Add a step here'} onClick={() => { setAdding(at); setSwap(false); }}><Icon name="plus" size={18} />{text}</button>;
  const list = (xs: Step[], path: At['path']) => (
    <ol className="steps">
      {xs.map((s, i) => { const at = { path, i }, n = no.get(s.id)!, bad = fails?.[s.id]; return (
        <li key={s.id}>
          {i > 0 && <Plus at={at} />}
          <button className={`block ${s.t === 'do' ? act(s.a)?.kind : s.t}`} disabled={view} onClick={() => setSel({ at, step: s, n })}>
            <b className="num">{n}</b><Icon name={icon(s)} size={19} /><span><T>{label(w, s)}</T>{t === 'lesson' && s.t === 'do' && act(s.a)!.min > 0 && <small>{act(s.a)!.min} min</small>}{bad ? <small className="bad">Went wrong here {bad} {bad === 1 ? 'time' : 'times'}</small> : null}</span>
          </button>
          {s.t === 'if' && <div className="branches">
            <div className="branch yes"><em>If yes</em>{list(s.yes, [...path, [s.id, 'yes']])}</div>
            <div className="branch no"><em>If no</em>{list(s.no, [...path, [s.id, 'no']])}</div>
          </div>}
        </li>); })}
      {!view && <li><Plus at={{ path, i: xs.length }} text={path.length ? 'Add' : 'Add a step'} /></li>}
      {view && !xs.length && <li className="muted small">Nothing. They go on to the next step.</li>}
    </ol>
  );
  if (view) return <div className="sop"><p className="when"><Icon name="arrow" size={18} />{task.start}</p>{list(steps, [])}</div>;

  const deep = (adding?.path.length ?? 0) >= 2, acts = ACTS.filter((a) => a.tasks.includes(t) && a.kind === kind), kinds = [['say', 'Say'], ['do', 'Do'], ['if', 'If'], ['wait', 'Wait'], ['hand', 'Finish']] as const;
  const shown = kinds.filter(([k]) => !(k === 'wait' && (t === 'lesson' || t === 'progress')) && !(k === 'if' && deep));
  const pickAct = (a: Act) => put({ id: swap ? sel!.step.id : id(), t: 'do', a: a.id }, adding!);
  return (
    <main>
      <button className="link" onClick={back}>‹ Back without saving</button>
      <h1>{task.name}</h1>
      <p className="when"><Icon name="arrow" size={18} />{task.start}</p>
      {t === 'lesson' && <div className="clock"><div className="track"><i className={minutes > w.setup.lessonMinutes ? 'over' : ''} style={{ transform: `scaleX(${Math.min(1, minutes / w.setup.lessonMinutes)})` }} /></div><small className="muted">{minutes} of {w.setup.lessonMinutes} minutes{all(steps).some((s) => s.t === 'if') && ', with every branch counted'}</small></div>}
      {!size && <div className="panel"><p>They will do exactly what you write here, in this order. Whatever you leave out does not happen.</p>{example && <button onClick={() => setDraft(example)}>Start from a rough draft</button>}</div>}
      <div className="sop">{list(steps, [])}</div>
      <div className="actions"><button className="primary" disabled={!size || !changed} onClick={() => save!(steps)}>Save as {w.sops[t]?.versions.at(-1)?.runs === 0 ? 'this version' : `version ${(w.sops[t]?.versions.at(-1)?.n ?? 0) + 1}`}</button></div>
      {sel && !adding && <Sheet title="This step" onClose={() => { if (!swap) setSel(undefined); }}>
        <p className="muted small">Step {sel.n}</p><h2><T>{label(w, sel.step)}</T></h2>
        <div className="tools">
          <button disabled={sel.at.i === 0} onClick={() => move(sel.at, -1)}><Icon name="up" />Up</button>
          <button disabled={sel.at.i >= siblings(sel.at).length - 1} onClick={() => move(sel.at, 1)}><Icon name="down" />Down</button>
          {sel.step.t !== 'if' && <button onClick={() => { setKind(sel.step.t === 'wait' ? 'wait' : act((sel.step as { a: string }).a)?.kind ?? 'do'); setSwap(true); setAdding(sel.at); }}><Icon name="swap" />Change</button>}
          <button onClick={() => drop(sel.at)}><Icon name="bin" />Remove</button>
        </div>
        {sel.step.t === 'if' && (sel.step.yes.length + sel.step.no.length > 0) && <p className="muted small">Removing it also removes the steps inside.</p>}
      </Sheet>}
      {adding && <Sheet title="Add a step" onClose={() => { setAdding(undefined); setSwap(false); setSel(undefined); }}>
        <div className="kinds" role="group" aria-label="Kind of step">{shown.filter(([k]) => !swap || k !== 'if').map(([k, n]) => <button key={k} aria-pressed={kind === k} onClick={() => setKind(k)}><Icon name={k === 'if' ? 'fork' : k === 'wait' ? 'clock' : k} />{n}</button>)}</div>
        <div className="library">
          {(kind === 'if' && !deep) ? CONDS.filter((c) => c.tasks.includes(t)).map((c) => <button key={c.id} className="block if" onClick={() => put({ id: id(), t: 'if', c: c.id, yes: [], no: [] }, adding)}><Icon name="fork" size={19} /><span>If {c.text}</span></button>)
            : kind === 'wait' ? WAITS.map((d) => <button key={d} className="block wait" onClick={() => put({ id: swap ? sel!.step.id : id(), t: 'wait', days: d }, adding)}><Icon name="clock" size={19} /><span>Wait {d} {d === 1 ? 'day' : 'days'}</span></button>)
              : acts.map((a) => <button key={a.id} className={`block ${a.kind}`} onClick={() => pickAct(a)}><Icon name={a.kind} size={19} /><span><T>{say(w, a.text)}</T>{t === 'lesson' && a.min > 0 && <small>{a.min} min</small>}</span></button>)}
        </div>
      </Sheet>}
    </main>
  );
}
