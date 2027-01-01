import { useCallback, useEffect, useRef, useState } from 'react';
import type { Result, Setup, World } from '../engine/types';
import type { Currency } from '../engine/format';
import { applyWorldData, type WorldData } from '../engine/worldData';
import { newWorld, nextDay, runToNext } from '../engine/sim';
import { decide, viewCard } from '../engine/cards';
import { showDate, showWeekday } from '../engine/dates';
import { handOver } from '../engine/team';
import { settled } from '../engine/core';
import { migrate } from '../engine/save';
import { keepNow, loadCareer, newerElsewhere, read, saveCareer, saveQuick, write } from './storage';
import { Failed } from './Rescue';
import { fetchWorld, localWorld } from './worldFeed';
import { Causes, Cur, Sheet, T, calm } from './ui';
import { SetupForm } from './SetupForm';
import { Home } from './Home';
import { People } from './People';
import { Business } from './Business';
import { CityTab } from './CityTab';
import { TeamTab } from './TeamTab';
import { Icon, Verdict } from './art';
import { You } from './You';
import { More, type Page } from './More';

type Tab = 'home' | 'people' | 'team' | 'city' | 'business' | 'you' | 'more';
const TABS: [Tab, string][] = [['home', 'Home'], ['people', 'People'], ['team', 'Team'], ['city', 'City'], ['business', 'Money'], ['you', 'You']];
interface Prefs { cur: Currency; seenNews: string; /** The old career the player chose to go on with. */ stay?: number }

export function App() {
  const [w, setW] = useState<World>(), [data, setData] = useState<WorldData>(), [prefs, setPrefs] = useState<Prefs>({ cur: 'UZS', seenNews: '' });
  const [tab, setTab] = useState<Tab>('home'), [page, setPage] = useState<Page>('more'), [deep, setDeep] = useState('');
  const [result, setResult] = useState<Result>(), [told, setTold] = useState<Result>(), [running, setRunning] = useState(false), [problem, setProblem] = useState(''), [lost, setLost] = useState<string>();
  const now = useRef<World>(undefined), stop = useRef(false), [way, setWay] = useState(''), [prefsRead, setPrefsRead] = useState(false);

  const show = useCallback((x: World) => { now.current = settled(x); setW(x); }, []);
  const save = useCallback((x: World) => {
    saveCareer(x).then((newer) => { setProblem(''); if (newer) { show(migrate(newer)); setResult({ title: 'You played on in another window', text: 'This is the newest version of your career. What was open here is kept as a copy.', causes: [] }); } },
      (e: Error) => setProblem(`Not saved (${e?.name ?? 'unknown reason'}). Keep this page open and save a file: More, Save file.`));
  }, [show]);
  // saving a long career takes a moment, so it waits until the movement on the screen is over. Leaving the app saves at once (see away)
  const soon = useRef<ReturnType<typeof setTimeout>>(undefined);
  const later = useCallback(() => { clearTimeout(soon.current); soon.current = setTimeout(() => { if (now.current) save(now.current); }, 450); }, [save]);
  const apply = useCallback((x: World) => { show(x); later(); }, [show, later]);
  const savePrefs = (p: Prefs) => { setPrefs(p); void write('prefs', p).catch(() => {}); };

  const start = useCallback(async () => {
    setLost(undefined);
    const local = await localWorld();
    void read<Prefs>('prefs').then((p) => { if (p) setPrefs(p); setPrefsRead(true); }, () => setPrefsRead(true));
    let got = await loadCareer();
    if (got.state === 'failed') { await new Promise((ok) => setTimeout(ok, 700)); got = await loadCareer(); }
    if (got.state === 'found') {
      const old = got.world;
      try { if (old.schema !== 6) await write('before-upgrade', old).catch(() => {}); void keepNow(old).catch(() => {}); apply(applyWorldData(handOver(migrate(old)), local)); }
      catch (e) { setLost(`The career could not be read: ${(e as Error).message}`); }
    } else if (got.state === 'failed') setLost(got.why);
    setData(local);
    const fresh = await fetchWorld(local);
    if (fresh) { setData(fresh); if (now.current) apply(applyWorldData(now.current, fresh)); }
  }, [apply]);

  useEffect(() => {
    void start();
    const online = () => void localWorld().then(async (have) => { const f = await fetchWorld(have); if (f) { setData(f); if (now.current) apply(applyWorldData(now.current, f)); } });
    const away = () => { if (now.current) { saveQuick(now.current); save(now.current); } };
    const turn = () => { if (document.visibilityState === 'hidden') away(); else if (now.current) void newerElsewhere().then((x) => x && show(migrate(x))); };
    addEventListener('online', online); addEventListener('pagehide', away); document.addEventListener('visibilitychange', turn);
    return () => { removeEventListener('online', online); removeEventListener('pagehide', away); document.removeEventListener('visibilitychange', turn); };
  }, [apply, save, show, start]);

  if (!data) return null;
  const rate = { uzsPerUsd: data.rate.uzsPerUsd, date: data.rate.date };
  const newest = data.updatedOn;

  const open = (x: World) => { setLost(undefined); apply(applyWorldData(x, data)); setTab('home'); setPage('more'); scrollTo(0, 0); };
  if (!w && lost !== undefined) return <><Failed why={lost} retry={() => void start()} load={open} fresh={() => setLost(undefined)} /></>;
  if (!w) return <><SetupForm load={open} onDone={(s: Setup) => {
    void navigator.storage?.persist?.();
    apply(applyWorldData(newWorld(s, crypto.getRandomValues(new Uint32Array(1))[0]!), data)); setTab('home'); setPage('more'); scrollTo(0, 0);
  }} /></>;

  // careers from the test version are offered a fresh start with the checked numbers. Nothing of them is lost
  if (!w.real && prefsRead && prefs.stay !== w.seed) return <SetupForm again={w.setup} onCancel={() => savePrefs({ ...prefs, stay: w.seed })} onDone={async (s) => {
    await keepNow(w).catch(() => {});
    const x = newWorld(s, crypto.getRandomValues(new Uint32Array(1))[0]!); x.overrides = { ...w.overrides };
    open(x);
  }} />;

  const go = (to: string) => {
    const t = { growth: 'city', results: 'people' }[to] ?? to, at = (x: string) => TABS.findIndex(([id]) => id === x);
    setWay(t === tab || at(t) < 0 || at(tab) < 0 ? '' : at(t) > at(tab) ? 'next' : 'back');
    setDeep(to); if (t === 'history') { setTab('more'); setPage('history'); } else setTab(t as Tab);
    scrollTo(0, 0);
  };
  const goPage = (p: Page) => { setPage(p); scrollTo(0, 0); if (p === 'news') savePrefs({ ...prefs, seenNews: newest }); };
  const toCard = () => setTimeout(() => (document.querySelector('.told') ?? document.querySelector('.card'))?.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth' }), 60);
  const choose = (card: number, id: string) => {
    const r = decide(w, card, id); apply(r.world);
    const c = w.inbox.find((x) => x.id === card), picked = c && viewCard(w, c).choices.find((x) => x.id === id), same = picked?.label === r.result.title;
    // the player just read the choice, so its name is not repeated
    setTold(r.result.title ? { ...r.result, title: same ? r.result.text : r.result.title } : undefined);
    if (id.startsWith('ask:')) return;
    if (picked?.go) go(picked.go); else if (r.world.inbox.length) toCard(); else scrollTo({ top: 0 });
  };
  const run = async () => {
    if (running) { stop.current = true; return; }
    setTold(undefined); setTab('home'); scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' });
    if (calm()) { apply(runToNext(w)); toCard(); return; }
    stop.current = false; setRunning(true);
    for (let i = 0; i < 62 && !stop.current; i++) {
      const x = nextDay(now.current!); show(x); if (i % 14 === 13) save(x);
      if (x.inbox.length) break;
      await new Promise((ok) => setTimeout(ok, 110));
    }
    setRunning(false); later();
    if (now.current!.inbox.length) toCard();
  };

  const blocked = w.inbox.length > 0 && !running;
  return (
    <Cur.Provider value={{ cur: prefs.cur, rate }}>
      <header className="bar">
        <div><b className="num">{showDate(w.date, true)}</b><span>{showWeekday(w.date).slice(0, 3)}</span></div>
        <button className="cur" onClick={() => savePrefs({ ...prefs, cur: prefs.cur === 'UZS' ? 'USD' : 'UZS' })} aria-label={`Money is shown in ${prefs.cur === 'UZS' ? 'sum' : 'dollars'}. Tap to switch.`}><i aria-hidden className={prefs.cur === 'UZS' ? 'on' : ''}>sum</i><i aria-hidden className={prefs.cur === 'USD' ? 'on' : ''}>$</i></button>
        <button className="menu" aria-label="More" aria-current={tab === 'more' ? 'page' : undefined} disabled={running} onClick={() => { setPage('more'); go('more'); }}><Icon name="more" />{prefs.seenNews < newest && <i className="pip" />}</button>
        <p className="rate">$1 = {rate.uzsPerUsd.toLocaleString('en-US', { maximumFractionDigits: 0 })} sum</p>
      </header>
      <div className={`view ${way}`} key={tab + page}>
        {tab === 'home' && <Home w={w} onChoose={choose} go={go} running={running} told={told} more={() => setResult(told)} />}
        {tab === 'people' && <People start={deep === 'results' ? 'results' : undefined} go={go} w={w} apply={apply} home={() => go('home')} report={(r) => { apply(r.world); setResult(r.result); }} />}
        {tab === 'team' && <TeamTab w={w} apply={apply} home={() => go('home')} go={go} report={(r) => { apply(r.world); setResult(r.result); }} />}
        {tab === 'city' && <CityTab start={deep === 'growth' ? 'chain' : undefined} w={w} go={go} apply={apply} report={(r) => { apply(r.world); setResult(r.result); }} />}
        {tab === 'business' && <Business w={w} apply={apply} go={go} report={(r) => { apply(r.world); setResult(r.result); }} />}
        {tab === 'you' && <You w={w} apply={apply} go={go} report={(r) => { apply(r.world); setResult(r.result); }} />}
        {tab === 'more' && <More w={w} data={data} fresh={prefs.seenNews < newest} page={page} go={goPage} apply={apply} load={async (x) => { await keepNow(w).catch(() => {}); open(x); }} restart={async () => { await keepNow(w).catch(() => {}); now.current = undefined; setW(undefined); }} />}
      </div>
      <footer className="dock">
        {problem && <p className="error" role="alert">{problem}</p>}
        <button className="primary go" onClick={blocked ? () => { setTab('home'); toCard(); } : run}>{running ? 'Pause' : blocked ? 'Something needs you' : 'Continue'}</button>
        <nav>{tab !== 'more' && <i className="marker" aria-hidden style={{ transform: `translateX(${TABS.findIndex(([id]) => id === tab) * 100}%)` }}><b /></i>}{TABS.map(([id, t]) => <button key={id} aria-current={tab === id ? 'page' : undefined} disabled={running} onClick={() => go(id)}><Icon name={id} />{t}{id === 'home' && blocked && <i className="pip" />}</button>)}</nav>
      </footer>
      {result && <Sheet title={result.title} onClose={() => setResult(undefined)}>
        {result.tone && <Verdict tone={result.tone} />}<h2><T>{result.title}</T></h2>{result.text !== result.title && <p><T>{result.text}</T></p>}
        {result.causes.length > 0 && <><h3>Why</h3><Causes list={result.causes} /></>}
        <form method="dialog" className="actions"><button className="primary">OK</button></form>
      </Sheet>}
    </Cur.Provider>
  );
}
