/** Publication addresses only: logical assets, geometry, LOD and sidecars stay unchanged. */
export const ASSET_ALIAS_SCHEMA = 1;

/** Self contained so the native pack writer embeds this exact validator in the classic worker. */
export function createAssetAliasContract() {
  const hex = /^[a-f0-9]{64}$/;
  const pathOK = (p) => typeof p === 'string' && !p.includes('..')
    && /^(?:data\/gltf\/[A-Za-z0-9_./-]+\.(?:glb|ktx2)|data\/prebuilt\/[0-9]{4}\/[A-Za-z0-9_.-]+\.bin\.gz)$/.test(p)
    && !p.includes('//');
  const input = (aliases) => JSON.stringify(Object.keys(aliases).sort().map((rel) => {
    const r = aliases[rel]; return [rel, r.source, r.sha256, r.bytes];
  }));
  function validate(catalogue, root) {
    root = new URL(root);
    if (!catalogue || catalogue.schema !== 1 || catalogue.scope !== '/4d/dev/'
      || catalogue.productionScope !== '/4d/' || root.pathname !== catalogue.scope
      || !hex.test(catalogue.id) || !catalogue.aliases || Array.isArray(catalogue.aliases)
      || typeof catalogue.aliases !== 'object') throw new Error('Invalid publication alias catalogue');
    const aliases = Object.create(null);
    for (const [rel, r] of Object.entries(catalogue.aliases)) {
      if (!pathOK(rel) || !r || r.source !== `/4d/${rel}` || !hex.test(r.sha256)
        || !Number.isSafeInteger(r.bytes) || r.bytes < 0) throw new Error('Invalid publication alias entry');
      const source = new URL(r.source, root);
      if (source.origin !== root.origin || source.pathname !== r.source || source.search || source.hash)
        throw new Error('Publication alias must be the exact same-origin production counterpart');
      aliases[rel] = Object.freeze({ source: r.source, sha256: r.sha256, bytes: r.bytes });
    }
    return Object.freeze({ schema: 1, scope: catalogue.scope, productionScope: catalogue.productionScope,
      id: catalogue.id, aliases: Object.freeze(aliases) });
  }
  return Object.freeze({ validate, input, pathOK });
}

const contract = createAssetAliasContract();
export const validateAssetAliases = contract.validate;
export const assetAliasIdInput = contract.input;
const pending = new Map();
export const hasPublishedAssetPointer = (doc = globalThis.document) => !!doc?.querySelector?.('meta[name="c4d-asset-aliases"]');
const hexOf = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
export async function assetSha256(bytes) { return hexOf(await crypto.subtle.digest('SHA-256', bytes)); }

/** No pointer means no request: source, workers and old published mirrors retain identity. */
export async function publishedAssetCatalogue({ document: doc = globalThis.document, fetchImpl = globalThis.fetch } = {}) {
  const meta = doc?.querySelector?.('meta[name="c4d-asset-aliases"]');
  if (!meta) return null;
  const expected = meta.getAttribute('data-sha256');
  const url = new URL(meta.getAttribute('content'), doc.baseURI);
  const root = new URL('.', url);
  if (!/^[a-f0-9]{64}$/.test(expected) || url.pathname !== `${root.pathname}asset-aliases.${expected}.json`
    || url.search || url.hash || url.origin !== new URL(doc.baseURI).origin)
    throw new Error('Invalid publication alias pointer');
  const key = `${url.href} ${expected}`;
  if (!pending.has(key)) {
    const request = (async () => {
    const response = await fetchImpl(url, { cache: 'no-cache' });
    if (!response.ok) throw new Error(`Publication alias catalogue: ${response.status}`);
    const catalogue = validateAssetAliases(await response.json(), root);
    if (catalogue.id !== expected || await assetSha256(new TextEncoder().encode(assetAliasIdInput(catalogue.aliases))) !== expected)
      throw new Error('Publication alias catalogue digest mismatch');
    return { catalogue, root };
    })();
    pending.set(key, request);
    request.catch(() => { if (pending.get(key) === request) pending.delete(key); });
  }
  return pending.get(key);
}

export async function publishedAssetAddress(input, options) {
  const logical = new URL(input);
  const configured = await publishedAssetCatalogue(options);
  if (!configured || logical.origin !== configured.root.origin || !logical.pathname.startsWith(configured.root.pathname))
    return { logical, source: logical, alias: null };
  const rel = logical.pathname.slice(configured.root.pathname.length);
  const alias = configured.catalogue.aliases[rel];
  if (!alias) return { logical, source: logical, alias: null };
  const source = new URL(alias.source, configured.root);
  source.search = logical.search;
  source.searchParams.set('c4d-asset-alias', alias.sha256);
  // An older production worker may control DEV before its own pack is installed.
  // Its existing pack-download bypass prevents old production bytes substituting.
  source.searchParams.set('c4d-pack', alias.sha256);
  return { logical, source, alias };
}

/**
 * T-4640. A model the media host serves instead of this site.
 *
 * GitHub Pages refuses a site over 1 GB, and one house's full model was 34 MiB of it
 * (docs/SITE-BUDGET.md § 32). So a deployed site may leave a listed model out and say
 * where it is instead: `data/hosted-assets.json` (tools/hosted_assets.mjs writes it at
 * publish) names each one's object on the media host the audio and the furniture already
 * use, by its SHA-256 and size. Everything else about the model is unchanged: its
 * sidecar, its logical address under data/gltf/ and the sheets it names beside that
 * address, which stay on the site. Only the bytes come from somewhere else.
 *
 * The page asks the media host first, holds the answer to the listed hash and size, and
 * falls back to the model's own address on this site: a kept year's offline copy answers
 * there (year-pack.js stores the hosted bytes under the logical address), and so does a
 * mirror that still holds the file (a local publish, every harness). A page on any other
 * origin than the ones the host allows does not ask it at all. If neither answers, the
 * caller decides: scene-loader.js draws the house's lighter model, which ships on the site.
 */
const HOSTED_PATH = /^(.*\/data\/)(gltf\/[A-Za-z0-9_.\/-]+\.glb)$/;
const HOSTED_REL = /^data\/gltf\/[A-Za-z0-9_.\/-]+\.glb$/;
const hostedCatalogues = new Map();
/** What the hosted asks came to, for `__chicago4d` and the harness. */
export const hostedAssets = { host: 0, site: 0, failed: [] };

/** The published catalogue, checked. An empty one (nothing hosted) is valid and names no host. */
export function validateHostedAssets(catalogue) {
  const fail = (why) => { throw new Error(`Invalid hosted asset catalogue: ${why}`); };
  if (!catalogue || catalogue.schema !== 1 || !catalogue.assets || typeof catalogue.assets !== 'object'
    || Array.isArray(catalogue.assets)) fail('schema');
  const assets = Object.create(null);
  const entries = Object.entries(catalogue.assets);
  if (!entries.length) return Object.freeze({ base: null, origins: Object.freeze([]), assets: Object.freeze(assets) });
  let base;
  try { base = new URL(catalogue.public_base); } catch { fail('public_base'); }
  if (base.protocol !== 'https:' || !base.pathname.endsWith('/') || base.search || base.hash || base.username
    || base.href !== catalogue.public_base) fail('public_base');
  const origins = catalogue.origins;
  if (!Array.isArray(origins) || !origins.length
    || origins.some((o) => { try { return new URL(o).origin !== o; } catch { return true; } })) fail('origins');
  for (const [rel, r] of entries) {
    if (!HOSTED_REL.test(rel) || rel.includes('..') || rel.includes('//') || !r
      || !/^[a-f0-9]{64}$/.test(r.sha256) || r.media !== `media/${r.sha256}.glb`
      || !Number.isSafeInteger(r.bytes) || r.bytes <= 0) fail(rel);
    assets[rel] = Object.freeze({ media: r.media, sha256: r.sha256, bytes: r.bytes });
  }
  return Object.freeze({ base, origins: Object.freeze([...origins]), assets: Object.freeze(assets) });
}

/** One read per data root. A mirror without the file (an older publish) hosts nothing. */
export function hostedAssetCatalogue(dataRoot, { fetchImpl = globalThis.fetch } = {}) {
  const key = String(dataRoot);
  if (!hostedCatalogues.has(key)) {
    hostedCatalogues.set(key, (async () => {
      try {
        const response = await fetchImpl(new URL('hosted-assets.json', dataRoot), { cache: 'no-cache' });
        return response.ok ? validateHostedAssets(await response.json()) : null;
      } catch (error) {
        globalThis.console?.warn?.(`4D Chicago: hosted asset catalogue unread (${error?.message ?? error})`);
        return null;
      }
    })());
  }
  return hostedCatalogues.get(key);
}

/** Where a logical model address is hosted, or null: not listed, or this origin may not ask. */
export async function hostedAssetAddress(input, environment) {
  let logical;
  try { logical = new URL(input); } catch { return null; }
  const at = HOSTED_PATH.exec(logical.pathname);
  if (!at) return null;
  const catalogue = await hostedAssetCatalogue(new URL(at[1], logical.origin), environment);
  const rel = `data/${at[2]}`;
  const entry = catalogue?.assets[rel];
  const origin = environment?.origin ?? globalThis.location?.origin;
  if (!entry || !catalogue.origins.includes(origin)) return null;
  return { rel, entry, source: new URL(entry.media, catalogue.base) };
}

/** The media host's copy, whole and exactly the listed bytes, or a reason it is not. */
export async function fetchHostedAssetBytes({ entry, source }, environment) {
  // Content-addressed and immutable, so the HTTP cache may answer; never credentials.
  const response = await (environment?.fetchImpl ?? fetch)(source, { credentials: 'omit' });
  if (response.status !== 200 || response.headers.has('content-range')) throw new Error(`HTTP ${response.status}`);
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength !== entry.bytes || await assetSha256(bytes) !== entry.sha256)
    throw new Error('its bytes are not the listed ones');
  return bytes;
}

/** Consume once, validate the original buffer, and hand it to the native parser without a copy. */
export async function fetchPublishedAssetBytes(input, options = {}, environment) {
  const hosted = await hostedAssetAddress(input, environment);
  if (hosted) {
    let why;
    try {
      const bytes = await fetchHostedAssetBytes(hosted, environment);
      hostedAssets.host += 1;
      return bytes;
    } catch (error) { why = error?.message ?? String(error); }
    try {
      const bytes = await fetchSiteAssetBytes(input, options, environment);
      hostedAssets.site += 1;
      return bytes;
    } catch (error) {
      hostedAssets.failed.push(`${hosted.rel}: ${why}`);
      throw new Error(`the media host did not serve it (${why}) and this site holds no copy (${error?.message ?? error})`);
    }
  }
  return fetchSiteAssetBytes(input, options, environment);
}

async function fetchSiteAssetBytes(input, options = {}, environment) {
  const { source, alias } = hasPublishedAssetPointer(environment?.document)
    ? await publishedAssetAddress(input, environment) : { source: input, alias: null };
  const response = await (environment?.fetchImpl ?? fetch)(source, options);
  if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
  if (alias && (response.status !== 200 || response.headers.has('content-range')))
    throw new Error('Publication aliases require a complete response');
  const bytes = await response.arrayBuffer();
  if (alias && (bytes.byteLength !== alias.bytes || await assetSha256(bytes) !== alias.sha256))
    throw new Error('Published asset differs from its exact alias catalogue');
  return bytes;
}

/** The native shared-sheet layout: a complete external KTX2 buffer used only by images. */
export function completeTextureBuffer(json, bufferIndex) {
  const buffer = json.buffers?.[bufferIndex];
  if (!buffer || !Number.isSafeInteger(buffer.byteLength) || buffer.byteLength <= 0) return false;
  const views = new Set((json.bufferViews || []).flatMap((v, index) => v.buffer === bufferIndex ? [index] : []));
  if (!views.size) return false;
  for (const index of views) {
    const view = json.bufferViews[index];
    const images = (json.images || []).filter((i) => i.bufferView === index);
    if ((view.byteOffset ?? 0) !== 0 || view.byteLength !== buffer.byteLength || view.byteStride !== undefined
      || view.target !== undefined || !images.length || images.some((i) => i.mimeType !== 'image/ktx2')) return false;
  }
  let imageOnly = true;
  const visit = (value, location = '') => {
    if (!value || typeof value !== 'object') return;
    for (const [key, child] of Object.entries(value)) {
      const at = location ? `${location}/${key}` : key;
      if (key === 'bufferView' && views.has(child) && !/^images\/[0-9]+\/bufferView$/.test(at)) imageOnly = false;
      if (key === 'buffer' && child === bufferIndex && !/^bufferViews\/[0-9]+\/buffer$/.test(at)) imageOnly = false;
      visit(child, at);
    }
  };
  visit(json);
  return imageOnly;
}

/**
 * T-3617. A shared sheet that does not arrive must not become a white wall.
 *
 * Since T-3232 a published house GLB names most of its pictures as external buffers,
 * `sheets/<sha256 prefix>.<ext>` beside it (tools/share_glb_sheets.mjs): Glessner's
 * names thirty. GLTFLoader fetches each once, and a texture whose bytes fail is not an
 * error to it: `loadTextureImage` catches and hands the material `null`, so the slot
 * draws its plain base colour. On 2026-11-16 the owner's desktop booted dev's 1904 with
 * Glessner and its neighbours' stone and roofs flat white (trees, people, carriage and
 * street fine) and a reload cured it: a dropped request, of which a boot of hundreds in
 * flight at once has always had a few (scene-loader.js `fetchAsset` retries the GLB
 * itself for the same reason; its sheets had no such second ask).
 *
 * So a sheet buffer is fetched here, with RETRY_DELAYS_MS between asks, the later asks
 * revalidating past the HTTP cache. Each body is held to the byte length its GLB
 * declares, so a truncated or substituted response (an error page) is a failure to
 * retry, not a picture. A file is asked for once however many views or GLBs want it
 * while that ask is in flight. Any other external buffer keeps GLTFLoader's own path.
 */
export const RETRY_DELAYS_MS = Object.freeze([0, 500, 1500, 4000]);
const SHEET_PATH = /\/sheets\/[a-f0-9]{16}\.[a-z0-9]+$/;

/** One sheet's bytes, asked up to `delays.length` times. Exported for the self-test. */
export async function fetchSheetBytes(url, byteLength, { fetchImpl = globalThis.fetch, delays = RETRY_DELAYS_MS,
  wait = (ms) => new Promise((r) => { setTimeout(r, ms); }) } = {}) {
  let last = null;
  for (let attempt = 0; attempt < delays.length; attempt++) {
    if (delays[attempt]) await wait(delays[attempt]);
    try {
      const response = await fetchImpl(url, attempt ? { cache: 'no-cache' } : undefined);
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
      const bytes = await response.arrayBuffer();
      if (Number.isSafeInteger(byteLength) && bytes.byteLength !== byteLength)
        throw new Error(`${bytes.byteLength} bytes, the GLB declares ${byteLength}`);
      if (attempt) sheetRetries.recovered += 1;
      return bytes;
    } catch (error) { last = error; }
  }
  sheetRetries.failed.push(`${String(url).split('/').pop()}: ${last?.message ?? last}`);
  throw new Error(`sheet ${String(url).split('/').pop()} did not arrive in ${delays.length} asks (${last?.message ?? last})`);
}
/** What the boot's sheet asks came to, for `__chicago4d` and the harness. */
export const sheetRetries = { recovered: 0, failed: [] };

/** Official GLTFLoader extension boundary; embedded/geometry buffers keep the native path.
 * Shared sheets (T-3617) are fetched with retries whether or not a publication alias applies. */
export function registerPublishedTextureBuffers(loader, { fetchSheet = fetchSheetBytes } = {}) {
  const pendingBuffers = new Map();
  const share = (key, make) => {
    let bytes = pendingBuffers.get(key);
    if (!bytes) {
      bytes = make();
      pendingBuffers.set(key, bytes);
      const clear = () => { if (pendingBuffers.get(key) === bytes) pendingBuffers.delete(key); };
      bytes.then(clear, clear);
    }
    return bytes;
  };
  loader.register((parser) => ({
    name: 'C4D_publication_texture_buffers',
    loadBufferView(index) {
      const view = parser.json.bufferViews?.[index];
      const buffer = parser.json.buffers?.[view?.buffer];
      if (!buffer?.uri || /^data:/i.test(buffer.uri)) return null;
      const logical = new URL(buffer.uri, parser.options.path);
      const sheet = SHEET_PATH.test(logical.pathname);
      // A plain sheet: retried, then sliced to the view exactly as GLTFLoader would.
      const plain = () => share(logical.href, () => fetchSheet(logical.href, buffer.byteLength)).then((bytes) => {
        const offset = view.byteOffset ?? 0;
        return bytes.slice(offset, offset + (view.byteLength ?? 0));
      });
      // General external geometry is deliberately outside this contract.
      if (!/^\/4d\/dev\/data\/gltf\/sheets\/[a-f0-9]{16}\.ktx2$/.test(logical.pathname) || !hasPublishedAssetPointer()) {
        return sheet ? plain() : null;
      }
      return publishedAssetAddress(logical).then(({ alias, source }) => {
        if (!alias) return plain();
        if (!completeTextureBuffer(parser.json, view.buffer) || buffer.byteLength !== alias.bytes)
          throw new Error('Publication texture buffer must be a complete image-only KTX2 sheet');
        // The only allowed view covers the complete buffer. No geometry/offset
        // rewrite or copy: native image Source interning sees the same bytes.
        return share(source.href, () => retried(() => fetchPublishedAssetBytes(logical), logical.href));
      });
    },
  }));
  return loader;
}

/** The alias path's verified fetch, asked as a plain sheet is (T-3617). */
async function retried(ask, href, delays = RETRY_DELAYS_MS) {
  let last = null;
  for (let attempt = 0; attempt < delays.length; attempt++) {
    if (delays[attempt]) await new Promise((r) => { setTimeout(r, delays[attempt]); });
    try {
      const bytes = await ask();
      if (attempt) sheetRetries.recovered += 1;
      return bytes;
    } catch (error) { last = error; }
  }
  sheetRetries.failed.push(`${href.split('/').pop()}: ${last?.message ?? last}`);
  throw last;
}

/** An installed pack may fetch a source URL, but its cache key remains the logical DEV URL. */
export async function verifiedPackAliases(pack, root) {
  if (!pack.assetAliases) return null;
  const catalogue = validateAssetAliases(pack.assetAliases, root);
  if (await assetSha256(new TextEncoder().encode(assetAliasIdInput(catalogue.aliases))) !== catalogue.id)
    throw new Error('Pack publication alias digest mismatch');
  const entries = new Map(pack.files.map((row) => [row[0], row]));
  for (const [rel, r] of Object.entries(catalogue.aliases)) {
    const entry = entries.get(rel);
    if (entry && (entry[1] !== r.sha256.slice(0, 16) || entry[2] !== r.bytes))
      throw new Error('Pack entry disagrees with publication alias');
  }
  return catalogue;
}
