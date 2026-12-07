import { hasPlacesRules } from '../js/places-firebase.js';
import { firestoreClient, usable, emailOk, emailId } from '../js/launch-rights.js';
import { privateImportsEnabled } from './places-import-config.js';

const waiting = 'placesImportWaitlist', grants = 'placesImportAccess';
function createRow(root, collection, email) {
  return { update: { name: root + '/' + collection + '/' + email, fields: { email: { stringValue: email } } },
    currentDocument: { exists: false }, updateTransforms: [{ fieldPath: 'at', setToServerValue: 'REQUEST_TIME' }] };
}

export async function invitation({ account, projectId, endpoint }, join = false) {
  if (!hasPlacesRules(projectId)) return 'setup';
  if (!account) return 'join';
  if (!usable(account) || !emailOk(account.email)) return 'verify';
  const db = firestoreClient({ projectId, account }), email = emailId(account.email);
  const approved = await db.get(grants + '/' + email);
  if (approved.ok) {
    if (!privateImportsEnabled || !endpoint) return 'offline';
    try {
      const ready = await fetch(endpoint.replace(/\/$/, '') + '/places/ready', { cache: 'no-store',
        credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(10000),
        headers: { Authorization: 'Bearer ' + await account.idToken() } });
      return ready.ok && (await ready.json()).ready === true ? 'ready' : 'offline';
    } catch { return 'offline'; }
  }
  if (approved.why !== 'missing') return 'error';
  if (join) await db.commit([createRow(db.root, waiting, email)]);
  const request = await db.get(waiting + '/' + email);
  if (request.ok) return 'pending';
  return !join && request.why === 'missing' ? 'join' : 'error';
}

export function importApprovals(account, projectId) {
  const db = firestoreClient({ account, projectId });
  const section = document.createElement('section');
  section.className = 'admin-section';
  const title = document.createElement('h3'), list = document.createElement('ul'), msg = document.createElement('p');
  title.textContent = 'Places import waitlist';
  msg.setAttribute('role', 'status'); list.className = 'admin-people';
  section.append(title, list, msg);
  async function refresh() {
    if (!hasPlacesRules(projectId)) { section.hidden = true; return; }
    const result = await db.list(waiting);
    if (!result.ok) { msg.textContent = 'Could not read import requests.'; return; }
    list.replaceChildren();
    msg.textContent = result.docs.length ? '' : 'No pending import requests.';
    for (const row of result.docs.sort((a, b) => String(a.at).localeCompare(String(b.at)))) {
      const item = document.createElement('li'), button = document.createElement('button');
      item.append(document.createTextNode(row.email + ' '), button); list.append(item);
      button.type = 'button'; button.textContent = 'Approve import';
      button.onclick = async () => {
        button.disabled = true;
        const result = await db.commit([createRow(db.root, grants, row.email),
          { delete: db.root + '/' + waiting + '/' + row.email, currentDocument: { exists: true } }]);
        if (result.ok) await refresh();
        else { button.disabled = false; msg.textContent = 'Approval failed. Refresh and try again.'; }
      };
    }
  }
  return { section, refresh };
}
