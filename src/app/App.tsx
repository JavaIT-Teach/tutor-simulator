import { useCallback, useEffect, useRef, useState } from 'react';
import type { Result, Setup, World } from '../engine/types';
import type { Currency } from '../engine/format';
import { applyWorldData, type WorldData } from '../engine/worldData';
import { newWorld, nextDay, runToNext } from '../engine/sim';
import { decide } from '../engine/cards';
import { showDate, showWeekday } from '../engine/dates';
import { migrate } from '../engine/save';
import { read, write, writeSpare } from './storage';
import { fetchWorld, localWorld } from './worldFeed';
import { Causes, Cur, Sheet, T, calm } from './ui';
import { SetupForm } from './SetupForm';
import { Home } from './Home';
import { People } from './People';
import { Business } from './Business';
import { CityTab } from './CityTab';
import { TeamTab } from './TeamTab';
import { Icon, Light } from './art';
import { You } from './You';
import { More, type Page } from './More';

type Tab = 'home' | 'people' | 'team' | 'city' | 'business' | 'you' | 'more';
const TABS: [Tab, string][] = [['home', 'Home'], ['people', 'People'], ['team', 'Team'], ['city', 'City'], ['business', 'Money'], ['you', 'You']];
interface Prefs { cur: Currency; seenNews: string }

export function App() {
  const [w, setW] = useState<World>(), [data, setData] = useState<WorldData>(), [prefs, setPrefs] = useState<Prefs>({ cur: 'UZS', seenNews: '' });
  const [tab, setTab] = useState<Tab>('home'), [page, setPage] = useState<Page>('more');
  const [result, setResult] = useState<Result>(), [running, setRunning] = useState(false), [problem, setProblem] = useState('');
  const now = useRef<World>(undefined), stop = useRef(false);

  const save = useCallback((x: World) => { write('career', x).then(() => setProblem(''), (e: Error) => setProblem(`This browser refused to save (${e?.name ?? 'unknown reason'}). Keep this page open, then use More, Save file to keep a copy.`)); }, []);
  const show = useCallback((x: World) => { now.current = x; setW(x); }, []);
  const apply = useCallback((x: World) => { show(x); save(x); }, [show, save]);
  const savePrefs = (p: Prefs) => { setPrefs(p); void write('prefs', p).catch(() => {}); };

  useEffect(() => {
    void (async () => {
      const local = await localWorld();
      let career: World | undefined;
      try {
        const p = await read<Prefs>('prefs'); if (p) setPrefs(p);
        career = await read<World>('career');
        if (career && career.schema !== 4) { const old = career; career = migrate(old); void write('before-upgrade', old).catch(() => {}); }
      } catch { setProblem('This browser is blocking storage, so your career will not be saved. Private tabs often do this.'); }
      if (career) apply(applyWorldData(career, local));
      setData(local);
      const fresh = await fetchWorld(local);
      if (fresh) { setData(fresh); if (now.current) apply(applyWorldData(now.current, fresh)); }
    })();
    const online = () => void localWorld().then(async (have) => { const f = await fetchWorld(have); if (f) { setData(f); if (now.current) apply(applyWorldData(now.current, f)); } });
    const hide = () => { if (!now.current) return; if (document.visibilityState === 'hidden') writeSpare('career', now.current); save(now.current); };
    addEventListener('online', online); document.addEventListener('visibilitychange', hide);
    return () => { removeEventListener('online', online); document.removeEventListener('visibilitychange', hide); };
  }, [apply, save, show]);

  if (!data) return null;
  const rate = { uzsPerUsd: data.rate.uzsPerUsd, date: data.rate.date };
  const newest = data.updatedOn;

  if (!w) return <><Light /><SetupForm onDone={(s: Setup) => {
    void navigator.storage?.persist?.();
    apply(applyWorldData(newWorld(s, crypto.getRandomValues(new Uint32Array(1))[0]!), data)); setTab('home'); setPage('more'); scrollTo(0, 0);
  }} /></>;

  const go = (t: string) => {
    if (t === 'history') { setTab('more'); setPage('history'); } else setTab(t as Tab);
    scrollTo(0, 0);
  };
  const goPage = (p: Page) => { setPage(p); scrollTo(0, 0); if (p === 'news') savePrefs({ ...prefs, seenNews: newest }); };
  const toCard = () => setTimeout(() => (document.querySelector('.chat p:nth-last-child(2)') ?? document.querySelector('.card'))?.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth' }), 60);
  const choose = (card: number, id: string) => {
    const r = decide(w, card, id); apply(r.world);
    if (r.result.title) setResult(r.result);
    if (r.world.inbox.length) toCard(); else scrollTo({ top: 0 });
  };
  const run = async () => {
    if (running) { stop.current = true; return; }
    setTab('home'); scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' });
    if (calm()) { apply(runToNext(w)); toCard(); return; }
    stop.current = false; setRunning(true);
    for (let i = 0; i < 62 && !stop.current; i++) {
      const x = nextDay(now.current!); show(x);
      if (x.inbox.length) break;
      await new Promise((ok) => setTimeout(ok, 110));
    }
    setRunning(false); save(now.current!);
    if (now.current!.inbox.length) toCard();
  };

  const blocked = w.inbox.length > 0 && !running;
  return (
    <Cur.Provider value={{ cur: prefs.cur, rate }}>
      <Light />
      <header className="bar">
        <div><b className="num">{showDate(w.date, true)}</b><span>{showWeekday(w.date)}</span></div>
        <button className="cur" onClick={() => savePrefs({ ...prefs, cur: prefs.cur === 'UZS' ? 'USD' : 'UZS' })} aria-label={`Money is shown in ${prefs.cur === 'UZS' ? 'sum' : 'dollars'}. Tap to switch.`}><i aria-hidden className={prefs.cur === 'UZS' ? 'on' : ''}>sum</i><i aria-hidden className={prefs.cur === 'USD' ? 'on' : ''}>$</i></button>
        <button className="menu" aria-label="More" aria-current={tab === 'more' ? 'page' : undefined} disabled={running} onClick={() => { setPage('more'); go('more'); }}><Icon name="more" />{prefs.seenNews < newest && <i className="pip" />}</button>
        <p className="rate">$1 = {rate.uzsPerUsd.toLocaleString('en-US', { maximumFractionDigits: 2 })} sum · Central Bank, {showDate(rate.date, true)}{data.rate.label !== 'verified' && ' (press)'}</p>
      </header>
      {problem && <p className="error" role="alert">{problem}</p>}
      <div className="view" key={tab + page}>
        {tab === 'home' && <Home w={w} onChoose={choose} go={go} />}
        {tab === 'people' && <People w={w} apply={apply} home={() => go('home')} report={(r) => { apply(r.world); setResult(r.result); }} />}
        {tab === 'team' && <TeamTab w={w} apply={apply} home={() => go('home')} />}
        {tab === 'city' && <CityTab w={w} apply={apply} />}
        {tab === 'business' && <Business w={w} apply={apply} />}
        {tab === 'you' && <You w={w} apply={apply} />}
        {tab === 'more' && <More w={w} data={data} fresh={prefs.seenNews < newest} page={page} go={goPage} apply={apply} load={(x) => { apply(applyWorldData(x, data)); go('home'); setPage('more'); }} restart={() => { void write('previous', w); now.current = undefined; setW(undefined); }} />}
      </div>
      <footer className="dock">
        <button className="primary go" onClick={blocked ? () => { setTab('home'); toCard(); } : run}>{running ? 'Pause' : blocked ? 'Something needs you' : 'Continue'}</button>
        <nav>{TABS.map(([id, t]) => <button key={id} aria-current={tab === id ? 'page' : undefined} disabled={running} onClick={() => go(id)}><Icon name={id} />{t}{id === 'home' && blocked && <i className="pip" />}</button>)}</nav>
      </footer>
      {result && <Sheet title={result.title} onClose={() => setResult(undefined)}>
        <h2><T>{result.title}</T></h2><p><T>{result.text}</T></p>
        {result.causes.length > 0 && <><h3>Why</h3><Causes list={result.causes} /></>}
        <form method="dialog" className="actions"><button className="primary">OK</button></form>
      </Sheet>}
    </Cur.Provider>
  );
}
