import type { ReactNode } from 'react';
import type { Student, World } from '../engine/types';
import { DISTRICTS, activeStudents, openGroups } from '../engine/core';
import { monthOf } from '../engine/dates';

/*
 * All pictures are drawn here in code: no image files, so the app stays small and works offline.
 * Solids are isometric boxes lit from the upper left, which gives everything one light and one style.
 */
const mix = (a: string, b: string, t: number) => {
  const h = (s: string, i: number) => parseInt(s.slice(i, i + 2), 16);
  return `#${[1, 3, 5].map((i) => Math.round(h(a, i) + (h(b, i) - h(a, i)) * t).toString(16).padStart(2, '0')).join('')}`;
};
const lit = (c: string, t: number) => mix(c, '#ffffff', t), dim = (c: string, t: number) => mix(c, '#0a2540', t);
const X = 0.866, Y = 0.5;
type P = [number, number, number];
const at = ([x, y, z]: P): [number, number] => [(x - y) * X, (x + y) * Y - z];
const pts = (ps: P[]) => ps.map((p) => at(p).map((n) => n.toFixed(2)).join(',')).join(' ');

/** One lit box. x runs down-right, y runs down-left, z runs up. */
export function Box({ x, y, z = 0, w, d, h, c, glass }: { x: number; y: number; z?: number; w: number; d: number; h: number; c: string; glass?: boolean }) {
  const o = glass ? 0.62 : 1, t = z + h;
  return (
    <g>
      <polygon fill={dim(c, 0.12)} fillOpacity={o} points={pts([[x, y + d, z], [x + w, y + d, z], [x + w, y + d, t], [x, y + d, t]])} />
      <polygon fill={dim(c, 0.3)} fillOpacity={o} points={pts([[x + w, y, z], [x + w, y + d, z], [x + w, y + d, t], [x + w, y, t]])} />
      <polygon fill={lit(c, 0.28)} fillOpacity={glass ? 0.8 : 1} points={pts([[x, y, t], [x + w, y, t], [x + w, y + d, t], [x, y + d, t]])} />
      <polygon fill="url(#shine)" points={pts([[x, y, t], [x + w, y, t], [x + w, y + d, t], [x, y + d, t]])} />
      <polyline fill="none" stroke="#fff" strokeOpacity={0.55} strokeWidth={0.05} points={pts([[x, y + d, t], [x + w, y + d, t], [x + w, y, t]])} />
    </g>
  );
}
const Flat = ({ ps, fill, o = 1 }: { ps: P[]; fill: string; o?: number }) => <polygon points={pts(ps)} fill={fill} fillOpacity={o} />;

/** Shared light. Rendered once, used by every picture. */
export const Light = () => (
  <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true"><defs>
    <linearGradient id="shine" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".55" /><stop offset=".5" stopColor="#fff" stopOpacity="0" /></linearGradient>
    <radialGradient id="ball" cx=".34" cy=".28" r=".8"><stop offset="0" stopColor="#fff" stopOpacity=".85" /><stop offset=".35" stopColor="#fff" stopOpacity=".12" /><stop offset="1" stopColor="#06203c" stopOpacity=".38" /></radialGradient>
    <linearGradient id="body" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#fff" stopOpacity=".38" /><stop offset=".45" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#06203c" stopOpacity=".34" /></linearGradient>
    <radialGradient id="shade"><stop offset="0" stopColor="#06203c" stopOpacity=".34" /><stop offset="1" stopColor="#06203c" stopOpacity="0" /></radialGradient>
    <linearGradient id="cashUp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#12b0a6" stopOpacity=".42" /><stop offset="1" stopColor="#12b0a6" stopOpacity="0" /></linearGradient>
    <linearGradient id="cashDown" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#e0694f" stopOpacity=".4" /><stop offset="1" stopColor="#e0694f" stopOpacity="0" /></linearGradient>
    <linearGradient id="wave" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1f7ed6" stopOpacity=".6" /><stop offset="1" stopColor="#12b0a6" stopOpacity=".08" /></linearGradient>
  </defs></svg>
);

// ---------------- people ----------------
const COATS = ['#1f7ed6', '#12a39a', '#d9763f', '#7a63c9', '#c9a13b', '#3f8f5b', '#c65b7c', '#4a6b8a'];
export const coat = (id: number) => COATS[id % COATS.length]!;
/** A glossy game piece. x, y is where it stands. */
const Piece = ({ x, y, c, s = 1 }: { x: number; y: number; c: string; s?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <ellipse cx="0" cy=".04" rx=".62" ry=".3" fill="url(#shade)" />
    <path d="M-.44 0 C-.44 -.62 -.24 -.86 0 -.86 C.24 -.86 .44 -.62 .44 0 C.44 .22 -.44 .22 -.44 0Z" fill={c} /><path d="M-.44 0 C-.44 -.62 -.24 -.86 0 -.86 C.24 -.86 .44 -.62 .44 0 C.44 .22 -.44 .22 -.44 0Z" fill="url(#body)" />
    <circle cx="0" cy="-1.08" r=".34" fill={lit(c, 0.3)} /><circle cx="0" cy="-1.08" r=".34" fill="url(#ball)" />
  </g>
);
export const moodTone = (s: Pick<Student, 'satisfaction'>) => (s.satisfaction >= 65 ? 'good' : s.satisfaction >= 55 ? 'mid' : 'bad');
/** A person. The ring shows how far they are towards their goal; its colour shows how they feel. */
export function Figure({ id, ring, tone, size = 56, off }: { id: number; ring?: number; tone?: string; size?: number; off?: boolean }) {
  const len = 2 * Math.PI * 46;
  return (
    <svg className={`figure ${tone ?? ''}`} width={size} height={size} viewBox="-50 -50 100 100" aria-hidden="true" style={off ? { opacity: 0.45 } : undefined}>
      <circle r="42" className="halo" /><circle r="42" fill="url(#ball)" opacity=".35" />
      <g transform="translate(0 26) scale(34)"><Piece x={0} y={0} c={coat(id)} /></g>
      {ring !== undefined && <><circle r="46" className="ring-bg" /><circle r="46" className="ring" strokeDasharray={`${len * ring / 100} ${len}`} transform="rotate(-90)" /></>}
    </svg>
  );
}

// ---------------- the room ----------------
const LOOK = {
  cowork: { floor: '#c9d6e2', wall: '#e6eef6', side: '#d5e1ec', desk: '#f4f7fa' },
  cafe: { floor: '#c79b74', wall: '#f1dcc4', side: '#e4c7a7', desk: '#9b6a45' },
  classroom: { floor: '#d9bf8f', wall: '#eaf0dd', side: '#d8e2c6', desk: '#c99a5b' },
  own: { floor: '#d8b893', wall: '#dcebf0', side: '#c5dce4', desk: '#fbfaf7' },
} as const;
const SEASON = (m: number) => (m === 12 || m <= 2 ? 'winter' : m <= 5 ? 'spring' : m <= 8 ? 'summer' : 'autumn');
const SKY = { winter: ['#b9cfe4', '#ffffff'], spring: ['#a9dcf5', '#f7b8cd'], summer: ['#5fbcf0', '#ffd35c'], autumn: ['#c9d3dc', '#e0803a'] };

/** Everyone you teach, in the place where you teach them. Weather outside follows the calendar. */
export function Room({ w }: { w: World }) {
  const b = w.business, look = LOOK[b.space], season = SEASON(monthOf(w.date)), [sky, bit] = SKY[season] as [string, string];
  const groups = openGroups(w), online = groups.length > 0 && groups.every((g) => g.place === 'online');
  const people = activeStudents(w).slice(0, 12), seats: [number, number][] = [];
  for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) seats.push([2.5 + r * 2.35, 1.3 + k * 1.85]);
  const bright = w.me.energy >= 55, W = 9, D = 8.6, H = 4.6;
  const words = `${people.length ? `${activeStudents(w).length} students` : 'An empty room'}, ${season} outside. ${bright ? 'You look rested.' : 'You look tired.'}`;
  return (
    <svg className="room" viewBox="-8.2 -5.2 16.4 14.6" role="img" aria-label={words}>
      <ellipse cx="0.2" cy="5" rx="8" ry="4" fill="url(#shade)" opacity=".6" />
      <Box x={0} y={0} z={-0.35} w={W} d={D} h={0.35} c={look.floor} />
      <Flat ps={[[0, 0, 0], [0, D, 0], [0, D, H], [0, 0, H]]} fill={look.side} />
      <Flat ps={[[0, 0, 0], [W, 0, 0], [W, 0, H], [0, 0, H]]} fill={look.wall} />
      <Flat ps={[[0, 0, 0], [0, D, 0], [0, D, H], [0, 0, H]]} fill="url(#shine)" o={0.7} />
      {/* window with weather */}
      <Flat ps={[[2.6, 0, 1.2], [7.6, 0, 1.2], [7.6, 0, 3.9], [2.6, 0, 3.9]]} fill="#fff" />
      <Flat ps={[[2.8, 0, 1.4], [7.4, 0, 1.4], [7.4, 0, 3.7], [2.8, 0, 3.7]]} fill={sky} />
      <g className={`weather ${season}`} fill={bit}>
        {season === 'summer' ? <circle cx={at([6.3, 0, 3])[0]} cy={at([6.3, 0, 3])[1]} r=".45" /> : [0, 1, 2, 3, 4, 5].map((i) => { const [x, y] = at([3.2 + i * 0.75, 0, 3.4 - (i % 3) * 0.6]); return <circle key={i} cx={x} cy={y} r={season === 'winter' ? 0.09 : 0.11} style={{ animationDelay: `${-i * 0.7}s` }} />; })}
      </g>
      <Flat ps={[[2.8, 0, 1.4], [7.4, 0, 1.4], [7.4, 0, 3.7], [2.8, 0, 3.7]]} fill="url(#shine)" />
      <Flat ps={[[5.04, 0, 1.4], [5.16, 0, 1.4], [5.16, 0, 3.7], [5.04, 0, 3.7]]} fill="#fff" />
      {/* sunlight on the floor */}
      <Flat ps={[[3.4, 0.4, 0.01], [7.8, 0.4, 0.01], [8.8, 4.6, 0.01], [4.4, 4.6, 0.01]]} fill="#fff" o={season === 'winter' ? 0.14 : 0.26} />
      {/* board */}
      <Flat ps={[[0, 1.9, 1.2], [0, 6.9, 1.2], [0, 6.9, 3.9], [0, 1.9, 3.9]]} fill={b.space === 'cafe' ? '#6d4a30' : '#ffffff'} />
      <Flat ps={[[0, 2.1, 1.4], [0, 6.7, 1.4], [0, 6.7, 3.7], [0, 2.1, 3.7]]} fill={b.space === 'classroom' ? '#2f6b57' : b.space === 'cafe' ? '#2d3b3a' : '#f3f8fc'} />
      {[0, 1, 2].map((i) => <polyline key={i} points={pts([[0, 6.1, 3.2 - i * 0.55], [0, 6.1 - [3.1, 2.2, 2.7][i]!, 3.2 - i * 0.55]])} stroke={b.space === 'classroom' || b.space === 'cafe' ? '#dfeee6' : ['#0b57a4', '#12a39a', '#d9763f'][i]} strokeWidth=".11" strokeLinecap="round" fill="none" />)}
      {b.space === 'own' && <><Box x={0.3} y={7.5} w={0.7} d={0.7} h={0.6} c="#d9763f" /><ellipse cx={at([0.65, 7.85, 1.3])[0]} cy={at([0.65, 7.85, 1.3])[1]} rx=".62" ry=".85" fill="#3f9d68" /><ellipse cx={at([0.65, 7.85, 1.3])[0]} cy={at([0.65, 7.85, 1.3])[1]} rx=".62" ry=".85" fill="url(#ball)" opacity=".7" /></>}
      {/* you */}
      <Piece x={at([1.1, 4.3, 0])[0]} y={at([1.1, 4.3, 0])[1]} c={bright ? '#0b57a4' : '#7f93a6'} s={1.25} />
      {seats.map(([x, y], i) => {
        const s = people[i], [px, py] = at([x + 0.95, y + 0.55, 0]);
        return (
          <g key={i} className={s ? 'seat' : ''} style={{ animationDelay: `${i * 40}ms` }}>
            <Box x={x} y={y} z={0.55} w={0.75} d={1.15} h={0.1} c={look.desk} />
            <Box x={x + 0.25} y={y + 0.45} w={0.25} d={0.25} h={0.55} c={dim(look.desk, 0.15)} />
            {s && online && <Box x={x + 0.2} y={y + 0.2} z={0.65} w={0.08} d={0.75} h={0.55} c="#3d8fe0" glass />}
            {s && <Piece x={px} y={py} c={coat(s.id)} s={0.92} />}
            {s && s.satisfaction < 55 && <circle cx={px + 0.42} cy={py - 1.5} r=".17" fill="#d64a30" stroke="#fff" strokeWidth=".06" />}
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
    life: <><Box x={0} y={0} w={2.4} d={2.4} h={1.5} c="#f2e6d6" /><polygon points={pts([[-0.2, 2.6, 1.5], [2.6, 2.6, 1.5], [1.2, 1.2, 3]])} fill="#d9763f" /><polygon points={pts([[2.6, -0.2, 1.5], [2.6, 2.6, 1.5], [1.2, 1.2, 3]])} fill="#a84f27" /><Flat ps={[[0.8, 2.4, 0], [1.5, 2.4, 0], [1.5, 2.4, 1], [0.8, 2.4, 1]]} fill="#0b57a4" /></>,
    market: <><Box x={0} y={0} w={0.7} d={0.7} h={1} c="#5b6f82" /><Box x={-0.6} y={0.1} z={1} w={2.6} d={0.5} h={1.7} c="#1f7ed6" />{[0, 1, 2].map((i) => <Flat key={i} ps={[[-0.3, 0.61, 2.3 - i * 0.4], [1.6 - i * 0.4, 0.61, 2.3 - i * 0.4], [1.6 - i * 0.4, 0.61, 2.48 - i * 0.4], [-0.3, 0.61, 2.48 - i * 0.4]]} fill="#fff" />)}</>,
    legal: <><Box x={0} y={0} w={2.2} d={1.6} h={0.4} c="#8a5a35" /><Box x={0.6} y={0.4} z={0.4} w={0.9} d={0.8} h={1.2} c="#b98247" /><Box x={0.35} y={0.2} z={1.6} w={1.4} d={1.2} h={0.5} c="#c9a13b" /></>,
    teaching: <>{['#d9763f', '#12a39a', '#1f7ed6'].map((c, i) => <g key={c}><Box x={i * 0.15} y={i * 0.1} z={i * 0.62} w={2.6} d={1.9} h={0.55} c={c} /><Flat ps={[[i * 0.15 + 2.6, i * 0.1 + 0.1, i * 0.62 + 0.1], [i * 0.15 + 2.6, i * 0.1 + 1.8, i * 0.62 + 0.1], [i * 0.15 + 2.6, i * 0.1 + 1.8, i * 0.62 + 0.45], [i * 0.15 + 2.6, i * 0.1 + 0.1, i * 0.62 + 0.45]]} fill="#fff" o={0.85} /></g>)}</>,
    space: <><Box x={0} y={0} w={1.5} d={1.5} h={3} c="#4b9be0" glass /><Box x={1.7} y={0.4} w={1.2} d={1.2} h={1.8} c="#12a39a" glass />{[0.6, 1.3, 2].map((z) => <Flat key={z} ps={[[0.25, 1.5, z], [1.25, 1.5, z], [1.25, 1.5, z + 0.35], [0.25, 1.5, z + 0.35]]} fill="#fff" o={0.8} />)}</>,
    team: <><Piece x={-1} y={1.2} c="#7a63c9" s={1.5} /><Piece x={0.3} y={1.9} c="#1f7ed6" s={1.7} /><Piece x={1.6} y={1.2} c="#c9a13b" s={1.5} /></>,
    students: <><Piece x={-0.6} y={1.3} c="#12a39a" s={1.7} /><Piece x={0.8} y={2} c="#d9763f" s={1.7} /></>,
  };
  return <svg className="thing" width={size} height={size} viewBox="-3 -2.9 6.4 6.4" aria-hidden="true"><ellipse cx=".3" cy="2.1" rx="2.8" ry="1.1" fill="url(#shade)" />{art[name] ?? art.life}</svg>;
}
const Coin = ({ x, y }: { x: number; y: number }) => <g><ellipse cx={x} cy={y + 0.3} rx="1" ry=".5" fill="#a57a1c" /><rect x={x - 1} y={y} width="2" height=".3" fill="#a57a1c" /><ellipse cx={x} cy={y} rx="1" ry=".5" fill="#e6bd4f" /><ellipse cx={x} cy={y} rx=".68" ry=".32" fill="none" stroke="#b98a24" strokeWidth=".08" /><ellipse cx={x} cy={y} rx="1" ry=".5" fill="url(#shine)" /></g>;

// ---------------- the city ----------------
export interface Tower { id: string; v: number; pins: number; base: boolean; rival: boolean; live: boolean }
/** Twelve districts as glass blocks. Height and depth of colour show the chosen figure. */
export function City({ towers, sel, onSel, words }: { towers: Tower[]; sel: string; onSel: (id: string) => void; words: (id: string) => string }) {
  const S = 3.1, G = 2.72;
  return (
    <svg className="city" viewBox="-11.6 -4.1 23.2 17.4" role="group" aria-label="Drawing of Tashkent’s districts, not to scale">
      <ellipse cx="0" cy="6.6" rx="11.4" ry="6" fill="url(#shade)" opacity=".5" />
      <Flat ps={[[-0.3, -0.3, -0.25], [12.4, -0.3, -0.25], [12.4, 12.4, -0.25], [-0.3, 12.4, -0.25]]} fill="var(--ground)" />
      <polyline points={pts([[12.3, 1.2, -0.2], [9.1, 2.9, -0.2], [6.05, 6, -0.2], [2.9, 8.9, -0.2], [2.6, 12.3, -0.2]])} fill="none" stroke="#46b6e6" strokeOpacity=".75" strokeWidth=".34" strokeLinejoin="round" strokeLinecap="round" />
      {[...DISTRICTS].sort((a, b) => a.col + a.row - b.col - b.row).map((d) => {
        const t = towers.find((x) => x.id === d.id)!, x = d.col * S, y = d.row * S, h = 0.35 + t.v * 1.9, on = sel === d.id;
        const c = mix('#a9cdea', '#0a5fb4', t.v), [cx, cy] = at([x + G / 2, y + G / 2, h]);
        return (
          <g key={d.id} className={`tower${on ? ' on' : ''}`} role="button" tabIndex={0} aria-pressed={on} aria-label={words(d.id)} onClick={() => onSel(d.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSel(d.id); } }}>
            <Box x={x} y={y} w={G} d={G} h={h} c={on ? '#0fa79d' : c} glass={h > 0.9} />
            {t.rival && <Box x={x + 0.2} y={y + 0.2} z={h} w={0.5} d={0.5} h={0.9} c="#d2583f" />}
            {Array.from({ length: Math.min(t.pins, 5) }, (_, i) => <Piece key={i} x={cx + (i - (Math.min(t.pins, 5) - 1) / 2) * 0.62} y={cy - 0.1 + (i % 2) * 0.16} c={COATS[i]!} s={0.62} />)}
            {t.base && <g transform={`translate(${cx + 1.5} ${cy - 0.1})`}><line y2="-2" stroke="#fff" strokeWidth=".16" /><path className="flag" d="M0 -2 L1.5 -1.6 L0 -1.1Z" fill="#f0a92e" /></g>}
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

// ---------------- charts ----------------
export function Ring({ value, label, tone, children }: { value: number; label: string; tone: string; children?: ReactNode }) {
  const r = 42, len = 2 * Math.PI * r;
  return (
    <figure className={`gauge ${tone}`} role="img" aria-label={`${label}: ${Math.round(value)} out of 100`}>
      <svg viewBox="-50 -50 100 100" aria-hidden="true"><circle r={r} className="ring-bg wide" /><circle r={r} className="ring wide" strokeDasharray={`${len * value / 100} ${len}`} transform="rotate(-90)" /><circle r="35" className="halo" /><circle r="35" fill="url(#ball)" opacity=".22" /><text textAnchor="middle" dy="9" className="gauge-n">{Math.round(value)}</text></svg>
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
      <polygon points={`0,${zero} ${line.join(' ')} 320,${zero}`} fill={`url(#${falls ? 'cashDown' : 'cashUp'})`} />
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
      <path d={`${curve} L${x(11)},78 L${x(0)},78Z`} fill="url(#wave)" /><path d={curve} className="was" />
      <line x1={x(month - 1)} x2={x(month - 1)} y1={y(values[month - 1]!)} y2="78" className="zero" /><circle cx={x(month - 1)} cy={y(values[month - 1]!)} r="6" className="nowdot" />
      {'JFMAMJJASOND'.split('').map((m, i) => <text key={i} x={x(i)} y="93" textAnchor="middle" className={i === month - 1 ? 'on' : ''}>{m}</text>)}
    </svg>
  );
}

// ---------------- line icons ----------------
const PATHS: Record<string, string> = {
  home: 'M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z', people: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c0-4 3-6 6.500-6s6.500 2 6.500 6M16 4.500a3.500 3.500 0 0 1 0 6.200M18 14.500c2.200.8 3.500 2.700 3.500 5.500',
  city: 'M3 20h18M5 20V9l6-4v15M11 9l7 3v8M14.500 15v0M8 11v0M8 15v0', business: 'M4 19V10M10 19V5M16 19v-7M21 19H3', you: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.500 21c0-4.500 3.500-6.500 7.500-6.500s7.500 2 7.500 6.500', more: 'M4 7h16M4 12h16M4 17h10',
  team: 'M12 8.5a2.8 2.8 0 1 0 0-5.600 2.8 2.8 0 0 0 0 5.600zM12 8.500v4M5.500 15.500v-3h13v3M5.500 20.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM18.500 20.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z', star: 'M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1 5.900L12 16.900l-5.200 2.800 1-5.900L3.500 9.700l5.900-.8z',
  say: 'M4 5h16v11H10l-4 4v-4H4z', do: 'M5 12.500l4.500 4.500L19 7.500', hand: 'M4 12h14M13 6.500l5.500 5.500-5.500 5.500M21 5v14', fork: 'M12 21v-7M12 14c0-4-6-3-6-8M12 14c0-4 6-3 6-8M3.500 8.500 6 6l2.500 2.500M15.500 8.500 18 6l2.500 2.500', plus: 'M12 5v14M5 12h14', up: 'M12 19V6M6.500 11.500 12 6l5.500 5.500', down: 'M12 5v13M6.500 12.500 12 18l5.500-5.500', bin: 'M5 7h14M9 7V4.500h6V7M7 7l1 13h8l1-13', warn: 'M12 4 2.800 20h18.400zM12 10v4.500M12 17.200v0', board: 'M4 4h16v11H4zM12 15v3M8 21l4-3 4 3', swap: 'M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4',
  coin: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7.500v9M9 10h4.500a1.800 1.800 0 0 1 0 3.600H9', bolt: 'M13 3 5 13.500h6L10 21l8-10.500h-6z', maybe: 'M12 21v-7M12 14c0-4-6-3-6-8M12 14c0-4 6-3 6-8M3.500 8.500 6 6l2.500 2.500M15.500 8.500 18 6l2.500 2.500',
  moon: 'M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z', door: 'M6 21V4h9v17M4 21h16M12 12.500v0', clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3.500 2', pin: 'M12 21s7-6 7-11.500A7 7 0 0 0 5 9.500C5 15 12 21 12 21zM12 12a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z',
  level: 'M4 20h4v-5H4zM10 20h4v-9h-4zM16 20h4V5h-4z', goal: 'M6 21V4M6 5h11l-2.500 3.500L17 12H6', sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M18.700 5.300l-1.400 1.400M6.700 17.300l-1.400 1.400', lock: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3', arrow: 'M5 12h13M13 6.500 18.500 12 13 17.500',
};
export const Icon = ({ name, size = 22 }: { name: string; size?: number }) => <svg className="icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name] ?? PATHS.pin} /></svg>;
