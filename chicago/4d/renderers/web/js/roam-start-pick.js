/**
 * Home's "Starting at" row (T-4046): one pick per roam, each a native select (a phone gets its
 * own picker) under a face that shows the chosen place in a word or two, and for the Great Fire
 * its hour. In 1871 the row sits under the three roams, a pick under each card (walk.css orders
 * them by `slot`: before, fire, after), so whichever loads first, they line up with their cards.
 * Other years with a list: one pick beside the words. A choice is roam-starts.js's.
 */
const SLOTS = ['before', 'fire', 'after'];
const DAY = /^(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|domingo|lunes|martes|miércoles|jueves|viernes|sábado)(?=\s)/u;

/** The row under `parent` (Home's roams), made once. */
export function startRow(parent, words = 'Starting at') {
  const doc = parent.ownerDocument;
  let row = parent.querySelector(':scope > .welcome-roam-start');
  if (!row) {
    row = doc.createElement('div');
    row.className = 'welcome-roam-start';
    row.setAttribute('role', 'group');
    const head = doc.createElement('span');
    head.className = 'welcome-roam-start-words';
    head.id = 'welcome-roam-start-words';
    row.setAttribute('aria-labelledby', head.id);
    row.append(head);
    parent.append(row);
  }
  row.querySelector('.welcome-roam-start-words').textContent = words;
  return row;
}

/**
 * A pick for one roam: `choice` (startChoice/roamStarts), `face(item)` → { name, when? } for the
 * closed face (the option itself reads the item's `label`; by default its short name, bare). Made again in place when called twice.
 */
export function addStartPick(row, choice, { slot = 'before', id, aria = '', face = (s) => ({ name: bareName(s.short ?? s.label) }) } = {}) {
  const list = choice?.list?.() ?? [];
  row.querySelector(`.roam-start-pick[data-slot="${slot}"]`)?.remove();
  if (list.length < 2) return null;
  const doc = row.ownerDocument;
  const pick = doc.createElement('span');
  pick.className = 'roam-start-pick';
  pick.dataset.slot = slot;
  pick.style.order = String(SLOTS.indexOf(slot) + 1 || SLOTS.length + 1);
  const shown = doc.createElement('span');
  shown.className = 'roam-start-face';
  shown.setAttribute('aria-hidden', 'true');
  const name = doc.createElement('b'), when = doc.createElement('small');
  shown.append(name, when);
  const sel = doc.createElement('select');
  if (id) sel.id = id;
  sel.setAttribute('aria-label', aria);
  for (const s of list) sel.add(new Option(s.label, s.id, false, s.id === choice.current()));
  sel.value = choice.current();
  const paint = () => {
    const item = list.find((s) => s.id === sel.value) ?? list[0];
    const f = face(item) ?? {};
    name.textContent = f.name ?? item.label;
    when.textContent = f.when ?? '';
    when.hidden = !f.when;
    pick.title = item.label;
  };
  sel.addEventListener('change', () => { choice.pick(sel.value); paint(); });
  paint();
  pick.append(shown, sel);
  row.append(pick);
  row.dataset.picks = String(row.querySelectorAll('.roam-start-pick').length);
  return sel;
}

/** "The Court House, Monday 1:30 am" → { name: 'Court House', when: 'Monday 1:30 am' }. */
export function splitPlaceLine(line) {
  const s = String(line ?? '');
  const cut = s.lastIndexOf(', ');
  const place = cut > 0 ? s.slice(0, cut) : s, when = cut > 0 ? s.slice(cut + 2) : '';
  // The hour is short under the name: "Monday 1:30 am" → "Mon 1:30 am" ("domingo" → "dom").
  return { name: bareName(place), when: when.replace(DAY, (d) => d.slice(0, 3)) };
}

/** A face's name without its article: "The Water Tower" → "Water Tower". */
export function bareName(name) {
  const bare = String(name ?? '').replace(/^(The|El|La|Los|Las)\s+/u, '');
  return bare.charAt(0).toUpperCase() + bare.slice(1);
}
