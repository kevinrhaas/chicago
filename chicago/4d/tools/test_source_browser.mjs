import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sourceRows, matchingRows, sourceBrowser } from '../renderers/web/js/source-browser.js';
import { readingPanel } from '../renderers/web/js/source-reading.js';
import { storeUrl } from '../renderers/web/js/photos-tab.js';

const sample = (scene = '1871') => ({
  scene, archiveNames: { pier: 'Café O’Brien' }, image_store: { base_url: 'https://archive.example/' },
  by_structure: { pier: [
    { id: 'missing', title: 'Uncredited', held: { t: '0.jpg' } },
    ...Array.from({ length: 9 }, (_, i) => ({
      id: 'p' + i, title: 'Chicago River ' + i, holder: 'Museum', held: { t: i + '.jpg' }, years: [1860+i, 1860+i],
    })),
    { id: 'ref', title: 'Printed guide', url: 'https://archive.example/book' },
    { id: 'bad', title: 'Catalogue', url: 'javascript:void(0)' },
  ] }, fairReferences: { landing: [{ title: 'Official guide', holder: 'Library' }] },
});

test('Source Images preserves the viewer sequence and separates references from credited copies', () => {
  const rows = sourceRows(sample());
  assert.equal(rows.length, 13);
  assert.equal(matchingRows(rows, "cafe o'brien river museum", 'images').length, 9);
  assert.equal(matchingRows(rows, '', 'links').length, 4);
  assert.equal(matchingRows(rows, 'Guide', 'all').length, 2);
  assert.equal(rows.find(r => r.p.id === 'p4').p.at, 5);
  assert.equal(rows.find(r => r.p.id === 'bad').url, '');
  assert.ok(!rows.find(r => r.p.id === 'missing').thumb);
  assert.deepEqual(sourceRows(sample('1893_extra')), []);
});

const doc = {
  createElement(tag) {
    return {
      tag, value: '', children: [], handlers: {},
      append(...nodes) {
        this.children.push(...nodes);
        if (tag === 'select' && this.children.length === 1) this.value = nodes[0].value;
      },
      replaceChildren(...nodes) { this.children = nodes; },
      addEventListener(name, fn) { this.handlers[name] = fn; },
      setAttribute(key, value) { this[key] = value; },
      querySelector() { return null; },
    };
  },
};

test('fetch on demand, page, search, Inspect locally, retry missing catalogues and ignore stale loads', async () => {
  let calls = 0, inspected, unblock, offline = true;
  const root = sourceBrowser(doc, { scene: { id: '1871' }, actions: {
    record: id => id === 'pier' ? { sidecar: {} } : null,
    inspectPicture: (...args) => { inspected = args; },
    sourcePictures: async id => {
      calls++;
      if (id === '1933' && offline) throw Error('offline');
      if (id === '1812') await new Promise(resolve => { unblock = resolve; });
      return sample(id);
    },
  } });
  const [, form, status, retry, list, more] = root.children;
  const [years, mode, search] = form.children;
  assert.equal(years.children.length, 8);
  assert.equal(years.value, '1871');
  assert.equal(calls, 0);
  root.open = true;
  root.handlers.toggle();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls, 1);
  assert.equal(list.children.length, 8);
  list.children[0].children.at(-1).handlers.click();
  assert.equal(inspected[0], 'pier');
  assert.ok(inspected[1].startsWith('p'));
  more.handlers.click();
  assert.equal(list.children.length, 13);
  assert.ok(more.hidden);
  mode.value = 'links'; mode.handlers.change();
  assert.equal(list.children.length, 4);
  search.value = 'Printed'; search.handlers.input();
  assert.equal(list.children.length, 1);
  assert.equal(list.children[0].children.find(c => c.tag === 'a').rel, 'noopener noreferrer');
  years.value = '1812';
  const old = years.handlers.change();
  years.value = '1933';
  await years.handlers.change();
  assert.equal(retry.hidden, false);
  assert.ok(status.textContent.includes('1933'));
  offline = false; await retry.handlers.click();
  unblock(); await old;
  assert.ok(retry.hidden);
  assert.ok(list.children[0].children[0].textContent.includes('1933'));
  assert.ok(!list.children[0].children.some(c => c.tag === 'button'));
  root.open = false; root.handlers.toggle();
  assert.equal(list.children.length, 0);
});

test('facets, document evidence, display-only copies and retrospective dates stay distinct', () => {
  const data = sample();
  const first = data.by_structure.pier[1];
  Object.assign(first, { kind: 'PHOTO', collection: 'Lake survey', rights: 'unknown — link only',
    reference_copy: true, years: [1890, 1890] });
  data.documents = { pier: [{ kind: 'MAP', title: 'Harbour survey', url: 'https://museum.example/map' }] };
  const rows = sourceRows(data);
  const copies = matchingRows(rows, 'Lake 1890', 'reference', {collection:'Lake survey'});
  assert.equal(copies.length, 1);
  assert.equal(copies[0].label, 'Reference copy only');
  assert.equal(copies[0].later, 'Published after 1871');
  assert.equal(matchingRows(rows, '', 'all', {medium: copies[0].medium, place:'Café O’Brien'}).length, 1);
  assert.equal(matchingRows(rows, 'Harbour', 'documents').length, 1);
  assert.equal(matchingRows(rows, 'Harbour', 'images').length, 0);
  assert.equal(matchingRows(rows, 'Harbour', 'links').length, 0);
});

test('published local plates are restricted to their own scene and file type', () => {
  for (const [scene, name] of [['1812', 'north-bank.svg'], ['1835', 'factors-house.svg'],
    ['1835', 'gale-thumb.jpg'], ['1871', 'plate.jpg']]) {
    const filename = scene + '-plates/' + name;
    assert.ok(storeUrl(sample(scene), filename).endsWith('/data/pictures/' + filename));
    assert.equal(storeUrl(sample('1904'), filename), null);
    assert.equal(storeUrl(sample(scene), scene + '-plates/../' + name), null);
    assert.equal(storeUrl(sample(scene), filename + '.html'), null);
  }
});

test('a readable page keeps its place, gallery index and original even when a map sorts first', () => {
  for (const scene of ['1893', '1893_downtown', '1933']) {
    const data = sample(scene);
    const url = 'https://archive.example/page';
    data.by_structure.pier[1].url = url;
    data.documents = { pier: [
      { kind: 'MAP', title: 'Map', url },
      { kind: 'DOCUMENT', title: 'Printed guide', reading: 'p0', excerpt: 'The courtyard', url },
    ] };
    const rows = sourceRows(data);
    assert.equal(matchingRows(rows, '', 'documents')[0].p.reading, 'p0');
    assert.equal(matchingRows(rows, 'courtyard', 'documents').length, 1);
    assert.equal(rows.find(r => r.p.id === 'p0').p.at, 1);
    assert.equal(readingPanel(doc, data, '1812'), null);
    assert.equal(readingPanel(doc, data, scene, 'other'), null);
    const panel = readingPanel(doc, data, scene);
    assert.equal(panel.children.length, 1);
    panel.open = true;
    panel.handlers.toggle();
    assert.equal(panel.children.find(node => node.tag === 'a').href, url);
    assert.equal(panel.children.find(node => node.tag === 'div').children[1].textContent, 'The courtyard');
    data.by_structure.pier[1].url = 'javascript:void(0)';
    assert.equal(readingPanel(doc, data, scene), null);
  }
});
