import type { Run } from '../engine/types';
import { T } from './ui';
import { Icon } from './art';

/** What really happened, step by step. The block where it went wrong is marked. */
export function Trace({ run, short }: { run: Run; short?: boolean }) {
  const hi = Math.max(8, ...run.marks.map((m) => Math.abs(m.points ?? 0)));
  const at = run.marks.findIndex((m) => m.step === run.bad), list = short && at > 2 ? run.marks.slice(at - 2, at + 2) : short ? run.marks.slice(0, 4) : run.marks;
  return (
    <ol className="trace">{list.map((m, i) => (
      <li key={i} className={run.bad !== undefined && m.step === run.bad ? 'broke' : m.gap ? 'gap' : ''}>
        <b className="num">{m.n || <Icon name="clock" size={15} />}</b>
        <div><span><T>{m.text}</T></span>{m.note && <small>{m.gap && <Icon name="warn" size={15} />}{m.note}</small>}</div>
        {m.points ? <i role="img" aria-label={m.points > 0 ? 'went down well' : 'went down badly'}><em className={m.points > 0 ? 'pos' : 'neg'} style={{ width: `${Math.min(50, Math.abs(m.points) / hi * 50)}%` }} /></i> : <i className="none" />}
      </li>))}
    </ol>
  );
}
