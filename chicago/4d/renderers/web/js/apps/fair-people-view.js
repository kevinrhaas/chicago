// SPDX-License-Identifier: GPL-3.0-or-later
// People and Inspect share the same anonymous readings and destinations.
import { roles, words, roleNote } from '../fair-roles.js';

const fold = text => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').trim();

export function renderRoles(root, ctx, building = null, dot = null) {
  const doc = root.ownerDocument;
  const scene = String(ctx.scene?.id ?? ctx.scene?.scene_id ?? ctx.scene);
  const rows = roles[scene];
  if (!rows) return;
  function el(tag, cl, text) {
    const node = doc.createElement(tag);
    if (cl) node.className = cl;
    if (text) node.textContent = text;
    return node;
  }
  const box = el('section', 'nav-block fair-roles');
  box.append(el('h3', 'nav-place', words('Visitors and staff', 'Visitantes y personal')),
    el('p', 'nav-sub', roleNote));
  const label = el('label', 'people-field');
  const input = el('input');
  input.type = 'search';
  input.placeholder = words('Find a role or place', 'Buscar un papel o un lugar');
  input.setAttribute('aria-label', input.placeholder);
  label.append(input);
  const status = el('p', 'people-count');
  status.setAttribute('role', 'status');
  box.append(label, status);
  const related = rows.find(r => r.places.includes(building));
  // Lead with the closest topic. Do not assert that a worker was posted at the selected building.
  const ordered = related ? [related, ...rows.filter(r => r !== related)] : rows;
  const entries = ordered.map(row => {
    const card = el('details', 'nav-faq-item');
    card.open = !!building && row === ordered[0];
    const heading = el('summary', '', row.title);
    const answer = el('p', '', row.answer);
    if (dot) {
      heading.append(dot(doc, 'reconstructed'));
      answer.append(dot(doc, 'attested'));
    }
    const source = el('a', 'insp-credit', row.cite);
    source.href = row.url;
    source.target = '_blank';
    source.rel = 'noopener noreferrer';
    card.append(heading, el('p', 'nav-sub', row.question), answer, source);
    if (ctx.actions?.visitAnchor) {
      const go = el('button', 'setting-button', words('Go to ', 'Ir a ') + row.view);
      go.type = 'button';
      go.addEventListener('click', () => ctx.actions.visitAnchor(row.anchor));
      card.append(go);
    }
    box.append(card);
    return { card, text: fold([row.title, row.question, row.answer, row.view].join(' ')) };
  });
  function filter() {
    const q = fold(input.value);
    let count = 0;
    for (const { card, text } of entries) {
      card.hidden = !text.includes(q);
      if (!card.hidden) count++;
    }
    status.textContent = count ? words('Roles shown · ', 'Papeles visibles · ') + count + ' / ' + rows.length
      : words('No matches. Try another word.', 'No hay resultados. Prueba otra palabra.');
  }
  input.addEventListener('input', filter);
  filter();
  root.append(box);
}

export function mount(root, ctx) {
  root.replaceChildren();
  renderRoles(root, ctx);
}
