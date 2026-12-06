import { geometryEditor } from './places-geometry.js';
import { privateImportsEnabled } from './places-import-config.js';

export function mountImport(readSession) {
  const template = document.getElementById('private-import-template');
  const dialog = template.content.firstElementChild.cloneNode(true);
  template.after(dialog);
  const session = () => {
    const { account, endpoint } = readSession();
    return { account, endpoint: privateImportsEnabled ? endpoint : '' };
  };
  const el = name => dialog.querySelector('#import-' + name);
  let checker;
  let generation = 0, selection = 0, check, preview, item, flags, timer, pending = false;
  const text = (id, message) => { el(id).textContent = message; };
  let closeGeometry;
  function clearReview() {
    closeGeometry?.(); closeGeometry=null;
    clearTimeout(timer);
    preview?.dispose(); preview = null; item = null;
    el('render').replaceChildren(); el('review').hidden = true;
    el('fragment').replaceChildren(); text('name', ''); text('summary', '');
  }
  function reset() {
    checker?.terminate();
    generation++; selection++; pending = false; check = null; clearReview();
    for (const field of ['archive','title','credit','license']) el(field).value = '';
    for (const field of ['check','status','access','library']) text(field, '');
    el('start').disabled = true;
    if (dialog.open) dialog.close();
  }
  function enable() {
    const { endpoint, account } = session();
    el('start').disabled = !(check && endpoint && account && !pending && ['title','credit','license'].every(id => el(id).value.trim()));
  }
  async function call(path, init = {}, binary = false) {
    const { account, endpoint } = session(), version = generation;
    if (!account || !endpoint) throw new Error('Private imports require sign-in and a configured CPU service.');
    const token = await account.idToken();
    if (version !== generation) throw new Error('Account changed.');
    const res = await fetch(endpoint.replace(/\/$/, '') + '/places' + path, { ...init, cache: 'no-store',
      credentials: 'omit', redirect: 'error', headers: { Authorization: 'Bearer ' + token, ...init.headers } });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message || 'The private import service is unavailable.');
    return binary ? res.arrayBuffer() : res.json();
  }
  async function action(fn) {
    const version = generation;
    try { await fn(version); } catch (err) { if (version === generation) text('status', err.message); }
  }
  function button(title, fn) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = title;
    b.onclick = () => void action(fn);
    return b;
  }
  async function library(version) {
    const { places } = await call('');
    if (version !== generation) return;
    el('library').replaceChildren();
    text('access', places.length ? 'Only visible to your account.' : 'Your private library is empty.');
    for (const entry of places) {
      const row = document.createElement('div');
      row.append(button(entry.title + ' · ' + entry.state, () => inspect(entry.id)));
      if (!['scanning','converting'].includes(entry.state)) row.append(button('Remove', async () => {
        if (!window.confirm('Remove this import and its saved review?')) return;
        await call('/' + entry.id, { method: 'DELETE' });
        if (generation !== version) return;
        if (item?.id === entry.id) clearReview();
        await library(version);
      }));
      el('library').append(row);
    }
  }
  function draw() {
    const chosen = item?.inventory.candidates.find(c => c.id === el('fragment').value);
    el('flag').disabled = !chosen;
    el('flag').checked = flags?.has(chosen?.id) || false;
    preview?.draw(Number(el('angle').value), Number(el('cut').value), chosen);
  }
  async function inspect(id) {
    clearReview();
    const turn = ++generation;
    async function poll() {
      const entry = await call('/' + id);
      if (turn !== generation) return;
      if (['scanning','converting'].includes(entry.state)) {
        text('status', entry.state === 'scanning' ? 'Inventorying the scan on the CPU worker…' : 'Converting the textured mesh…');
        timer = setTimeout(() => void action(poll), 700);
        return;
      }
      await library(turn);
      if (turn !== generation) return;
      if (!['ready','saved'].includes(entry.state)) {
        text('status', entry.state === 'interrupted' ? 'The service restarted. Select the ZIP to retry.' :
          entry.failedStage === 'scanning' ? 'Scan checks failed. Check the images and mesh, or try a smaller scan.' :
          'Conversion failed. Check that the mesh has a walkable floor, or try a smaller scan.');
        return;
      }
      text('status', 'Loading private preview…');
      const bytes = await call('/' + id + '/model', {}, true);
      if (turn !== generation) return;
      const { renderPreview } = await import('./places-preview.js');
      const model = await renderPreview(bytes);
      if (turn !== generation) { model.dispose(); return; }
      preview = model; item = entry; flags = new Set(entry.flags);
      el('render').replaceChildren(preview.canvas); el('review').hidden = false;
      el('angle').value = 0; el('cut').value = 85;
      text('name', item.title);
      const { groups, triangles, textures, candidates } = item.inventory;
      text('summary', triangles + ' triangles · ' + textures + ' original textures · ' + groups + ' capture chunks · ' + candidates.length
        + ' unconfirmed fragments. Flag a fragment for later cleanup. Source: ' + entry.credit + '. Permission: ' + entry.license);
      el('fragment').replaceChildren(new Option('Whole scan', ''), ...candidates.map(c => new Option(c.id + ' · ' + c.triangles + ' triangles', c.id)));
      closeGeometry=geometryEditor({root:el('geometry'),valid:()=>turn===generation,
        request:(suffix,init,binary)=>call('/'+id+suffix,init,binary),model:()=>preview,
        async onSaved() {
          item.state='saved';
          text('status','Saved to your private library.');
          await library(turn);
        },
        async show(buffers,keep) {
          const next=await renderPreview(buffers);
          if(!keep()){next.dispose();return;}
          preview.dispose();preview=next;el('render').replaceChildren(preview.canvas);draw();
        }});
      draw(); text('status', item.state === 'saved' ? 'Saved to your private library.' : 'Ready for review. Unsaved previews expire after 24 hours.');
    }
    await action(poll);
  }
  window.addEventListener('pagehide', reset);
  el('close').onclick = () => dialog.close();
  dialog.addEventListener('close', reset);
  el('angle').oninput = draw; el('cut').oninput = draw; el('fragment').onchange = draw;
  el('flag').onchange = () => { const id = el('fragment').value; if (el('flag').checked) flags.add(id); else flags.delete(id); };
  el('archive').onchange = async () => {
    checker?.terminate();
    const seq = ++selection, file = el('archive').files[0];
    check = null; enable(); text('check', file ? 'Checking files on this device…' : '');
    if (!file) return;
    try {
      if (!/\.zip$/i.test(file.name)) throw new Error('Choose a MatterPak ZIP containing the OBJ, MTL and images together.');
      checker = new Worker(new URL('./places-check-worker.js', import.meta.url), { type: 'module' });
      const result = await new Promise((resolve, reject) => {
        checker.onmessage = ({ data }) => data.error ? reject(new Error(data.error)) : resolve(data.result);
        checker.onerror = () => reject(new Error('File checks could not run. Reopen the launcher in a current browser.'));
        checker.postMessage(file);
      });
      if (seq !== selection) return;
      check = result; if (!el('title').value) el('title').value = file.name.replace(/\.zip$/i, '').slice(0,240);
      text('check', 'Checked on this device: ' + result.mesh + ', ' + result.triangles + ' triangles and ' + result.textures + ' referenced textures.');
    } catch (err) { if (seq === selection) text('check', err.message); }
    if (seq === selection) { checker?.terminate(); checker = null; }
    enable();
  };
  for (const name of ['title','credit','license']) el(name).oninput = enable;
  el('start').onclick = () => void action(async version => {
    if (el('start').disabled) return;
    pending = true; enable(); text('status', 'Sending the checked archive privately…');
    try {
      const form = new FormData(); form.set('archive', el('archive').files[0]);
      for (const key of ['title','credit','license']) form.set(key, el(key).value.trim());
      const job = await call('', { method: 'POST', body: form });
      if (version === generation) await inspect(job.id);
    } finally { pending = false; enable(); }
  });
  el('save').onclick = () => void action(async version => {
    const entry = await call('/' + item.id + '/save', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ flags: [...flags] }) });
    if (version !== generation) return;
    item = entry; text('status', 'Saved to your private library.'); await library(version);
  });
  function refresh() {
    if (!dialog.open) return;
    enable();
    const { account, endpoint } = session();
    if (!endpoint) text('access', 'File checks are available. The private CPU service is not enabled on this site.');
    else if (!account) text('access', 'Sign in with your approved Places import account to prepare a preview.');
    else void action(library);
  }
  function dispose() {
    window.removeEventListener('pagehide', reset);
    dialog.removeEventListener('close', reset);
    reset(); dialog.remove();
  }
  return { open() { dialog.showModal(); refresh(); }, refresh, dispose };
}
