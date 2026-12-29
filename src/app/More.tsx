import { useRef, useState } from 'react';
import type { LogEntry, World } from '../engine/types';
import { ASSUMPTIONS } from '../engine/core';
import { setAssumption, updateSetup } from '../engine/cards';
import { exportSave, importSave } from '../engine/save';
import type { WorldData } from '../engine/worldData';
import { showDate } from '../engine/dates';
import { SetupForm } from './SetupForm';
import { Causes, Money, Section, Sheet, T } from './ui';

export type Page = 'more' | 'history' | 'news' | 'assumptions' | 'setup' | 'saves';
const host = (u: string) => new URL(u).hostname.replace(/^www\./, '');
const Back = ({ go }: { go: (p: Page) => void }) => <button className="link back" onClick={() => go('more')}>‹ More</button>;
const Src = ({ url }: { url: string }) => !url.startsWith('https://') ? <>Written by the weekly AI review, not real news</> : <a href={url} target="_blank" rel="noreferrer">{host(url)}</a>;

function History({ w, go }: { w: World; go: (p: Page) => void }) {
  const [major, setMajor] = useState(true), [show, setShow] = useState(60), [sel, setSel] = useState<LogEntry>();
  const all = w.log.filter((l) => !major || l.major).reverse();
  return (
    <main><Back go={go} /><h1>History</h1>
      <div className="picks"><button aria-pressed={major} onClick={() => setMajor(true)}>Turning points</button><button aria-pressed={!major} onClick={() => setMajor(false)}>Everything</button></div>
      <ul className="list timeline">{all.slice(0, show).map((l) => <li key={l.id}><button className="rowbtn" onClick={() => setSel(l)}><span><T>{l.title}</T><small>{showDate(l.date, true)}</small></span><span className={l.tone ?? 'muted'}>{l.causes.length ? 'Why' : ''}</span></button></li>)}</ul>
      {all.length > show && <button className="quiet" onClick={() => setShow(show + 100)}>Show more</button>}
      {sel && <Sheet title={sel.title} onClose={() => setSel(undefined)} key={sel.id}>
        <p className="muted small">{showDate(sel.date, true)}</p><h2><T>{sel.title}</T></h2>{sel.detail && <p><T>{sel.detail}</T></p>}
        {sel.causes.length > 0 && <><h3>Why it happened</h3><Causes list={sel.causes} /></>}
        {sel.causes.map((c) => w.log.find((l) => l.id === c.logId)).filter((l): l is LogEntry => !!l).map((l) => <button key={l.id} className="quiet" onClick={() => setSel(l)}>Go back to: <T>{l.title}</T></button>)}
      </Sheet>}
    </main>
  );
}

/** News may hold amounts written as {m:440000}, so they follow the currency switch. */
const marked = (t: string) => t.replace(/\{m:(\d+)\}/g, '⟦$1⟧');
function News({ data, go }: { data: WorldData; go: (p: Page) => void }) {
  return (
    <main><Back go={go} /><h1>What’s new in Tashkent</h1>
      <p className="muted">Real news that changed the game, and new story from the weekly AI review. Last checked {showDate(data.updatedOn, true)}.</p>
      {[...data.changelog].sort((a, b) => (a.date < b.date ? 1 : -1)).map((c, i) => (
        <Section key={i} title={<T>{marked(c.title)}</T>}>
          <p><T>{marked(c.body)}</T></p><p><b>In the game:</b> <T>{marked(c.effect)}</T></p>
          <p className="muted small"><i className={`tag ${c.label}`}>{c.label}</i> {showDate(c.date, true)} · <Src url={c.source} /></p>
        </Section>))}
    </main>
  );
}

function Assumptions({ w, data, apply, go }: { w: World; data: WorldData; apply: (w: World) => void; go: (p: Page) => void }) {
  const [sel, setSel] = useState<string>(), [v, setV] = useState('');
  const feed = (id: string) => data.assumptions.find((a) => a.id === id && w.feed.values[id] !== undefined);
  const row = (id: string) => {
    const a = ASSUMPTIONS.find((x) => x.id === id)!, f = feed(id), mine = w.overrides[id];
    return { ...a, value: w.feed.values[id] ?? a.value, label: f?.label ?? a.label, source: f?.source ?? a.source, note: f?.note ?? a.note, date: f?.date, mine };
  };
  const show = (n: number, unit: string) => (unit.startsWith('sum') ? <><Money n={n} />{unit.slice(3)}</> : <span className="num">{n} {unit}</span>);
  const s = sel ? row(sel) : undefined;
  const parsed = Number(v.replace(/\s/g, '').replace(',', '.')), ok = v.trim() !== '' && Number.isFinite(parsed) && parsed >= 0;
  return (
    <main><Back go={go} /><h1>Assumptions</h1>
      <p className="muted">Every number the game runs on. Most are guesses. Replace them with real ones as you learn them.</p>
      {[...new Set(ASSUMPTIONS.map((a) => a.group))].map((g) => (
        <details key={g} className="panel fold"><summary>{g}</summary><ul className="list">{ASSUMPTIONS.filter((a) => a.group === g).map((a) => { const r = row(a.id); return (
          <li key={a.id}><button className="rowbtn" onClick={() => { setSel(a.id); setV(String(r.mine ?? r.value)); }}><span>{r.name}<small>{show(r.mine ?? r.value, r.unit)}</small></span><i className={`tag ${r.mine !== undefined ? 'mine' : r.label}`}>{r.mine !== undefined ? 'yours' : r.label}</i></button></li>); })}</ul></details>))}
      <p className="muted small">The amounts and chances inside life events are guesses too. “Size of event costs and income” scales the amounts.</p>
      {s && <Sheet title={s.name} onClose={() => setSel(undefined)}>
        <h2>{s.name}</h2>
        <p><i className={`tag ${s.label}`}>{s.label}</i> The game’s figure: {show(s.value, s.unit)}</p>
        {s.note && <p>{s.note}</p>}
        <p className="muted small">{s.source ? <>Source: <Src url={s.source} />{s.date && `, ${showDate(s.date, true)}`}</> : 'No source yet.'}</p>
        <label className="field"><span>Your figure, in {s.unit}</span><span className="input"><input inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} /></span></label>
        <div className="actions"><button className="primary" disabled={!ok} onClick={() => { apply(setAssumption(w, s.id, parsed)); setSel(undefined); }}>Use my figure</button>
          {s.mine !== undefined && <button className="quiet" onClick={() => { apply(setAssumption(w, s.id, undefined)); setSel(undefined); }}>Go back to the game’s figure</button>}</div>
      </Sheet>}
    </main>
  );
}

function Saves({ w, load, restart, go }: { w: World; load: (w: World) => void; restart: () => void; go: (p: Page) => void }) {
  const file = useRef<HTMLInputElement>(null), [msg, setMsg] = useState(''), [sure, setSure] = useState(false), [next, setNext] = useState<World>();
  const save = async () => {
    const f = new File([exportSave(w)], `career-${w.date}.tutorsave.json`, { type: 'application/json' });
    if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  return (
    <main><Back go={go} /><h1>Save file</h1>
      <p>Your career saves itself after every decision. Keep a copy too, because clearing browser data deletes it.</p>
      <p className="note">The file holds the figures you typed in setup. Share it only with people you trust.</p>
      <div className="actions"><button className="primary" onClick={save}>Save a copy</button><button onClick={() => file.current?.click()}>Load a copy</button></div>
      <input ref={file} type="file" accept=".json,application/json" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; try { setNext(importSave(await f.text())); setMsg(''); } catch (x) { setNext(undefined); setMsg((x as Error).message); } }} />
      {next && <div className="note"><p>This replaces your current career with the one from {showDate(next.date, true)}.</p><div className="actions"><button className="primary" onClick={() => load(next)}>Load it</button><button className="quiet" onClick={() => setNext(undefined)}>Cancel</button></div></div>}
      {msg && <p className="error" role="alert">{msg}</p>}
      <Section title="New career">
        <p className="muted">This replaces your current career. Save a copy first if you want it back.</p>
        {sure ? <div className="actions"><button className="danger" onClick={restart}>Replace it and start fresh</button><button className="quiet" onClick={() => setSure(false)}>Cancel</button></div> : <button className="quiet" onClick={() => setSure(true)}>Start a new career</button>}
      </Section>
      <p className="muted small">Career seed: {w.seed}. Mention it if you report a bug.</p>
    </main>
  );
}

export function More(p: { w: World; data: WorldData; fresh: boolean; page: Page; go: (p: Page) => void; apply: (w: World) => void; load: (w: World) => void; restart: () => void }) {
  const { w, data, page, go, apply } = p;
  if (page === 'history') return <History w={w} go={go} />;
  if (page === 'news') return <News data={data} go={go} />;
  if (page === 'assumptions') return <Assumptions w={w} data={data} apply={apply} go={go} />;
  if (page === 'saves') return <Saves w={w} load={p.load} restart={p.restart} go={go} />;
  if (page === 'setup') return <SetupForm start={{ ...w.setup, price: w.business.price, salary: w.setup.hasJob ? w.job.salary : w.setup.salary }} onDone={(s) => { apply(updateSetup(w, s)); go('more'); }} onCancel={() => go('more')} />;
  const items: [Page, string, string][] = [['history', 'History', 'What happened, and why'], ['news', 'What’s new in Tashkent', `Updated ${showDate(data.updatedOn, true)}`], ['assumptions', 'Assumptions', 'Every number, with its source'], ['setup', 'Setup', 'Your job, contract and prices'], ['saves', 'Save file', 'Keep, load or start again']];
  return <main><h1>More</h1><ul className="list big">{items.map(([id, t, s]) => <li key={id}><button className="rowbtn" onClick={() => go(id)}><span>{t}<small>{s}</small></span>{id === 'news' && p.fresh ? <i className="tag mine">new</i> : <span className="muted">›</span>}</button></li>)}</ul></main>;
}
