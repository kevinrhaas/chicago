// T-4449: the public furniture host allows the public origins only. Browser
// checks replay local GLBs, or the same verified media for a sparse bake.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const HERE = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));

export async function standInFurnitureMedia(context, { site, root = HERE, fetcher = globalThis.fetch } = {}) {
  // The bake checks out tools/ and downloads the published site. The site
  // contains the catalog, while generated/ stays in the source checkout.
  const catalog = 'interiors/furniture/models.json';
  const local = fs.existsSync(path.join(root, catalog));
  const kit = read(path.join(local ? root : (site ?? root), catalog));
  const base = kit.hosting?.public_base;
  if (!base && local) return 0;
  const policy = read(path.join(root, 'tools/audio-hosting.json'));
  if (!base || base !== policy.public_base || !base.startsWith('https://')) {
    throw Error('Furniture catalog differs from the configured media host');
  }
  const files = new Map();
  for (const { glb } of Object.values(kit.models)) {
    if (!glb?.media) continue;
    if (!/^media\/[a-f0-9]{64}\.glb$/.test(glb.media) || !Number.isSafeInteger(glb.bytes) || glb.bytes <= 0) {
      throw Error('Invalid furniture media entry');
    }
    files.set(base + glb.media, glb);
  }
  await context.route(base + 'media/*.glb', async route => {
    const url = route.request().url();
    const glb = files.get(url);
    if (!glb) return route.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' } });
    let body;
    if (local) {
      body = fs.readFileSync(path.join(root, 'interiors/furniture/generated', glb.file));
    } else {
      const response = await fetcher(url, {
        redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(30000),
        headers: { Origin: policy.origin },
      });
      if (response.status !== 200 || !response.body) throw Error(`Furniture replay HTTP ${response.status}`);
      let size = 0;
      const chunks = [];
      for await (const chunk of response.body) {
        size += chunk.length;
        if (size > glb.bytes) throw Error('Furniture replay exceeds catalog size');
        chunks.push(chunk);
      }
      body = Buffer.concat(chunks);
    }
    const digest = createHash('sha256').update(body).digest('hex');
    if (body.length !== glb.bytes || glb.media !== `media/${digest}.glb`) throw Error('Furniture replay differs from catalog');
    return route.fulfill({ status: 200, body,
      headers: { 'content-type': 'model/gltf-binary', 'access-control-allow-origin': '*' } });
  });
  return files.size;
}
