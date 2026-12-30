import { useState } from 'react';
import type { Step, World } from '../engine/types';
import { ACTS, CONDS, TASKS, WAITS, type Act, type TaskId } from '../data/sops';
import { act, all, basic, cond, doing, label, LONGEST, numbers, plain, reviewed, say, waiting } from '../engine/sop';
import { Icon } from './art';
import { Sheet, T } from './ui';

type Side = 'yes' | 'no';
/** Where a block sits: the If blocks above it, then its place in that list. */
type At = { path: [number, Side][]; i: number };
const icon = (s: Step) => (s.t === 'wait' ? 'clock' : s.t === 'if' ? 'fork' : s.k ?? act(s.a)?.kind ?? 'do');
type Kind = 'say' | 'do' | 'if' | 'wait' | 'hand';
/** The words of a ready-made block, as the player edits them. */
const ready = (s: Step) => (s.t === 'wait' ? '' : (s.t === 'if' ? cond(s.c) : act(s.a))?.text ?? '');
const tidy = (x: string) => x.replace(/[⟦⟧\n]/g, ' ').slice(0, LONGEST);
const EXAMPLE: Record<Kind, string> = { say: '“Our groups are small, so everyone speaks.”', do: 'Send a short film about the room', if: 'they answer in Russian', hand: 'Book a phone call for tomorrow', wait: '' };
const inside = (xs: Step[], path: At['path'], f: (l: Step[]) => Step[]): Step[] => {
  if (!path.length) return f(xs);
  const [[id, side], ...rest] = path as [[number, Side], ...At['path']];
  return xs.map((s) => (s.id === id && s.t === 'if' ? { ...s, [side]: inside(s[side], rest, f) } : s));
};

const find = (xs: Step[], id: number, path: At['path'] = [], top = xs): { at: At; step: Step; n: number } | undefined => {
  for (const [i, s] of xs.entries()) {
    if (s.id === id) return { at: { path, i }, step: s, n: numbers(top).get(id)! };
    const deep = s.t === 'if' ? find(s.yes, id, [...path, [s.id, 'yes']], top) ?? find(s.no, id, [...path, [s.id, 'no']], top) : undefined; if (deep) return deep;
  }
  return undefined;
};
export function SopEditor({ w, t, start, first, view, onPick, fails, back, save }: { w: World; t: TaskId; start: Step[]; /** The step that was tapped to get here. */ first?: number; view?: boolean; onPick?: (id: number) => void; fails?: Record<number, number>; back?: () => void; save?: (s: Step[]) => void }) {
  const [draft, setDraft] = useState<Step[]>(start), [adding, setAdding] = useState<At>(), [sel, setSel] = useState<{ at: At; step: Step; n: number } | undefined>(() => (first === undefined ? undefined : find(start, first))), [kind, setKind] = useState<Kind>('say'), [swap, setSwap] = useState(false);
  const [words, setWords] = useState(() => { const s = first === undefined ? undefined : find(start, first)?.step; return s && s.t !== 'wait' ? s.text ?? ready(s) : ''; });
  const steps = view ? start : draft;
  const task = TASKS.find((x) => x.id === t)!, no = numbers(steps), size = all(steps).length, changed = JSON.stringify(steps) !== JSON.stringify(start);
  const longest = (xs: Step[]): number => xs.reduce((m, s) => m + (s.t === 'do' ? doing(w, t, s)?.min ?? 0 : s.t === 'if' ? Math.max(longest(s.yes), longest(s.no)) : 0), 0);
  const minutes = t === 'lesson' ? longest(steps) : 0;
  const put = (s: Step, at: At) => { setDraft(inside(draft, at.path, (l) => (swap ? l.map((x, i) => (i === at.i ? s : x)) : [...l.slice(0, at.i), s, ...l.slice(at.i)]))); setAdding(undefined); setSwap(false); setSel(undefined); setWords(''); };
  const last = () => Math.max(0, ...all(draft).map((s) => s.id), ...(w.sops[t]?.versions.flatMap((v) => all(v.steps).map((s) => s.id)) ?? [])), id = () => last() + 1;
  const move = (at: At, by: number) => { setDraft(inside(draft, at.path, (l) => { const x = [...l]; [x[at.i], x[at.i + by]] = [x[at.i + by]!, x[at.i]!]; return x; })); setSel(undefined); };
  const drop = (at: At) => { setDraft(inside(draft, at.path, (l) => l.filter((_, i) => i !== at.i))); setSel(undefined); };
  const siblings = (at: At) => { let l = draft; for (const [q, side] of at.path) { const s = l.find((x) => x.id === q); if (s?.t === 'if') l = s[side]; } return l; };
  const Plus = ({ at, text }: { at: At; text?: string }) => view ? null : <button className={text ? 'add wide' : 'add'} aria-label={text ? undefined : 'Add a step here'} onClick={() => { setAdding(at); setSwap(false); setWords(''); }}><Icon name="plus" size={18} />{text}</button>;
  const list = (xs: Step[], path: At['path']) => (
    <ol className="steps">
      {xs.map((s, i) => { const at = { path, i }, n = no.get(s.id)!, bad = fails?.[s.id]; return (
        <li key={s.id}>
          {i > 0 && <Plus at={at} />}
          <button className={`block ${s.t === 'do' ? icon(s) : s.t}`} disabled={view && !onPick} onClick={() => { if (view) onPick!(s.id); else { setSel({ at, step: s, n }); setWords(s.t === 'wait' ? '' : s.text ?? ready(s)); } }}>
            <b className="num">{n}</b><Icon name={icon(s)} size={19} /><span><T>{label(w, s)}</T>{t === 'lesson' && s.t === 'do' && !!doing(w, t, s)?.min && <small>{doing(w, t, s)!.min} min</small>}{waiting(w, t, s) && <small className="waits"><Icon name="clock" size={14} />Waits for the review</small>}{bad ? <small className="bad">Went wrong here {bad} {bad === 1 ? 'time' : 'times'}</small> : null}</span>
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
  const nid = () => (swap ? sel!.step.id : id()), pickAct = (a: Act) => put({ id: nid(), t: 'do', a: a.id }, adding!);
  const was = sel?.step.t === 'if' ? sel.step : undefined, pickIf = (c: string, own?: string) => put({ id: nid(), t: 'if', c, ...(own && { text: own }), yes: swap && was ? was.yes : [], no: swap && was ? was.no : [] }, adding!);
  // new words in the same step: the ready-made block underneath stays until the review has read them
  const reword = () => { const s = sel!.step; if (s.t === 'wait') return; const { text: _, ...bare } = s, same = plain(words) === plain(ready(s)); setDraft(inside(draft, sel!.at.path, (l) => l.map((x) => (x.id === s.id ? (same ? bare : { ...bare, text: words.trim() }) as Step : x)))); setSel(undefined); };
  const writeNew = () => (kind === 'if' ? pickIf('', words.trim()) : put({ id: nid(), t: 'do', a: '', text: words.trim(), k: kind as 'say' }, adding!));
  const said = sel && reviewed(w, t, sel.step), old = sel && sel.step.t !== 'wait' ? ready(sel.step) : '';
  return (
    <main>
      <button className="link" onClick={back}>‹ Back without saving</button>
      <h1>{task.name}</h1>
      <p className="when"><Icon name="arrow" size={18} />{task.start}</p>
      {t === 'lesson' && <div className="clock"><div className="track"><i className={minutes > w.setup.lessonMinutes ? 'over' : ''} style={{ transform: `scaleX(${Math.min(1, minutes / w.setup.lessonMinutes)})` }} /></div><small className="muted">{minutes} of {w.setup.lessonMinutes} minutes{all(steps).some((s) => s.t === 'if') && ' on the longer way'}</small></div>}
      {size ? <p className="muted small">Tap a step to change its words, move it or remove it.</p> : <div className="panel"><p>They will do exactly what you write here, in this order. Whatever you leave out does not happen.</p></div>}
      <div className="sop">{list(steps, [])}</div>
      <div className="actions"><button className="primary" disabled={!size || !changed} onClick={() => save!(steps)}>Save as {w.sops[t]?.versions.at(-1)?.runs === 0 ? 'this version' : `version ${(w.sops[t]?.versions.at(-1)?.n ?? 0) + 1}`}</button><button className="quiet" onClick={() => setDraft(basic(w, t, last()))}>Back to the basic steps</button></div>
      {sel && !adding && <Sheet title="This step" onClose={() => { if (!swap) setSel(undefined); }}>
        <p className="muted small">Step {sel.n}</p>{sel.step.t === 'wait' ? <h2>{label(w, sel.step)}</h2> : <>
          <label className="words"><span>{sel.step.t === 'if' ? 'If …' : 'What they do or say'}</span><textarea rows={2} maxLength={LONGEST} value={words} onChange={(e) => setWords(tidy(e.target.value))} /></label>
          {/\{price\}|\{base\}/.test(words) && <p className="muted small">{'{price}'} turns into your price, and {'{base}'} into your district.</p>}
          {plain(words) !== plain(sel.step.text ?? old) && !!plain(words) ? <><p className="muted small">{plain(words) === plain(old) ? 'These are the ready-made words, so they work at once.' : old ? 'Your words start to work after the weekly review. Until then they follow the ready-made step.' : `Your words start to work after the weekly review. Until then ${sel.step.t === 'if' ? 'the answer is always no' : 'this step is skipped'}.`}</p><div className="actions"><button className="primary" onClick={reword}>Keep these words</button></div></>
            : waiting(w, t, sel.step) ? <p className="muted small">Waits for the weekly review. Until then {old ? <>they follow: <T>{say(w, old)}</T></> : sel.step.t === 'if' ? 'the answer is always no.' : 'this step is skipped.'}</p>
              : said && <p className="muted small">The review understood it as: {said.reason}</p>}</>}
        <div className="tools">
          <button disabled={sel.at.i === 0} onClick={() => move(sel.at, -1)}><Icon name="up" />Up</button>
          <button disabled={sel.at.i >= siblings(sel.at).length - 1} onClick={() => move(sel.at, 1)}><Icon name="down" />Down</button>
          <button onClick={() => { const k = icon(sel.step); setKind(k === 'clock' ? 'wait' : k === 'fork' ? 'if' : k as Kind); setWords(''); setSwap(true); setAdding(sel.at); }}><Icon name="swap" />Swap</button>
          <button onClick={() => drop(sel.at)}><Icon name="bin" />Remove</button>
        </div>
        {sel.step.t === 'if' && (sel.step.yes.length + sel.step.no.length > 0) && <p className="muted small">Removing it also removes the steps inside.</p>}
      </Sheet>}
      {adding && <Sheet title={swap ? 'Swap this step' : 'Add a step'} onClose={() => { setAdding(undefined); setSwap(false); setSel(undefined); }}>
        <div className="kinds" role="group" aria-label="Kind of step">{(swap && was ? kinds.filter(([k]) => k === 'if') : shown.filter(([k]) => !swap || k !== 'if')).map(([k, n]) => <button key={k} aria-pressed={kind === k} onClick={() => setKind(k)}><Icon name={k === 'if' ? 'fork' : k === 'wait' ? 'clock' : k} />{n}</button>)}</div>
        {kind !== 'wait' && <div className="own"><label className="words"><span>{kind === 'if' ? 'Your own If …' : 'In your own words'}</span><textarea rows={2} maxLength={LONGEST} placeholder={EXAMPLE[kind]} value={words} onChange={(e) => setWords(tidy(e.target.value))} /></label>{!!plain(words) && <div className="actions"><button className="primary" onClick={writeNew}>{swap ? 'Use it' : 'Add it'}</button></div>}<p className="muted small">{plain(words) ? 'It starts to work after the weekly review.' : 'Or pick a ready one. Those work at once.'}</p></div>}
        <div className="library">
          {(kind === 'if' && (!deep || swap)) ? CONDS.filter((c) => c.tasks.includes(t)).map((c) => <button key={c.id} className="block if" onClick={() => pickIf(c.id)}><Icon name="fork" size={19} /><span>If {c.text}</span></button>)
            : kind === 'wait' ? WAITS.map((d) => <button key={d} className="block wait" onClick={() => put({ id: nid(), t: 'wait', days: d }, adding)}><Icon name="clock" size={19} /><span>Wait {d} {d === 1 ? 'day' : 'days'}</span></button>)
              : acts.map((a) => <button key={a.id} className={`block ${a.kind}`} onClick={() => pickAct(a)}><Icon name={a.kind} size={19} /><span><T>{say(w, a.text)}</T>{t === 'lesson' && a.min > 0 && <small>{a.min} min</small>}</span></button>)}
        </div>
      </Sheet>}
    </main>
  );
}
