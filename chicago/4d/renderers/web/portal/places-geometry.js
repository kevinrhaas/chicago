/** Owner-scoped corrections of source triangles; only Apply creates derived geometry. */
export function geometryEditor({ root, request, model, show, valid, onSaved }) {
  const el = (k) => root.querySelector('[data-geo="' + k + '"]');
  let current,
    objects = [],
    selected = new Set(),
    allowed = new Set(),
    timeout,
    closed = false,
    working = false;
  let painted,
    sequence = 0;
  const live = () => !closed && valid();
  const message = (s) => {
    if (live()) el('status').textContent = s;
  };
  function controls() {
    const chosen = objects.find((x) => x.id === el('piece').value);
    el('count').textContent = selected.size + ' selected faces · ' + objects.length + ' named pieces';
    el('hide').disabled = !chosen;
    el('hide').checked = !!chosen?.hideInTidied;
    el('apply').disabled = working || !objects.length || !el('approved').checked;
    el('combine').disabled = !chosen || !selected.size;
    el('rename').disabled = !chosen;
    el('new').disabled = !selected.size;
    el('shell').disabled = !selected.size;
    if (current?.proposal && el('view').value === 'Scanned')
      model()?.highlight(current.proposal.primitives, selected);
  }
  function changed() {
    el('approved').checked = false;
    const id = el('piece').value;
    el('piece').replaceChildren(
      ...objects.map((o) => new Option(o.label + ' · ' + o.faces.length + ' faces', o.id)),
    );
    if (objects.some((o) => o.id === id)) el('piece').value = id;
    controls();
  }
  function candidate() {
    return current?.proposal?.candidates.find((c) => c.id === el('candidate').value);
  }
  function choose() {
    const faces = candidate()?.faces ?? [];
    el('face').replaceChildren(...faces.map((i) => new Option(String(i), String(i))));
    selected = new Set(faces);
    controls();
  }
  function toggle(i) {
    if (!allowed.has(i)) {
      message('This surface is protected or outside the detached proposals.');
      return;
    }
    if (selected.has(i)) selected.delete(i);
    else selected.add(i);
    controls();
  }
  async function view() {
    const mode = el('view').value,
      turn = ++sequence;
    const keep = () => live() && turn === sequence;
    const source = mode === 'Scanned';
    const pieces = (current?.plan?.objects ?? []).filter(
      (o) => mode === 'Restored' || (mode === 'Tidied' && !o.hideInTidied),
    );
    const paths = source ? ['/model'] : ['/geometry/shell', ...pieces.map((p) => '/geometry/' + p.id)];
    const buffers = [];
    for (const path of paths) {
      buffers.push(await request(path, {}, true));
      if (!keep()) return;
    }
    await show(buffers, keep);
    if (!keep()) return;
    if (source && current?.proposal) model().highlight(current.proposal.primitives, selected);
  }
  async function refresh() {
    const previous = current?.revision;
    const data = await request('/geometry');
    if (!live()) return;
    current = data;
    working = ['proposing', 'applying'].includes(data.stage);
    el('cancel').hidden = !working;
    el('propose').disabled = working;
    if (working) {
      message(
        data.stage === 'proposing' ? 'Finding detached surfaces…' : 'Building private textured pieces…',
      );
      timeout = setTimeout(() => act(refresh), 350);
      return;
    }
    el('editor').hidden = !data.proposal;
    el('views').hidden = !data.receipt;
    if (data.proposal) {
      if (painted !== data.revision) {
        objects = structuredClone(data.plan?.objects ?? []);
        allowed = new Set(data.proposal.candidates.flatMap((c) => c.faces));
        el('candidate').replaceChildren(
          ...data.proposal.candidates.map(
            (c, i) => new Option('Candidate ' + (i + 1) + ' · ' + c.faces.length + ' faces', c.id),
          ),
        );
        painted = data.revision;
        changed();
        choose();
      }
      message(
        data.stage === 'failed' || data.stage === 'interrupted' || data.stage === 'cancelled'
          ? 'Geometry job ' +
              data.stage +
              (data.receipt
                ? '. Your last approved result is available.'
                : '. Your original scan is available.')
          : data.proposal.candidates.length +
              ' detached candidates · ' +
              data.proposal.protectedFaces +
              ' protected faces.' +
              (data.receipt
                ? ' Approved revision ' + data.revision + ' is saved.'
                : ' No geometry has been removed.'),
      );
    } else message(data.stage === 'idle' ? '' : 'Geometry job ' + data.stage + '. You can try again.');
    controls();
    if (previous !== undefined && data.revision > previous) await onSaved();
  }
  async function act(fn) {
    try {
      await fn();
    } catch (e) {
      if (live()) {
        working = false;
        controls();
        message(e.message);
      }
    }
  }
  const wire = (k, event, fn) => {
    el(k)['on' + event] = () => act(fn);
  };
  wire('propose', 'click', async () => {
    await request('/geometry/propose', json({ revision: current?.revision ?? 0 }));
    await refresh();
  });
  const json = (data) => ({
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  wire('cancel', 'click', async () => {
    await request('/geometry/job', { method: 'DELETE' });
    message('Cancelling geometry job…');
  });
  wire('candidate', 'change', choose);
  wire('select', 'click', choose);
  wire('toggle', 'click', () => toggle(Number(el('face').value)));
  wire('piece', 'change', () => {
    const piece = objects.find((o) => o.id === el('piece').value);
    if (piece) {
      selected = new Set(piece.faces);
      el('name').value = piece.label;
    }
    controls();
  });
  function assign(dest) {
    for (const o of objects) o.faces = o.faces.filter((i) => !selected.has(i));
    if (dest) dest.faces.push(...selected);
    objects = objects.filter((o) => o.faces.length);
    changed();
    if (dest) el('piece').value = dest.id;
    controls();
  }
  wire('new', 'click', () => {
    const label = el('name').value.trim();
    if (!label) throw Error('Enter a name for the new piece.');
    const obj = { id: 'piece-' + crypto.randomUUID(), label, faces: [], hideInTidied: false };
    objects.push(obj);
    assign(obj);
  });
  wire('combine', 'click', () => assign(objects.find((o) => o.id === el('piece').value)));
  wire('shell', 'click', () => assign(null));
  wire('rename', 'click', () => {
    const label = el('name').value.trim();
    if (!label) throw Error('Enter a name.');
    objects.find((o) => o.id === el('piece').value).label = label;
    changed();
  });
  wire('hide', 'change', () => {
    objects.find((o) => o.id === el('piece').value).hideInTidied = el('hide').checked;
    changed();
  });
  wire('approved', 'change', controls);
  wire('apply', 'click', async () => {
    if (!el('approved').checked) return;
    const plan = { schema: 1, source: current.proposal.source, approved: true, objects };
    await request('/geometry/apply', json({ revision: current.revision, plan }));
    await refresh();
  });
  wire('view', 'change', view);
  const click = (e) => {
    if (!current?.proposal || el('view').value !== 'Scanned' || e.target !== model()?.canvas) return;
    const i = model().pick(e, current.proposal.primitives);
    if (i !== null) toggle(i);
  };
  root.closest('section#import-review').addEventListener('click', click);
  el('view').value = 'Scanned';
  el('approved').checked = false;
  el('editor').hidden = true;
  el('views').hidden = true;
  void act(refresh);
  return () => {
    closed = true;
    clearTimeout(timeout);
    root.closest('section#import-review').removeEventListener('click', click);
  };
}
