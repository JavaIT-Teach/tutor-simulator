import { useState } from 'react';
import type { World } from '../engine/types';
import { TASKS } from '../data/sops';
import { handIn, unread, type Handed } from '../engine/sop';
import { Icon } from './art';
import { Sheet, T } from './ui';

/** The game's own repository, read from its GitHub Pages address, so that a copy of the game talks to its own. */
const repo = () => { const [, owner] = /^([\w-]+)\.github\.io$/.exec(location.hostname) ?? [], name = location.pathname.split('/')[1]; return owner && name ? `${owner}/${name}` : undefined; };
const line = (h: Handed) => JSON.stringify({ task: h.task, kind: h.kind, was: h.was || undefined, text: h.text });
const body = (list: Handed[]) => `New steps for the weekly review.\n\n\`\`\`\n${list.map(line).join('\n')}\n\`\`\`\n`;
const address = (list: Handed[]) => `https://github.com/${repo()}/issues/new?title=${encodeURIComponent('Steps for review')}&body=${encodeURIComponent(body(list))}`;

/** Steps in the player's own words, and the way to hand them to the weekly review. */
export function Review({ w, apply }: { w: World; apply: (w: World) => void }) {
  const [open, setOpen] = useState(false), [copied, setCopied] = useState(false);
  const list = unread(w), fresh = list.filter((h) => !w.asked?.includes(h.key)), send = fresh.length ? fresh : list;
  if (!list.length) return null;
  // a web address can only be so long; the rest goes next time
  let batch = send; while (batch.length > 1 && address(batch).length > 7000) batch = batch.slice(0, -1);
  const sent = () => apply(handIn(w, batch.map((h) => h.key)));
  return (
    <section className="panel handin">
      <p><Icon name="clock" /><span><b>{list.length} {list.length === 1 ? 'step waits' : 'steps wait'} for the weekly review</b><small>{fresh.length ? `${fresh.length === list.length ? 'Not' : `${fresh.length} not`} sent yet. The review runs on Monday mornings.` : 'Sent. They start to work after the Monday review.'}</small></span></p>
      <button className={fresh.length ? 'primary' : 'quiet'} onClick={() => { setCopied(false); setOpen(true); }}>{fresh.length ? 'Send for review' : 'Send again'}</button>
      {open && <Sheet title="Send for review" onClose={() => setOpen(false)}>
        <h2>Send for review</h2>
        <p>This opens a filled-in page on GitHub. Press Create there, and you are done.</p>
        <p className="public"><Icon name="warn" size={20} /><span><b>Everyone can read that page.</b> Take out real names, phone numbers and anything private first.</span></p>
        <ul className="list">{batch.map((h) => <li key={h.key}><span><T>{h.kind === 'if' ? `If ${h.text}` : h.text}</T><small>{TASKS.find((t) => t.id === h.task)!.name}</small></span></li>)}</ul>
        {batch.length < send.length && <p className="muted small">{send.length - batch.length} more did not fit. Send them after these.</p>}
        <div className="actions">
          {repo() && <a className="button primary" href={address(batch)} target="_blank" rel="noopener noreferrer" onClick={() => { sent(); setOpen(false); }}>Open GitHub</a>}
          <button className="quiet" onClick={() => void navigator.clipboard?.writeText(body(batch)).then(() => setCopied(true), () => {})}>{copied ? 'Copied' : 'Copy the text'}</button>
        </div>
        <p className="muted small">Use the GitHub account that owns the game. Steps from anyone else are ignored.</p>
      </Sheet>}
    </section>
  );
}
