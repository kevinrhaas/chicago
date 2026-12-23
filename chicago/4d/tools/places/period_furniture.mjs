// Publish a small, stable selection from the Interiors kit. The GLBs already live
// on the media host. Only the catalog and gallery images ship with Places.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { FIT_SPILL } from '../../interiors/lib/furniture-draw.mjs';

const library = new URL('../../interiors/furniture/', import.meta.url);
const read = name => JSON.parse(readFileSync(new URL(name, library)));
const selection = {
  sofa: 'sofa_g1871',
  parlor_chair: 'parlor_chair_g1871',
  rocking_chair: 'rocking_chair_grocking_chair_aic103115',
  bench: 'bench_gbench_met459',
  dining_table: 'dining_table_1871_gdining_table_drawn',
  office_chair: 'office_chair_goffice_chair_drawn',
  office_desk: 'office_desk_goffice_desk_drawn',
  writing_desk: 'desk_slant_gwriting_desk_met10414',
  bookcase: 'bookcase_gbookcase_met560',
  sideboard: 'sideboard_1871_gsideboard_aic142408',
  cabinet: 'cabinet_gcabinet_aic105105',
  bedstead: 'bed_panel_oak_gbedstead_d1904',
};

export function periodFurniture() {
  const { models, hosting } = read('models.json');
  const { pieces } = read('period-kit.json');
  return Object.entries(selection).map(([kind, key]) => {
    const { name, category, description } = pieces.find(p => p.id === kind);
    const { glb, size } = models[key];
    const { file, turn = 0, source, credit, made, media, bytes } = glb;
    const buffer = readFileSync(new URL('generated/' + file, library));
    const sha256 = createHash('sha256').update(buffer).digest('hex');
    if (media !== 'media/' + sha256 + '.glb' || bytes !== buffer.length) {
      throw new Error('Stale furniture media stamp for ' + file);
    }

    // Match the uniform fit in createModelKit. These polished GLBs are
    // single meshes with no node transform. Reject a change to that contract.
    const doc = JSON.parse(buffer.subarray(20, 20 + buffer.readUInt32LE(12)));
    const [node] = doc.nodes;
    if (doc.nodes.length !== 1 || node.mesh !== 0 || node.matrix || node.translation || node.rotation || node.scale
        || doc.meshes[0].primitives.length !== 1 || ![0, 90, 180, 270].includes(turn)) {
      throw new Error('Unexpected furniture geometry for ' + file);
    }
    const { min, max } = doc.accessors[doc.meshes[0].primitives[0].attributes.POSITION];
    const [x, h, z] = max.map((v, i) => v - min[i]);
    const [w, d] = turn % 180 ? [z, x] : [x, z];
    const scale = glb.size ? glb.size[1] / h : Math.min(size[1] / h, FIT_SPILL * size[0] / w, FIT_SPILL * size[2] / d);
    const id = 'period-' + kind.replaceAll('_', '-');
    return {
      id, name, category, description, model: id + '.glb', thumbnail: id + '.webp',
      footprint: [w * scale, d * scale], height: h * scale, bytes, sha256,
      mediaUrl: new URL(media, hosting.public_base).href, turn,
      provenance: { type: 'reconstructed', source, credit, note: made, file },
    };
  });
}

// Blender's thumbnail generator and plan baker use the same source selection.
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(JSON.stringify(periodFurniture()));
