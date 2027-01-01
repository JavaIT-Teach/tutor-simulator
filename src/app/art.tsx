import { signOf } from '../data/signs';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { Student, World } from '../engine/types';
import { DISTRICTS, activeStudents, holiday, isOff, lessonDays, openGroups } from '../engine/core';
import { monthOf, weekday } from '../engine/dates';

/*
 * All pictures but the faces of the team (public/faces) are drawn here in code, so the app stays small and works offline.
 * Solids are isometric boxes lit from the upper left, which gives everything one light and one style.
 */
const mix = (a: string, b: string, t: number) => {
  const h = (s: string, i: number) => parseInt(s.slice(i, i + 2), 16);
  return `#${[1, 3, 5].map((i) => Math.round(h(a, i) + (h(b, i) - h(a, i)) * t).toString(16).padStart(2, '0')).join('')}`;
};
const lit = (c: string, t: number) => mix(c, '#ffffff', t), dim = (c: string, t: number) => mix(c, '#0f241b', t);
const X = 0.866, Y = 0.5;
type P = [number, number, number];
const at = ([x, y, z]: P): [number, number] => [(x - y) * X, (x + y) * Y - z];
const pts = (ps: P[]) => ps.map((p) => at(p).map((n) => n.toFixed(2)).join(',')).join(' ');

/** One lit box. x runs down-right, y runs down-left, z runs up. */
export function Box({ x, y, z = 0, w, d, h, c }: { x: number; y: number; z?: number; w: number; d: number; h: number; c: string }) {
  const t = z + h;
  return (
    <g>
      <polygon fill={dim(c, 0.1)} points={pts([[x, y + d, z], [x + w, y + d, z], [x + w, y + d, t], [x, y + d, t]])} />
      <polygon fill={dim(c, 0.26)} points={pts([[x + w, y, z], [x + w, y + d, z], [x + w, y + d, t], [x + w, y, t]])} />
      <polygon fill={lit(c, 0.16)} points={pts([[x, y, t], [x + w, y, t], [x + w, y + d, t], [x, y + d, t]])} />
    </g>
  );
}
const Flat = ({ ps, fill, o = 1 }: { ps: P[]; fill: string; o?: number }) => <polygon points={pts(ps)} fill={fill} fillOpacity={o} />;


// ---------------- people ----------------
const COATS = ['#2f8a5b', '#e0a81f', '#d3482f', '#3f63a6', '#8a4f7d', '#e07f3a', '#2b8a8f', '#7a5a3c'];
export const coat = (id: number) => COATS[id % COATS.length]!;
/** A wooden game piece. x, y is where it stands. */
const Piece = ({ x, y, c, s = 1 }: { x: number; y: number; c: string; s?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <ellipse cx="0" cy=".06" rx=".56" ry=".24" className="ground" />
    <path d="M-.44 0 C-.44 -.62 -.24 -.86 0 -.86 C.24 -.86 .44 -.62 .44 0 C.44 .22 -.44 .22 -.44 0Z" fill={c} /><path d="M.08 -.86 C.28 -.82 .44 -.6 .44 0 C.44 .13 .2 .17 .08 .165Z" fill={dim(c, 0.22)} />
    <circle cx="0" cy="-1.08" r=".34" fill={lit(c, 0.42)} />
  </g>
);
export const moodTone = (s: Pick<Student, 'satisfaction'>) => (s.satisfaction >= 65 ? 'good' : s.satisfaction >= 55 ? 'mid' : 'bad');
/** A person. The ring shows how far they are towards their goal; its colour shows how they feel. */
export function Figure({ id, ring, tone, size = 56, off, face }: { /** A picture of somebody on the team. */ face?: string; id: number; ring?: number; tone?: string; size?: number; off?: boolean }) {
  const len = 2 * Math.PI * 46, clip = useId();
  return (
    <svg className={`figure ${tone ?? ''}`} width={size} height={size} viewBox="-50 -50 100 100" aria-hidden="true" style={off ? { opacity: 0.45 } : undefined}>
      <circle r="42" className="halo" />
      <g transform="translate(0 26) scale(34)"><Piece x={0} y={0} c={coat(id)} /></g>
      {face && <><clipPath id={clip}><circle r="42" /></clipPath><image href={`faces/${face}.webp`} x="-42" y="-42" width="84" height="84" clipPath={`url(#${clip})`} /></>}
      {ring !== undefined && <><circle r="46" className="ring-bg" /><circle r="46" className="ring" strokeDasharray={`${len * ring / 100} ${len}`} transform="rotate(-90)" /></>}
    </svg>
  );
}

// ---------------- the room ----------------
const LOOK = {
  home: { floor: '#cfa679', wall: '#dfe9f2', side: '#cbdae7', desk: '#fff8ea' },
  cowork: { floor: '#d9dfd6', wall: '#f3f5f0', side: '#e3e9e0', desk: '#ffffff' },
  cafe: { floor: '#b98a5e', wall: '#f4ead9', side: '#e8dac3', desk: '#8a5a36' },
  classroom: { floor: '#dcc08b', wall: '#f2f3e6', side: '#e2e6d0', desk: '#cf9c56' },
  own: { floor: '#d9bb8e', wall: '#fff3c9', side: '#fbe49c', desk: '#ffffff' },
} as const;
const SEASON = (m: number) => (m === 12 || m <= 2 ? 'winter' : m <= 5 ? 'spring' : m <= 8 ? 'summer' : 'autumn');
const SKY = { winter: ['#b9cfe4', '#ffffff'], spring: ['#a9dcf5', '#f7b8cd'], summer: ['#5fbcf0', '#ffd35c'], autumn: ['#c9d3dc', '#e0803a'] };

/** Everyone you teach, in the place where you teach them. Weather outside follows the calendar. */
export function Room({ w, moving }: { w: World; moving?: boolean }) {
  const b = w.business, look = LOOK[b.space], season = SEASON(monthOf(w.date)), [sky, bit] = SKY[season] as [string, string];
  const groups = openGroups(w), online = groups.length > 0 && groups.every((g) => g.place === 'online');
  const people = activeStudents(w).slice(0, 12), seats: [number, number][] = [];
  for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) seats.push([2.5 + r * 2.35, 1.3 + k * 1.85]);
  const bright = w.me.energy >= 55, W = 9, D = 8.6, H = 4.6;
  const lesson = !isOff(w) && !holiday(w.date) && groups.some((g) => lessonDays(g.pattern, w.setup.lessonsPerWeek).includes(weekday(w.date)));
  const words = `${people.length ? `${activeStudents(w).length} students` : 'An empty room'}, ${season} outside. ${bright ? 'You look rested.' : 'You look tired.'}`;
  return (
    <svg className={`room${moving && lesson ? ' lesson' : ''}`} viewBox="-8.2 -5.2 16.4 14.6" role="img" aria-label={words}>
      <ellipse cx="0.2" cy="5" rx="7.6" ry="3.7" className="ground" />
      <Box x={0} y={0} z={-0.35} w={W} d={D} h={0.35} c={look.floor} />
      <Flat ps={[[0, 0, 0], [0, D, 0], [0, D, H], [0, 0, H]]} fill={look.side} />
      <Flat ps={[[0, 0, 0], [W, 0, 0], [W, 0, H], [0, 0, H]]} fill={look.wall} />
      {/* window with weather */}
      <Flat ps={[[2.6, 0, 1.2], [7.6, 0, 1.2], [7.6, 0, 3.9], [2.6, 0, 3.9]]} fill="#fff" />
      <Flat ps={[[2.8, 0, 1.4], [7.4, 0, 1.4], [7.4, 0, 3.7], [2.8, 0, 3.7]]} fill={sky} />
      <g className={`weather ${season}`} fill={bit}>
        {season === 'summer' ? <circle cx={at([6.3, 0, 3])[0]} cy={at([6.3, 0, 3])[1]} r=".45" /> : [0, 1, 2, 3, 4, 5].map((i) => { const [x, y] = at([3.2 + i * 0.75, 0, 3.4 - (i % 3) * 0.6]); return <circle key={i} cx={x} cy={y} r={season === 'winter' ? 0.09 : 0.11} style={{ animationDelay: `${-i * 0.7}s` }} />; })}
      </g>
      <Flat ps={[[5.04, 0, 1.4], [5.16, 0, 1.4], [5.16, 0, 3.7], [5.04, 0, 3.7]]} fill="#fff" />
      {/* sunlight on the floor */}
      <Flat ps={[[3.4, 0.4, 0.01], [7.8, 0.4, 0.01], [8.8, 4.6, 0.01], [4.4, 4.6, 0.01]]} fill="#fff" o={season === 'winter' ? 0.14 : 0.26} />
      {/* board */}
      <Flat ps={[[0, 1.9, 1.2], [0, 6.9, 1.2], [0, 6.9, 3.9], [0, 1.9, 3.9]]} fill={b.space === 'cowork' ? '#b9c4bb' : '#a8743c'} />
      <Flat ps={[[0, 2.1, 1.4], [0, 6.7, 1.4], [0, 6.7, 3.7], [0, 2.1, 3.7]]} fill={b.space === 'cowork' ? '#ffffff' : '#1b4d3b'} />
      {[0, 1, 2].map((i) => <polyline key={i} pathLength="1" className="chalk" style={{ animationDelay: `${i * 0.18}s` }} points={pts([[0, 6.1, 3.2 - i * 0.55], [0, 6.1 - [3.1, 2.2, 2.7][i]!, 3.2 - i * 0.55]])} stroke={b.space === 'cowork' ? ['#1b4d3b', '#d3482f', '#3f63a6'][i] : ['#ffffff', '#ffd23f', '#ffffff'][i]} strokeWidth=".11" strokeLinecap="round" fill="none" />)}
      {b.space === 'own' && <><Box x={0.3} y={7.5} w={0.7} d={0.7} h={0.6} c="#d3482f" /><ellipse cx={at([0.65, 7.85, 1.3])[0]} cy={at([0.65, 7.85, 1.3])[1]} rx=".62" ry=".85" fill="#3f9d68" /></>}
      {/* you */}
      <Piece x={at([1.1, 4.3, 0])[0]} y={at([1.1, 4.3, 0])[1]} c={bright ? '#14251e' : '#8b9a92'} s={1.25} />
      {seats.map(([x, y], i) => {
        const s = people[i], [px, py] = at([x + 0.95, y + 0.55, 0]);
        return (
          <g key={i} className={s ? 'seat' : ''} style={{ animationDelay: `${i * 40}ms` }}>
            <Box x={x} y={y} z={0.55} w={0.75} d={1.15} h={0.1} c={look.desk} />
            <Box x={x + 0.25} y={y + 0.45} w={0.25} d={0.25} h={0.55} c={dim(look.desk, 0.15)} />
            {s && online && <Box x={x + 0.2} y={y + 0.2} z={0.65} w={0.08} d={0.75} h={0.55} c="#3f63a6" />}
            {s && <g className="hop" style={{ animationDelay: `${-(i * 137) % 500}ms` }}><Piece x={px} y={py} c={coat(s.id)} s={0.92} /></g>}
            {s && s.satisfaction < 55 && <circle cx={px + 0.42} cy={py - 1.5} r=".17" fill="#d3482f" stroke="#fff" strokeWidth=".06" />}
          </g>
        );
      })}
    </svg>
  );
}

// ---------------- things ----------------
/** One object for each part of life, so a card can be recognised before it is read. */
export function Thing({ name, size = 84 }: { name: string; size?: number }) {
  const art: Record<string, ReactNode> = {
    job: <><Box x={0} y={0} w={3} d={1.3} h={2} c="#8a5a35" /><Box x={1.1} y={0.4} z={2} w={0.8} d={0.4} h={0.35} c="#5b3b22" /><Box x={1.3} y={1.3} z={0.9} w={0.4} d={0.08} h={0.35} c="#e2b84c" /></>,
    money: <>{[0, 1, 2, 3].map((i) => <Coin key={i} x={0} y={1.5 - i * 0.34} />)}{[0, 1].map((i) => <Coin key={i} x={1.5} y={2.1 - i * 0.34} />)}</>,
    life: <><Box x={0} y={0} w={2.4} d={2.4} h={1.5} c="#f2e6d6" /><polygon points={pts([[-0.2, 2.6, 1.5], [2.6, 2.6, 1.5], [1.2, 1.2, 3]])} fill="#d3482f" /><polygon points={pts([[2.6, -0.2, 1.5], [2.6, 2.6, 1.5], [1.2, 1.2, 3]])} fill="#a5331f" /><Flat ps={[[0.8, 2.4, 0], [1.5, 2.4, 0], [1.5, 2.4, 1], [0.8, 2.4, 1]]} fill="#1b4d3b" /></>,
    market: <><Box x={0} y={0} w={0.7} d={0.7} h={1} c="#7a5a3c" /><Box x={-0.6} y={0.1} z={1} w={2.6} d={0.5} h={1.7} c="#ffd23f" />{[0, 1, 2].map((i) => <Flat key={i} ps={[[-0.3, 0.61, 2.3 - i * 0.4], [1.6 - i * 0.4, 0.61, 2.3 - i * 0.4], [1.6 - i * 0.4, 0.61, 2.48 - i * 0.4], [-0.3, 0.61, 2.48 - i * 0.4]]} fill="#14251e" />)}</>,
    legal: <><Box x={0} y={0} w={2.2} d={1.6} h={0.4} c="#8a5a35" /><Box x={0.6} y={0.4} z={0.4} w={0.9} d={0.8} h={1.2} c="#b98247" /><Box x={0.35} y={0.2} z={1.6} w={1.4} d={1.2} h={0.5} c="#e0a81f" /></>,
    teaching: <>{['#d3482f', '#2f8a5b', '#1b4d3b'].map((c, i) => <g key={c}><Box x={i * 0.15} y={i * 0.1} z={i * 0.62} w={2.6} d={1.9} h={0.55} c={c} /><Flat ps={[[i * 0.15 + 2.6, i * 0.1 + 0.1, i * 0.62 + 0.1], [i * 0.15 + 2.6, i * 0.1 + 1.8, i * 0.62 + 0.1], [i * 0.15 + 2.6, i * 0.1 + 1.8, i * 0.62 + 0.45], [i * 0.15 + 2.6, i * 0.1 + 0.1, i * 0.62 + 0.45]]} fill="#fff" o={0.85} /></g>)}</>,
    space: <><Box x={0} y={0} w={1.5} d={1.5} h={3} c="#2f8a5b" /><Box x={1.7} y={0.4} w={1.2} d={1.2} h={1.8} c="#2f8a5b" />{[0.6, 1.3, 2].map((z) => <Flat key={z} ps={[[0.25, 1.5, z], [1.25, 1.5, z], [1.25, 1.5, z + 0.35], [0.25, 1.5, z + 0.35]]} fill="#fff" o={0.8} />)}</>,
    team: <><Piece x={-1} y={1.2} c="#3f63a6" s={1.5} /><Piece x={0.3} y={1.9} c="#1b4d3b" s={1.7} /><Piece x={1.6} y={1.2} c="#e0a81f" s={1.5} /></>,
    students: <><Piece x={-0.6} y={1.3} c="#2f8a5b" s={1.7} /><Piece x={0.8} y={2} c="#d3482f" s={1.7} /></>,
  };
  return <svg className="thing" width={size} height={size} viewBox="-3 -2.9 6.4 6.4" aria-hidden="true"><ellipse cx=".3" cy="2.1" rx="2.6" ry="1" className="ground" />{art[name] ?? art.life}</svg>;
}
const Coin = ({ x, y }: { x: number; y: number }) => <g><ellipse cx={x} cy={y + 0.3} rx="1" ry=".5" fill="#a57a1c" /><rect x={x - 1} y={y} width="2" height=".3" fill="#a57a1c" /><ellipse cx={x} cy={y} rx="1" ry=".5" fill="#e6bd4f" /><ellipse cx={x} cy={y} rx=".68" ry=".32" fill="none" stroke="#b98a24" strokeWidth=".08" /></g>;

/** Values that move together to where they should be. */
function useGrow(to: number[]) {
  const [v, setV] = useState(to), at = useRef(to), key = to.map((n) => n.toFixed(3)).join();
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { at.current = to; setV(to); return; }
    const from = at.current, t0 = performance.now(); let id = 0;
    const step = (t: number) => { const k = Math.min(1, Math.max(0, t - t0) / 420), e = 1 - (1 - k) ** 3; at.current = to.map((n, i) => from[i]! + (n - from[i]!) * e); setV(at.current); if (k < 1) id = requestAnimationFrame(step); };
    id = requestAnimationFrame(step); return () => cancelAnimationFrame(id);
  }, [key]);
  return v;
}
// ---------------- the city ----------------
export interface Tower { id: string; v: number; pins: number; base: boolean; rival: boolean; live: boolean }
/** Twelve districts as blocks. Height and depth of colour show the chosen figure. */
export function City({ towers: goal, sel, onSel, words }: { towers: Tower[]; sel: string; onSel: (id: string) => void; words: (id: string) => string }) {
  const S = 3.1, G = 2.72, high = useGrow(goal.map((t) => t.v)), towers = goal.map((t, i) => ({ ...t, v: high[i]! }));
  return (
    <svg className="city" viewBox="-11.6 -4.1 23.2 17.4" role="group" aria-label="Drawing of Tashkent’s districts, not to scale">
      <ellipse cx="0" cy="6.6" rx="11" ry="5.8" className="ground" />
      <Flat ps={[[-0.3, -0.3, -0.25], [12.4, -0.3, -0.25], [12.4, 12.4, -0.25], [-0.3, 12.4, -0.25]]} fill="var(--ground)" />
      <polyline points={pts([[12.3, 1.2, -0.2], [9.1, 2.9, -0.2], [6.05, 6, -0.2], [2.9, 8.9, -0.2], [2.6, 12.3, -0.2]])} fill="none" stroke="#7fb7cc" strokeOpacity=".75" strokeWidth=".34" strokeLinejoin="round" strokeLinecap="round" />
      {[...DISTRICTS].sort((a, b) => a.col + a.row - b.col - b.row).map((d) => {
        const t = towers.find((x) => x.id === d.id)!, x = d.col * S, y = d.row * S, h = 0.35 + t.v * 1.9, on = sel === d.id;
        const c = mix('#d3e2cf', '#2a7551', t.v), [cx, cy] = at([x + G / 2, y + G / 2, h]);
        return (
          <g key={d.id} className={`tower${on ? ' on' : ''}`} role="button" tabIndex={0} aria-pressed={on} aria-label={words(d.id)} onClick={() => onSel(d.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSel(d.id); } }}>
            <Box x={x} y={y} w={G} d={G} h={h} c={on ? '#ffd23f' : c} />
            {t.rival && <Box x={x + 0.2} y={y + 0.2} z={h} w={0.5} d={0.5} h={0.9} c="#d3482f" />}
            {Array.from({ length: Math.min(t.pins, 5) }, (_, i) => <Piece key={i} x={cx + (i - (Math.min(t.pins, 5) - 1) / 2) * 0.62} y={cy - 0.1 + (i % 2) * 0.16} c={COATS[i]!} s={0.62} />)}
            {t.base && <g transform={`translate(${cx + 1.5} ${cy - 0.1})`}><line y2="-2" stroke="#14251e" strokeWidth=".16" /><path className="flag" d="M0 -2 L1.5 -1.6 L0 -1.1Z" fill="#d3482f" /></g>}
            {t.live && <circle className="ping" cx={cx} cy={cy} r=".5" />}
          </g>
        );
      })}
      {/* names last and flat, so no block can cover them */}
      {DISTRICTS.map((d) => {
        const t = towers.find((x) => x.id === d.id)!, [x, y] = at([d.col * S + G / 2, d.row * S + G / 2, 0.35 + t.v * 1.9]);
        return <text key={d.id} x={x} y={y + 0.62} textAnchor="middle" className={`label${sel === d.id ? ' on' : ''}`} aria-hidden="true">{d.name}</text>;
      })}
    </svg>
  );
}

/** The teacher's pen: a green tick or a red underline, drawn as you watch. */
export const Verdict = ({ tone }: { tone: 'good' | 'bad' }) => (
  <svg className={`verdict ${tone}`} width="64" height="44" viewBox="0 0 64 44" aria-hidden="true">
    {tone === 'good' ? <path pathLength="1" d="M5 24 C10 27 15 33 19 39 C27 22 40 10 59 4" /> : <path pathLength="1" d="M4 17 C20 9 42 8 60 11 C44 14 24 19 12 26 C27 23 40 23 52 26" />}
  </svg>
);

// ---------------- charts ----------------
export function Ring({ value, label, tone, children }: { value: number; label: string; tone: string; children?: ReactNode }) {
  const r = 42, len = 2 * Math.PI * r;
  return (
    <figure className={`gauge ${tone}`} role="img" aria-label={`${label}: ${Math.round(value)} out of 100`}>
      <svg viewBox="-50 -50 100 100" aria-hidden="true"><circle r={r} className="ring-bg wide" /><circle r={r} className="ring wide" strokeDasharray={`${len * value / 100} ${len}`} transform="rotate(-90)" /><text textAnchor="middle" dy="9" className="gauge-n">{Math.round(value)}</text></svg>
      <figcaption>{label}{children}</figcaption>
    </figure>
  );
}
/** Cash so far, then where it goes if nothing changes. */
export function Runway({ past, next, label }: { past: number[]; next: number[]; label: string }) {
  const all = [...past, ...next], hi = Math.max(...all, 1), lo = Math.min(...all, 0), n = all.length - 1;
  const p = (v: number, i: number) => `${(i / n * 320).toFixed(1)},${(76 - (v - lo) / (hi - lo) * 66).toFixed(1)}`;
  const zero = 76 - (0 - lo) / (hi - lo) * 66, cut = past.length - 1, falls = next.at(-1)! < past.at(-1)!;
  const line = all.map(p);
  return (
    <svg className="runway" viewBox="0 0 320 84" preserveAspectRatio="none" role="img" aria-label={label}>
      <polygon points={`0,${zero} ${line.join(' ')} 320,${zero}`} className={`fill ${falls ? 'bad' : 'good'}`} />
      <polyline points={line.slice(0, cut + 1).join(' ')} className="was" /><polyline points={line.slice(cut).join(' ')} className={falls ? 'will bad' : 'will good'} />
      <line x1="0" x2="320" y1={zero} y2={zero} className="zero" />
    </svg>
  );
}
/** Demand through the year. */
export function Year({ values, month }: { values: number[]; month: number }) {
  const hi = Math.max(...values), x = (i: number) => 14 + i * 26.5, y = (v: number) => 74 - v / hi * 60;
  const curve = values.map((v, i) => (i ? `C${x(i - 1) + 13},${y(values[i - 1]!)} ${x(i) - 13},${y(v)} ${x(i)},${y(v)}` : `M${x(0)},${y(v)}`)).join(' ');
  const best = values.indexOf(hi);
  return (
    <svg className="year" viewBox="0 0 320 96" role="img" aria-label={`Demand is highest in month ${best + 1} and now stands at ${Math.round(values[month - 1]! / hi * 100)}% of that`}>
      <path d={`${curve} L${x(11)},78 L${x(0)},78Z`} className="fill wave" /><path d={curve} className="was" />
      <line x1={x(month - 1)} x2={x(month - 1)} y1={y(values[month - 1]!)} y2="78" className="zero" /><circle cx={x(month - 1)} cy={y(values[month - 1]!)} r="6" className="nowdot" />
      {'JFMAMJJASOND'.split('').map((m, i) => <text key={i} x={x(i)} y="93" textAnchor="middle" className={i === month - 1 ? 'on' : ''}>{m}</text>)}
    </svg>
  );
}

// ---------------- line icons ----------------
export const PATHS: Record<string, string> = {
  // what you say and do
  ask: 'M4 3.5h16v12.500H11l-4 4v-4H4zM9.700 7.800a2.300 2.300 0 1 1 3.200 2.100c-.7.3-.9.7-.9 1.300M12 13.400v0',
  no: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM5.700 5.700l12.600 12.600',
  wait: 'M6 3h12M6 21h12M7 3c0 5 5 6 5 9s-5 4-5 9M17 3c0 5-5 6-5 9s5 4 5 9',
  mute: 'M4 5h16v11H10l-4 4v-4H4zM8.200 10.500v0M12 10.500v0M15.800 10.500v0',
  gift: 'M3.500 8.500h17v4h-17zM5 12.500h14V21H5zM12 8.500V21M12 8.500c-6 0-5.500-5.500-3-5.500 2 0 3 3 3 5.500 0-2.500 1-5.500 3-5.500 2.500 0 3 5.500-3 5.500',
  heart: 'M12 20C5 15 3 12 3 8.800A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 9 1.800C21 12 19 15 12 20z',
  plan: 'M5 4.500h14V21H5zM9 3v3M15 3v3M8 11l1.300 1.300L11.500 10M14 11.300h2.500M8 16l1.300 1.300 2.200-2.300M14 16.300h2.500',
  medal: 'M12 14a5.200 5.200 0 1 0 0-10.400A5.200 5.200 0 0 0 12 14zM8.500 13 7 21l5-2.500L17 21l-1.500-8',
  scales: 'M12 4v16M8 20h8M5 7h14M5 7l-2.700 6.500h5.400zM19 7l-2.700 6.500h5.400z',
  chair: 'M7 3v18M7 13h10v8M7 5.500h0M7 8h0M17 13l-1.500-1.500',
  bye: 'M13 4H5v16h8M10 12h11M17 8l4 4-4 4',
  tag: 'M3.500 12V4h8l9 9-8 8zM8 8.500v0',
  split: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 3v18M12 8h7.500M12 12h9M12 16h7.500',
  bell: 'M6 17v-6a6 6 0 0 1 12 0v6l2 2H4zM10 21.700h4M12 5V3',
  bank: 'M3 9.500 12 4l9 5.500zM5.500 9.500V18M10 9.500V18M14 9.500V18M18.500 9.500V18M3 20.500h18',
  cart: 'M2.500 4H5l2.500 11.500h10.500L20.500 8H6M9 19.500v0M16.500 19.500v0',
  sleep: 'M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500zM15 4h5l-5 5h5',
  pause: 'M8 5v14M16 5v14',
  mountain: 'M2 19.500 9 7l4 7 2.500-4 6.500 9.500zM17 5.500v0',
  cup: 'M4 9h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 10.500h1.500a2.500 2.500 0 0 1 0 5H17M8.500 3v3M12.500 3v3',
  repeat: 'M4 11a8 8 0 0 1 14-4.500l2 2M20 4v4.500h-4.500M20 13a8 8 0 0 1-14 4.500l-2-2M4 20v-4.500h4.500',
  group: 'M12 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6.500 20c0-4 2-6 5.500-6s5.500 2 5.500 6M5 12.500a2.200 2.200 0 1 0 0-4.400M2 18c0-1.700.6-2.900 1.800-3.500M19 12.500a2.200 2.200 0 1 1 0-4.400M22 18c0-1.700-.6-2.900-1.800-3.500',
  online: 'M3.500 4.500h17v11.500h-17zM8.500 20h7M12 16v4',
  mega: 'M3.500 10v4h3.500l9 5V5l-9 5zM19 9a4.500 4.500 0 0 1 0 6M8 14.500 9 20',
  film: 'M3 6.500h12v11H3zM15 11l6-3.500v9L15 13',
  phone: 'M7 2.500h10v19H7zM11 18.500h2',
  mail: 'M3 5.500h18v13H3zM3 6l9 7.500L21 6',
  doc: 'M6 3h8.500L19 7.500V21H6zM14 3v5h5M9 12.500h7M9 16.500h7',
  pen: 'M4 20l1-4.500L16 4.500l3.500 3.500L8.500 19zM13.500 7l3.500 3.500',
  book: 'M12 6c-2-1.500-5-2-9-2v14c4 0 7 .5 9 2 2-1.500 5-2 9-2V4c-4 0-7 .5-9 2zM12 6v14',
  health: 'M9.500 4h5v5.500H20v5h-5.500V20h-5v-5.500H4v-5h5.500z',
  tool: 'M4 20l9-9M9.500 5.500l9 9 2.500-2.500-3.500-3.500V6L14 3z',
  bag: 'M3.500 8h17v12h-17zM9 8V5h6v3M3.500 13.500h17M12 12.500v2',
  eye: 'M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  game: 'M4 4h16v16H4zM8.500 8.500v0M15.500 8.500v0M12 12v0M8.500 15.500v0M15.500 15.500v0',
  home: 'M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z', people: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c0-4 3-6 6.500-6s6.500 2 6.500 6M16 4.500a3.500 3.500 0 0 1 0 6.200M18 14.500c2.200.8 3.500 2.700 3.500 5.500',
  city: 'M3 20h18M5 20V9l6-4v15M11 9l7 3v8M14.500 15v0M8 11v0M8 15v0', business: 'M4 19V10M10 19V5M16 19v-7M21 19H3', you: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.500 21c0-4.500 3.500-6.500 7.500-6.500s7.500 2 7.500 6.500', more: 'M4 7h16M4 12h16M4 17h10',
  team: 'M12 8.5a2.8 2.8 0 1 0 0-5.600 2.8 2.8 0 0 0 0 5.600zM12 8.500v4M5.500 15.500v-3h13v3M5.500 20.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM18.500 20.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z', star: 'M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1 5.900L12 16.900l-5.200 2.800 1-5.900L3.500 9.700l5.900-.8z',
  say: 'M4 5h16v11H10l-4 4v-4H4z', do: 'M5 12.500l4.500 4.500L19 7.500', hand: 'M4 12h14M13 6.500l5.500 5.500-5.500 5.500M21 5v14', fork: 'M12 21v-7M12 14c0-4-6-3-6-8M12 14c0-4 6-3 6-8M3.500 8.500 6 6l2.500 2.500M15.500 8.500 18 6l2.500 2.500', plus: 'M12 5v14M5 12h14', up: 'M12 19V6M6.500 11.500 12 6l5.500 5.500', down: 'M12 5v13M6.500 12.500 12 18l5.500-5.500', bin: 'M5 7h14M9 7V4.500h6V7M7 7l1 13h8l1-13', warn: 'M12 4 2.800 20h18.400zM12 10v4.500M12 17.200v0', board: 'M4 4h16v11H4zM12 15v3M8 21l4-3 4 3', swap: 'M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4',
  coin: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7.500v9M9 10h4.500a1.800 1.800 0 0 1 0 3.600H9', bolt: 'M13 3 5 13.500h6L10 21l8-10.500h-6z', maybe: 'M12 21v-7M12 14c0-4-6-3-6-8M12 14c0-4 6-3 6-8M3.500 8.500 6 6l2.500 2.500M15.500 8.500 18 6l2.500 2.500',
  moon: 'M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z', door: 'M6 21V4h9v17M4 21h16M12 12.500v0', clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3.500 2', pin: 'M12 21s7-6 7-11.500A7 7 0 0 0 5 9.500C5 15 12 21 12 21zM12 12a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z',
  level: 'M4 20h4v-5H4zM10 20h4v-9h-4zM16 20h4V5h-4z', goal: 'M6 21V4M6 5h11l-2.500 3.500L17 12H6', sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M18.700 5.300l-1.400 1.400M6.700 17.300l-1.400 1.400', cross: 'M6.500 6.500l11 11M17.500 6.500l-11 11', lock: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3', arrow: 'M5 12h13M13 6.500 18.500 12 13 17.500',
};
export const Icon = ({ name, size = 22 }: { name: string; size?: number }) => <svg className="icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name] ?? PATHS.pin} /></svg>;
/** The drawing that stands for something you say or do. */
export const Sign = ({ text, size = 26 }: { text: string; size?: number }) => { const s = signOf(text); return <i className={`sign s-${s.kind}`} aria-hidden="true"><Icon name={s.icon} size={size} /></i>; };
