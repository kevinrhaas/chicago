/**
 * Console phase 2 (Control): the audit log's one call. Every change the console makes (rights,
 * the waitlist, cloud play open or closed, a session ended, a resume, a block, an unblock, a
 * person's data deleted, the keep-for setting) adds an `audit/<id>` row: who, what, to whom, when
 * (js/control-store.js; docs/SIGN-IN.md holds the rules: nobody edits or deletes a row).
 *
 * `audit(action, target, detail)` needs no `ctx`: js/console-control.js binds it once the console
 * has read who is signed in (bindAudit). It is best effort: it never throws and never holds up or
 * undoes the action; when the write fails it says so in a toast. In ?demo it adds the row to the
 * sample log on the page instead.
 */
import { writeAudit, ACTIONS } from './control-store.js';

let bound = null;

/** js/console-control.js: { projectId, account, demo, toast, onDemoRow } */
export function bindAudit(opts) { bound = opts || null; }

export async function audit(action, target = '', detail = '') {
  const b = bound;
  if (!b || !ACTIONS.includes(action)) return false;
  if (b.demo) {
    b.onDemoRow?.({ id: `demo-${Date.now()}`, by: b.account?.email || 'owner@example.com', action, target: String(target || ''), detail: String(detail || ''), at: new Date().toISOString() });
    return true;
  }
  try {
    const out = await writeAudit({ projectId: b.projectId, account: b.account, action, target, detail });
    if (out.ok) return true;
    b.toast?.('Not written to the audit log', { kind: 'error', body: `The change was made; the log refused it (${out.why}).` });
  } catch (err) {
    b.toast?.('Not written to the audit log', { kind: 'error', body: `The change was made; the log did not answer (${err?.message || 'error'}).` });
  }
  return false;
}
