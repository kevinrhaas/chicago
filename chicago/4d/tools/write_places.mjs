#!/usr/bin/env node
/** Publish Places next to the shared Chicago 4D launcher and walkthrough assets. */
import {
  appendFileSync, copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync,
} from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { periodFurniture } from './places/period_furniture.mjs';
import { placeRecord, validSlug } from '../renderers/web/js/places.js';
import { readFurnitureCatalog, readFurnishedPlan } from '../renderers/web/js/places-furniture-data.js';
import { door } from './write_entry_pages.mjs';

const renderer = fileURLToPath(new URL('../renderers/web/', import.meta.url));
const defaultImports = fileURLToPath(new URL('../places/packages/', import.meta.url));
const defaultFurniture = fileURLToPath(new URL('../places/furniture/', import.meta.url));
const repository = fileURLToPath(new URL('../../../', import.meta.url));
const read = (filename) => readFileSync(filename, 'utf8');
const escape = (text) => String(text).replace(/[&<>"']/g,
  (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

function packages(root, privatePreview) {
  if (!existsSync(root)) return [];
  return readdirSync(root, { withFileTypes: true })
    .filter((dir) => dir.isDirectory() && validSlug(dir.name))
    .map(({ name }) => {
      const src = path.join(root, name);
      const record = placeRecord(JSON.parse(read(path.join(src, 'place.json'))), name);
      if (!privatePreview && !(typeof record.source.license === 'string' && record.source.license.trim())) return null;
      const thumb = existsSync(path.join(src, 'thumbnail.webp'));
      return { src, record, thumb };
    }).filter(Boolean).sort((a, b) => a.record.title.localeCompare(b.record.title));
}

function placePage(walk, record, walkBase, files, back, { modelBase, reviewBase, library, furnishedPlan }) {
  const name = escape(record.title);
  const module = './js/main.js';
  if (!walk.includes('src="' + module + '"')) throw new Error('Shared walkthrough module is missing');
  const html = walk
    .replace('<html ', '<html data-places="viewer" ')
    .replace(/<title>.*?<\/title>/, '<title>' + name + ' · Chicago 4D Places</title>')
    .replace('</head>', '<link rel="stylesheet" href="./css/places.css">\n'
      + '<meta name="c4d-place" content="' + files + 'place.json" data-slug="' + record.slug + '"'
      + (modelBase ? ' data-model-base="' + escape(modelBase) + '"' : '')
      + (reviewBase ? ' data-review-base="' + escape(reviewBase) + '"' : '')
      + (library ? ' data-furniture-catalog="../places/_furniture/catalog.json"' : '')
      + (furnishedPlan ? ' data-furnished-plan="furnished-plan.json"' : '') + '>\n</head>')
    .replace('src="' + module + '"', 'src="./js/places-viewer.js"')
    .replace(' data-str="arrival.title.0">Preparing your arrival</h1>', '>' + name + '</h1>')
    .replace(' data-str="arrival.eyebrow">4D Chicago · Arrival</p>', '>Chicago 4D · Places</p>')
    .replace('href="../" hidden data-str="arrival.observatory">Back to the Observatory', 'href="' + back + '">Places')
    .replace(/(<div class="nav-choices"[^>]*>)[\s\S]*?<\/div>/, '$1'
      + '<button class="nav-choice" type="button" id="place-reset"><strong>Return to entry</strong></button>'
      + '<a class="nav-choice" id="place-all" href="' + back + '"><strong>All places</strong></a></div>')
    .replace(/(<label class="field" id="move-speed-field">[\s\S]*?<\/label>)/, '$1'
      + '<button type="button" class="set-action" id="place-speed-reset">Reset Walk speed to 1.2 m/s</button>')
    .replace('</body>', `<dialog id="place-exit" class="recall-card" aria-labelledby="place-exit-title" aria-describedby="place-exit-body">
      <h2 class="recall-title" id="place-exit-title">Leave this place?</h2>
      <p class="recall-body" id="place-exit-body"></p>
      <form method="dialog" class="recall-actions">
        <button type="submit" class="recall-cancel" id="place-exit-stay" value="stay" autofocus>Stay here</button>
        <button type="submit" class="recall-go" id="place-exit-go" value="leave">All places</button>
      </form>
    </dialog>\n</body>`)
    .replace(/(<canvas id="view" aria-label=")[^"]*/, '$1' + name)
    .replace('role="main" aria-label="Town"', 'role="main" aria-label="Walkthrough"')
    .replace(/(<dl class="keys" id="keys-desktop"[^>]*>)[\s\S]*?<\/dl>/, '$1'
      + '<dt><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></dt><dd>walk</dd>'
      + '<dt><kbd>Shift</kbd></dt><dd>run</dd><dt>mouse</dt><dd>look around</dd>'
      + '<dt><kbd>M</kbd></dt><dd>floor map</dd><dt><kbd>N</kbd></dt><dd>Navigator</dd>'
      + '<dt><kbd>G</kbd></dt><dd>find objects</dd><dt><kbd>E</kbd> or click</dt><dd>inspect an object</dd>'
      + '<dt><kbd>Esc</kbd></dt><dd>release the cursor</dd></dl>')
    .replace(/(<dl class="keys" id="keys-touch"[^>]*>)[\s\S]*?<\/dl>/, '$1'
      + '<dt>left stick</dt><dd>walk</dd><dt>drag the view</dt><dd>look around</dd>'
      + '<dt>tap an object</dt><dd>inspect it</dd><dt>Go To</dt><dd>find objects</dd>'
      + '<dt>tap the map</dt><dd>floor map</dd></dl>');
  return door(html, walkBase);
}

function catalogPage(source, base, items, links, preview) {
  const lead = items[0]?.thumb ? links + items[0].record.slug + '/thumbnail.webp' : null;
  const cards = items.map(({ record, thumb }) => {
    const link = links + record.slug + '/';
    return '<a class="place-card" href="' + link + '" data-place-entry>'
      + (thumb ? '<img width="800" height="450" loading="lazy" alt="" src="' + link + 'thumbnail.webp">' : '')
      + '<span class="place-card-text"><strong>' + escape(record.title) + '</strong><span>'
      + escape(record.source.credit) + ' · Walk inside</span></span></a>';
  });
  const html = source
    .replace('<html ', '<html data-places="catalog" ')
    .replace(/<title>.*?<\/title>/, '<title>Places · Chicago 4D</title>')
    .replace(/<meta name="description"[^>]*>/, '<meta name="description" content="Explore scanned interiors on foot in Chicago 4D.">')
    .replace(/<script>\/\* T-3798:[\s\S]*?<\/script>/, '')
    .replace('<a class="tool" href="places/" hidden><span>Places</span></a>',
      '<a class="tool" href="./"><span>Years</span></a>')
    .replace(/<link rel="preload" as="image"[^>]*>/, '')
    .replace('</head>', '<link rel="stylesheet" href="walk/css/places.css">\n'
      + (preview ? '<meta name="robots" content="noindex">\n' : '') + '</head>')
    .replace(/<img class="backdrop-still is-on"[^>]*>/, lead
      ? '<img class="backdrop-still is-on" src="' + lead + '" alt="" decoding="async">' : '')
    .replace('TEMPORAL OBSERVATORY · 1812 – 1904', 'CHICAGO 4D')
    .replace(/<span class="hero-year" id="hero-year">[\s\S]*?<\/span>/, '<span class="hero-year" id="hero-year">Places</span>')
    .replace('Walk the city as it was', 'Walk inside scanned spaces')
    .replace(/(<p class="hero-lede" id="hero-lede">).*?<\/p>/, '$1Explore real rooms captured in 3D.</p>')
    .replace(/<p class="hero-note">.*?<\/p>/, '')
    .replace(/(<h2 id="years-title">).*?<\/h2>/, '$1Places to explore</h2>')
    .replace(/<span class="years-count"[^>]*>.*?<\/span>/, '<button type="button" class="tool" id="import-open">Join the import waitlist</button><span id="import-invitation" role="status"></span>')
    .replace('</body>', read(path.join(renderer, 'portal/places-import.html')) + '</body>')
    .replace(/<div class="year-rail" id="year-rail"[^>]*>[\s\S]*?(?=    <!-- Early access)/,
      '<div class="year-rail place-rail" id="year-rail">' + (cards.join('\n')
        || '<p class="place-empty">No scans are available yet.</p>') + '</div>\n')
    .replace(/    <!-- Early access[\s\S]*?<p class="preview-note" id="preview-note"[^>]*><\/p>\s*<\/div>\n/, '')
    .replace('Sound in the town', 'Sound in Places')
    .replace('id="set-town">In the town', 'id="set-town">In Places')
    .replace('These carry into every year. You can change them again in the town\'s own Settings.', 'You can change these again in Settings while exploring a place.')
    .replace(/<footer class="foot">.*?<\/footer>/, '<footer class="foot"><p class="foot-links">'
      + '<a href="./">Chicago 4D</a><a href="walk/privacy.html">Privacy</a></p></footer>');
  return door(html, base);
}

const partName = (model, i) => model + '.part-' + String(i).padStart(2, '0');

function copyModel(src, dest, model, parts, integrity) {
  const target = dest && path.join(dest, model);
  if (!parts) {
    const source = path.join(src, model);
    if (integrity) {
      const data = readFileSync(source);
      if (data.length !== integrity.bytes || createHash('sha256').update(data).digest('hex') !== integrity.sha256) {
        throw new Error('GLB fails verification for ' + model);
      }
    }
    if (target) copyFileSync(source, target);
    return;
  }
  const { count, bytes, sha256 } = parts;
  if (!Number.isInteger(count) || count < 2 || count > 100 || !Number.isSafeInteger(bytes)
      || bytes < 1 || !/^[a-f0-9]{64}$/.test(sha256)) {
    throw new Error('Invalid GLB parts for ' + model);
  }
  const hash = createHash('sha256');
  let length = 0;
  for (let i = 0; i < count; i++) {
    const name = partName(model, i);
    const data = readFileSync(path.join(src, name));
    length += data.length;
    hash.update(data);
    if (target) appendFileSync(target, data);
  }
  if (length !== bytes || hash.digest('hex') !== sha256) throw new Error('GLB parts fail verification for ' + model);
}

function repositoryModelBase(src, models) {
  const relative = path.relative(repository, src).split(path.sep).join('/');
  if (!relative.startsWith('chicago/4d/places/packages/')) throw new Error('Repository models require a tracked Places package');
  const revision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repository, encoding: 'utf8' }).trim();
  const files = [...new Set(models.flatMap(({ model, parts }) => parts
    ? Array.from({ length: parts.count }, (_, i) => partName(model, i)) : [model]))]
    .map((file) => path.posix.join(relative, file));
  const tracked = execFileSync('git', ['ls-tree', '-rz', '--name-only', revision, '--', ...files], { cwd: repository, encoding: 'utf8' })
    .split('\0').filter(Boolean);
  if (tracked.length !== files.length) throw new Error('Repository models must be committed first');
  execFileSync('git', ['diff', '--quiet', revision, '--', ...files], { cwd: repository });
  for (const { model, parts, integrity } of models) copyModel(src, null, model, parts, integrity);
  return `https://raw.githubusercontent.com/kevinrhaas/chicago/${revision}/${relative}/`;
}

function readLibrary(directory, privatePreview) {
  const catalog = path.join(directory, 'catalog.json');
  if (!existsSync(catalog)) return null;
  const pieces = readFurnitureCatalog(JSON.parse(read(catalog)));
  const localModels = new Map();
  for (const piece of pieces) {
    const filename = path.join(directory, piece.model);
    if (!lstatSync(filename).isFile()) throw new Error('Invalid Places furniture file ' + piece.model);
    localModels.set(piece.model, filename);
    const data = readFileSync(filename);
    if (data.length !== piece.bytes || data.subarray(0, 4).toString() !== 'glTF'
        || data.readUInt32LE(4) !== 2 || data.readUInt32LE(8) !== data.length
        || createHash('sha256').update(data).digest('hex') !== piece.sha256) {
      throw new Error('Places furniture model fails verification for ' + piece.id);
    }
  }
  // Custom catalogs stand alone. Public Places share the walkthrough's media
  // host. Local previews need the verified files because the host limits origins.
  if (path.resolve(directory) === path.resolve(defaultFurniture)) {
    for (const piece of periodFurniture()) {
      if (privatePreview) {
        delete piece.mediaUrl;
        localModels.set(piece.model, new URL('../interiors/furniture/generated/' + piece.provenance.file, import.meta.url));
      }
      pieces.push(piece);
    }
    readFurnitureCatalog({ version: 1, pieces });
  }
  return { directory, pieces, localModels };
}

export function writePlaces(site, { imports = defaultImports, privatePreview = false, furniture = defaultFurniture } = {}) {
  const walk = read(path.join(site, 'walk/index.html'));
  const catalog = read(path.join(renderer, 'portal/index.html'));
  const items = packages(imports, privatePreview);
  const library = items.length ? readLibrary(furniture, privatePreview) : null;
  // Check all inputs before replacing either generated route tree.
  for (const item of items) {
    const { src, record } = item;
    const review = record.cleanupReview;
    if (record.assetDelivery === 'repository') {
      const models = [{ model: record.model, parts: record.desktopParts }, { model: record.mobileModel }];
      if (review) models.push({ model: review.model, parts: review.parts });
      item.modelBase = repositoryModelBase(src, models.map((asset) => ({
        ...asset, integrity: record.modelIntegrity[asset.model],
      })));
      if (review) item.reviewBase = item.modelBase;
    } else if (review?.delivery === 'repository') {
      item.reviewBase = repositoryModelBase(src, [review]);
    }
    const models = record.desktopParts ? [record.mobileModel] : [record.model, record.mobileModel];
    if (review && !review.parts) models.push(review.model);
    item.furnishedPlan = existsSync(path.join(src, 'furnished-plan.json'));
    if (item.furnishedPlan) {
      readFurnishedPlan(JSON.parse(read(path.join(src, 'furnished-plan.json'))), record, library?.pieces ?? []);
    }
    for (const name of models) {
      if (!existsSync(path.join(src, name))) throw new Error('Missing ' + name + ' for ' + record.slug);
    }
  }

  const root = path.resolve(site, '../places');
  const inner = path.join(site, 'places');
  const siteName = path.basename(path.resolve(site));
  const outputs = [inner, root];
  for (const output of outputs) {
    if (existsSync(output) && (!lstatSync(output).isDirectory()
        || !existsSync(path.join(output, 'index.html'))
        || !read(path.join(output, 'index.html')).includes('data-places="catalog"'))) {
      throw new Error('Unmanaged Places directory: ' + output);
    }
    const relative = path.relative(output, path.resolve(imports));
    if (!relative || (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative))) {
      throw new Error('Places packages must be outside the published route tree');
    }
  }

  const staging = mkdtempSync(path.join(path.dirname(root), '.publish-places-'));
  try {
    for (const [i, output] of outputs.entries()) {
      const staged = path.join(staging, String(i));
      mkdirSync(staged);
      const nested = output === inner;
      const relativeSite = nested ? '../' : '../' + siteName + '/';
      const ownLinks = nested ? 'places/' : '../places/';
      const assetLinks = nested ? 'places/' : '../' + siteName + '/places/';
      const page = catalogPage(catalog, relativeSite, items, ownLinks, privatePreview)
        .replaceAll('src="' + ownLinks, 'src="' + assetLinks);
      writeFileSync(path.join(staged, 'index.html'), page);
      if (nested && library) {
        const dest = path.join(staged, '_furniture');
        mkdirSync(dest);
        writeFileSync(path.join(dest, 'catalog.json'), JSON.stringify({ version: 1, pieces: library.pieces }));
        for (const [model, source] of library.localModels) copyFileSync(source, path.join(dest, model));
        for (const { thumbnail } of library.pieces) {
          if (thumbnail && existsSync(path.join(library.directory, thumbnail))) {
            copyFileSync(path.join(library.directory, thumbnail), path.join(dest, thumbnail));
          }
        }
      }
      for (const { src, record, thumb, modelBase, reviewBase, furnishedPlan } of items) {
        const dest = path.join(staged, record.slug);
        mkdirSync(dest, { recursive: true });
        const files = '../places/' + record.slug + '/';
        const back = (nested ? '../' : '../../') + 'places/';
        const html = placePage(walk, record, '../' + relativeSite + 'walk/', files, back,
          { modelBase, reviewBase, library, furnishedPlan });
        writeFileSync(path.join(dest, 'index.html'), html);
        if (nested) {
          if (!modelBase) copyModel(src, dest, record.model, record.desktopParts);
          if (record.cleanupReview && !reviewBase) copyModel(src, dest, record.cleanupReview.model, record.cleanupReview.parts);
          const assets = ['place.json'];
          if (!modelBase) assets.push(record.mobileModel);
          if (thumb) assets.push('thumbnail.webp');
          if (furnishedPlan) assets.push('furnished-plan.json');
          for (const name of new Set(assets)) {
            copyFileSync(path.join(src, name), path.join(dest, name));
          }
        }
      }
    }
    for (const [i, output] of outputs.entries()) {
      if (existsSync(output)) rmSync(output, { recursive: true });
      renameSync(path.join(staging, String(i)), output);
    }
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
  return items.map(({ record }) => record.slug);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [site, ...args] = process.argv.slice(2);
  const index = args.indexOf('--imports');
  if (!site || (index >= 0 && !args[index + 1])) {
    throw new Error('Usage: node tools/write_places.mjs SITE_4D [--imports DIR] [--private-preview]');
  }
  const slugs = writePlaces(site, { imports: index >= 0 ? args[index + 1] : undefined,
    privatePreview: args.includes('--private-preview') });
  console.log('Places: ' + (slugs.join(', ') || 'no published packages'));
}
