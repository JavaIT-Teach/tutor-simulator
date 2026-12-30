/** Turns a finished piece of work into what an employee would tell you: what happened, why, and what they would change. */
import { ASK, SAW, SPARE, TYPE } from '../data/reports';
import type { Mark, Run, World } from './types';
import { all, current, doing, downs, NEED, task } from './sop';
import { membersOf } from './core';

export interface Problem { step?: number; n?: number; text?: string; said: string; more?: string; fix: string; weight: number; /** Nothing to change: the step is not at fault. */ calm?: boolean }
export interface Report { problems: Problem[]; /** Steps that people took badly in the same version, most often first. */ again: number; of: number; odds?: number; changed: boolean }

const version = (w: World, r: Pick<Run, 'task' | 'v'>) => w.sops[r.task]?.versions.find((v) => v.n === r.v);
const names = (xs: string[]) => (xs.length > 3 ? `${xs.slice(0, 2).join(', ')} and ${xs.length - 2} others` : xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : xs[0] ?? '');
const bad = (m: Mark) => (m.points ?? 0) < 0 || !!m.gap;

/** The harmful lines of a step. Work done before the reports existed is judged by what is true about them now. */
function harms(w: World, r: Run, m: Mark): NonNullable<Mark['why']> {
  if (m.why) return m.why;
  const s = all(version(w, r)?.steps ?? []).find((x) => x.id === m.step), p = w.students.find((x) => x.id === r.sid), g = w.groups.find((x) => x.id === r.gid);
  const a = s?.t === 'do' ? doing(w, r.task, s) : undefined;
  return a && (p || g) ? downs({ w, s: p, g, run: { ...r, did: [] }, group: g ? membersOf(w, g.id) : [] }, a) : [];
}

function ofMark(w: World, r: Run, m: Mark): Problem {
  const base = { step: m.step || undefined, n: m.n || undefined, text: m.text, weight: Math.abs(m.points ?? 4) }, s = all(version(w, r)?.steps ?? []).find((x) => x.id === m.step);
  if (s?.t === 'wait') return r.task === 'lesson' ? { ...base, said: 'A lesson cannot wait for days, so I skipped it.', fix: 'Take this step out.' }
    : { ...base, said: `I left them alone for ${s.days} ${s.days === 1 ? 'day' : 'days'}, as written. They cooled off.`, fix: s.days > 1 ? 'Make the wait shorter.' : 'Take the wait out, and do the next step at once.' };
  if (!m.step) return { ...base, text: undefined, said: `${m.text}. They sat and talked in their own language.`, fix: 'Add a step to fill the time.' };
  const lack = m.lack;
  if (lack === 'pupil' || (!lack && m.gap && m.note?.startsWith('The student is an adult'))) return { ...base, said: 'The student is an adult, so there was no parent to talk to.', fix: 'Put this step behind the If “the student is an adult”, on the No side.' };
  const need = lack ?? (m.gap ? Object.keys(NEED).find((k) => k !== 'pupil' && m.note?.includes(NEED[k]!)) : undefined);
  if (need) return { ...base, weight: Math.max(5, base.weight), said: s?.t === 'if' ? `I did not know ${NEED[need]}, so I could not answer this If. I went on as if the answer was no.` : `I did not know ${NEED[need]}. No step before this one told me to ask.`, fix: `Add ${ASK[need] ?? `a question about ${NEED[need]}`} before step ${m.n}.` };
  if (m.note?.startsWith('No time left')) { const [left, of] = m.note.match(/\d+/g) ?? []; return { ...base, weight: 9, said: `We ran out of time here. This step takes ${of} minutes and I had ${left} left.`, fix: 'Take one longer step out before it, or swap this one for something shorter.' }; }
  const h = harms(w, r, m).slice().sort((a, b) => a.by - b.by), id = s?.t === 'do' ? doing(w, r.task, s)?.id ?? s.a : '', word = (k: string) => k.split(' ').find((x) => TYPE[x.replace('!', '')])?.replace('!', '') ?? '';
  const tell = (k: string) => SAW[k ? `${id}:${k}` : id] ?? TYPE[word(k)] ?? 'They did not like it.', top = h[0];
  const who = top?.who?.length ? `${names(top.who)}: ` : '';
  if (m.again) return { ...base, said: r.task === 'lesson' ? 'We had already done this today. They noticed.' : 'They had heard this from us already.', fix: 'Take the second one out.' };
  if (!top) return { ...base, said: 'They did not take it well, and did not say why.', fix: 'Try another step here.' };
  const cond = top.k.split(' ').map((x) => (x === 'poor' ? 'they asked about the price' : SPARE[x.replace('!', '')])).find(Boolean), ready = cond && !top.k.includes('!k:');
  if (top.k === 'poor' && r.task === 'trial') return { ...base, said: who + tell(top.k), more: h[1] && tell(h[1].k), fix: 'Offer something smaller after the price, or ask about the budget before the trial.' };
  return {
    ...base, said: who + tell(top.k), more: h[1] && tell(h[1].k),
    fix: top.k === '!k:goal' ? `Ask ${ASK.goal} before step ${m.n}.` : top.k === '!practised' ? 'Put a speaking task before it.' : top.k === '!late' ? 'Put a wait of two days before it.' : top.k === '!paid' ? 'Check the money first, and use the If “the money has arrived”.'
      : ready && r.task !== 'lesson' ? `Swap this step, or use the If “${cond}”, so that such people do not get it.` : ready && ['mixed', 'big'].some((x) => top.k.includes(x)) ? `Use the If “${cond}”, and do something else then.`
        : top.k ? 'It works for some people, but not for these. Swap it if it keeps happening.' : 'Nearly everybody takes this step badly. Swap it or take it out.',
  };
}

const END: Partial<Record<Run['task'], [string, string]>> = {
  enquiry: ['I had no step left, so I did not offer them anything. They waited, then stopped writing.', 'Add a last step that offers something, like “Book a free trial lesson”.'],
  trial: ['The trial ended and no step told me to ask them. They said thank you and left.', 'Add “Ask them to join” as the last step.'],
  leaving: ['I had no step that asks them to stay, so I did not ask.', 'Add “Ask them to stay” as the last step.'],
  late: ['I did every step and the money still has not come.', 'Add a wait of two or three days, then a stronger step, or “Pass it to you”.'],
};
const FLAT: Partial<Record<Run['task'], [string, string]>> = {
  absent: ['Nothing went badly, but nothing helped them either. They answered “ok”.', 'Add a step that helps, such as sending what they missed.'],
  progress: ['They read it and did not answer. Nothing in it was about them.', 'Add a step that says one personal thing.'],
};

export function report(w: World, r: Run): Report {
  const v = version(w, r), now = current(w.sops[r.task]), kept = (id?: number) => id !== undefined && all(now?.steps ?? []).some((s) => s.id === id);
  const seen = new Set<string>(), problems = r.marks.filter(bad).map((m) => ofMark(w, r, m)).filter((p) => { const k = `${p.step}`; if (seen.has(k)) return false; seen.add(k); return true; });
  for (const c of r.extra ?? []) if ((c.points ?? 0) <= -3) problems.push({ said: c.label, fix: FIX[c.label.split(':')[0]!] ?? '', weight: -c.points!, calm: true });
  problems.sort((a, b) => b.weight - a.weight);
  if (r.state === 'failed') {
    const end = END[r.task];
    // an older report has no `out` mark: then the words of the ending tell
    if (end && (r.out ?? (r.end ?? '').startsWith(task(r.task).ran))) problems.unshift({ said: end[0], fix: end[1], weight: 99 });
    else if (!problems.length) { const f = FLAT[r.task]; problems.push(f && r.odds === undefined ? { said: f[0], fix: f[1], weight: 1 } : { said: r.odds !== undefined && r.odds >= 0.5 ? 'Every step went fine. They still said no, and gave no reason.' : 'No step annoyed them, but nothing made them want it either.', fix: r.odds !== undefined && r.odds >= 0.5 ? 'I would change nothing after one case like this.' : 'Add a step that shows we understood what they need.', weight: 1, calm: r.odds !== undefined && r.odds >= 0.5 }); }
  }
  return { problems, again: r.bad !== undefined ? v?.fails[r.bad] ?? 0 : 0, of: v?.runs ?? 0, odds: r.odds, changed: !!now && now.n !== r.v && !kept(r.bad) };
}
const FIX: Record<string, string> = {
  'More than they can easily pay': 'The steps did not cause this. A lower price, or fewer adverts where budgets are low, would.',
  'Nobody had told them the price': 'Add the price before the step that asks them to join.',
  'I was not warm enough with them': 'The steps are not the problem. Someone who is better with people would do this better.',
  'I am not a strong teacher yet': 'The steps are not the main problem. A stronger teacher, or an easier group, would help.',
  'I have lost interest in this job': 'The steps are not the main problem. Better pay, or a talk with me, would help.',
};
/** One sentence for lists and history. */
export const brief = (w: World, r: Run): string => { const p = r.state === 'failed' ? report(w, r).problems[0] : undefined; return p ? `${p.n ? `Step ${p.n}: ` : ''}${p.said}` : r.end ?? ''; };

export interface Pattern { n: number; step?: number; text?: string; said: string; fix: string }
/** What keeps going wrong in the version in use, from the reports that are still kept. */
export function patterns(w: World, t: Run['task']): { of: number; list: Pattern[] } {
  const v = current(w.sops[t]), runs = w.runs.filter((r) => r.task === t && r.v === v?.n && r.state === 'failed'), by = new Map<string, { n: number; said: Map<string, number>; p: Problem }>();
  for (const r of runs) {
    const p = report(w, r).problems[0]; if (!p) continue;
    const k = `${p.step ?? p.fix}`, x = by.get(k) ?? { n: 0, said: new Map(), p }; x.n++; const line = p.said.replace(/^[^:.]{2,40}: /, ''); x.said.set(line, (x.said.get(line) ?? 0) + 1); by.set(k, x);
  }
  return { of: runs.length, list: [...by.values()].sort((a, b) => b.n - a.n).slice(0, 3).map(({ n, said, p }) => ({ n, step: p.step, text: p.text && `Step ${p.n}: ${p.text}`, said: [...said].sort((a, b) => b[1] - a[1])[0]![0], fix: p.fix })) };
}
