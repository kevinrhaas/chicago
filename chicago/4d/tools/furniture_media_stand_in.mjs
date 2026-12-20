// T-4449: the period-furniture collection's GLBs are fetched by the published page from the media host
// (interiors/furniture/models.json hosting.public_base + glb.media, tools/stamp_furniture_media.py), which
// answers CORS for the public origins only. A local browser tool hands its page the repo's own files in
// their place, so a shot needs neither the network nor a hosted copy: standInFurnitureMedia(context).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.resolve(fileURLToPath(new URL('..', import.meta.url)));

export async function standInFurnitureMedia(context) {
  const kit = JSON.parse(fs.readFileSync(path.join(HERE, 'interiors/furniture/models.json'), 'utf8'));
  const base = kit.hosting?.public_base;
  if (!base) return 0;
  const files = new Map();
  for (const m of Object.values(kit.models)) if (m.glb?.media) files.set(m.glb.media, path.join(HERE, 'interiors/furniture/generated', m.glb.file));
  await context.route(base + 'media/*.glb', (route) => {
    const file = files.get(new URL(route.request().url()).pathname.slice(1));
    if (!file) return route.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' } });
    return route.fulfill({ status: 200, body: fs.readFileSync(file),
      headers: { 'content-type': 'model/gltf-binary', 'access-control-allow-origin': '*' } });
  });
  return files.size;
}
