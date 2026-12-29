import { Component, useEffect, useRef, useState, type ReactNode } from 'react';
import type { World } from '../engine/types';
import { exportSave, importSave, migrate } from '../engine/save';
import { showDate } from '../engine/dates';
import { copies, homeScreen, insideApp, installed, onPhone, openCopy, read, type Copy } from './storage';

const when = (at: number) => new Date(at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export async function saveFile(w: World): Promise<boolean> {
  const f = new File([exportSave(w)], `career-${w.date}.tutorsave.json`, { type: 'application/json' });
  if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); return true; } catch (e) { if ((e as Error).name === 'AbortError') return false; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  return true;
}

/** Earlier copies on this phone, and loading a file. Works with no career open. */
export function Recover({ load, replaces }: { load: (w: World) => void; replaces?: boolean }) {
  const [list, setList] = useState<Copy[]>([]), [next, setNext] = useState<World>(), [msg, setMsg] = useState(''), file = useRef<HTMLInputElement>(null);
  useEffect(() => { void copies().then(setList); }, []);
  const take = (f: () => Promise<World>) => f().then((w) => { setMsg(''); if (replaces) setNext(w); else load(w); }, (e: Error) => { setNext(undefined); setMsg(e.message); });
  return <>
    {list.length > 0 && <ul className="list">{list.map((c) => <li key={c.id}><button className="rowbtn" onClick={() => take(async () => { const w = await openCopy(c.id); if (!w) throw new Error('That copy could not be opened.'); return migrate(w); })}><span>{showDate(c.date, true)}<small>{c.people} {c.people === 1 ? 'student' : 'students'}{c.at ? `, saved ${when(c.at)}` : ', from an earlier version'}</small></span><span className="go-on">Open</span></button></li>)}</ul>}
    <div className="actions"><button onClick={() => file.current?.click()}>Load a file</button></div>
    <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void take(async () => importSave(await f.text())); }} />
    {next && <div className="note"><p>Go back to {showDate(next.date, true)}? Where you are now is kept as a copy.</p><div className="actions"><button className="primary" onClick={() => load(next)}>Go back to it</button><button className="quiet" onClick={() => setNext(undefined)}>Cancel</button></div></div>}
    {msg && <p className="error" role="alert">{msg}</p>}
  </>;
}

/** Where a career is safe, said before anybody spends hours on one. */
export function Place() {
  if (installed() || !onPhone) return null;
  return <div className="note"><p>{insideApp() ? <><b>This window belongs to another app.</b> It can forget your career when it closes. Open the page in your browser first.</> : <><b>Play from your Home Screen.</b> {homeScreen} The icon and the browser keep separate careers, so start in the one you will use.</>}</p></div>;
}

export function Failed({ why, retry, load, fresh }: { why: string; retry: () => void; load: (w: World) => void; fresh: () => void }) {
  const [sure, setSure] = useState(false);
  return <main className="setup"><h1>Your career did not open</h1>
    <p>It is probably still on this phone. The phone’s storage did not answer. Close the game completely, open it again, or try here.</p>
    <div className="actions"><button className="primary" onClick={retry}>Try again</button></div>
    <h2>Other ways back</h2><Recover load={load} />
    <h2>Start again</h2>
    {sure ? <><p>Anything still on this phone is kept as a copy if it can be read.</p><div className="actions"><button className="danger" onClick={fresh}>Start a new career</button><button className="quiet" onClick={() => setSure(false)}>Cancel</button></div></> : <button className="quiet" onClick={() => setSure(true)}>Start a new career</button>}
    <p className="muted small">Reason: {why}.</p></main>;
}

/** A mistake in the game must never look like a lost career. */
export class Guard extends Component<{ children: ReactNode }, { bad?: string }> {
  state: { bad?: string } = {};
  static getDerivedStateFromError(e: Error) { return { bad: e.message }; }
  render() {
    if (this.state.bad === undefined) return this.props.children;
    return <main className="setup"><h1>Something broke on this screen</h1><p>Your career is saved. This is a mistake in the game, not something you did.</p>
      <div className="actions"><button className="primary" onClick={() => location.reload()}>Open the game again</button><button onClick={() => void read<World>('career').then((w) => w && saveFile(w))}>Save a copy</button></div><p className="muted small">Reason: {this.state.bad}</p></main>;
  }
}
