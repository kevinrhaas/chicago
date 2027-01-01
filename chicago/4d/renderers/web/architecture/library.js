// One search index across the published records. Keep detail links stable even
// when a filter changes the order of the results.
export const sections = { library: 'All', furniture: 'Furniture', interiors: 'Interiors', houses: 'Buildings', kits: 'Kits', parts: 'Parts' };
export const label = key => key.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());
const normalize = s => s.toLowerCase().normalize('NFD').replace(/\p{Mark}/gu, '').replace(/[\W_]+/g, ' ').trim();
const sourceNames = { aic: 'Art Institute of Chicago', met: 'The Met', si: 'Smithsonian', reconstructed: 'AI drawing' };

export function catalog(data, kit, rooms, thumbnails) {
  const rows = [];
  function add(section, path, name, text, fields) {
    rows.push({ section, path, name, search: normalize([name, path, text].join(' ')), ...fields });
  }
  for (const k of data.kits) {
    add('kits', 'kit/' + k.code, k.name, [k.title, k.line, k.rule].join(' '), { k });
    for (const c of k.collections) for (const part of c.items) {
      add('parts', `kit/${k.code}/${part.id}`, label(part.id.replace(/^k\d+\./, '').replaceAll('.', ' · ')), [k.name, c.key, part.note, part.confidence, ...part.params.flat()].join(' '),
        { k, part, grade: part.confidence });
    }
  }
  const houses = new Map(data.houses.map(h => [h.id, h]));
  for (const h of data.houses) {
    const kits = data.kits.filter(k => h.kits.includes(k.code));
    add('houses', 'house/' + h.id, h.name, [h.archetype, h.year, h.grade, ...h.aka, ...kits.map(k => k.name),
      ...Object.values(h.parts).flat()].join(' '), { h, year: String(h.year), grade: h.grade });
  }
  const uses = new Map();
  const names = id => {
    const h = houses.get(rooms[id].exterior || id);
    return [h?.name, rooms[id].name, ...(h?.aka ?? [])].join(' ');
  };
  for (const [house, plan] of Object.entries(rooms)) {
    const name = houses.get(house)?.name || plan.name || label(house);
    const groups = [...new Set(plan.rooms.map(r => r.kind))];
    const setting = plan.record ? (plan.exterior ? 'Prairie Avenue' : 'Fairgrounds') : undefined;
    const contents = new Set();
    plan.rooms.forEach(({ kind, pieces }) => {
      for (const id of Object.keys(pieces)) {
        contents.add(id);
        if (kit?.models[id]?.glb) contents.add(kit.models[id].glb.label);
        if (!uses.has(id)) uses.set(id, {});
        const places = uses.get(id);
        const types = places[house] ??= [];
        if (!types.includes(kind)) types.push(kind);
      }
    });
    add('interiors', 'inside/' + house, name, [plan.year, names(house), setting, ...groups, ...contents].join(' '),
      { id: house, plan, groups, setting, grade: houses.get(house)?.grade, year: String(plan.year) });
  }
  if (!kit) return rows;
  const kinds = new Map();
  for (const [kind, entries] of Object.entries(kit.kinds)) for (const e of entries) {
    for (const id of [e.model, e.hotel?.model]) {
      if (!id) continue;
      if (!kinds.has(id)) kinds.set(id, new Set());
      kinds.get(id).add(kind);
    }
  }
  const models = Object.entries(kit.models).sort(([, a], [, b]) => Number(!!b.glb) - Number(!!a.glb));
  for (const [id, spec] of models) {
    const g = spec.glb;
    const year = g?.file.split('/')[0];
    const source = g ? sourceNames[g.source.split(':')[0]] ?? 'Other reference' : 'Procedural';
    const aliases = [...(kinds.get(id) ?? [])];
    const name = g?.label || label(g && aliases.length ? aliases[0] : id);
    const places = uses.get(id) ?? {};
    const context = Object.entries(places).map(([h, groups]) => [names(h), ...groups].join(' '));
    const materials = Object.values(spec.materials).map(m => m.material ?? m.wants);
    add('furniture', 'piece/' + id, name, [year, source, spec.family, g?.source, g?.credit, g?.file,
      ...materials, ...aliases, ...new Set(context)].join(' '), { id, spec, source, year, places,
      thumb: thumbnails.indexOf(id), family: spec.family, aliases });
  }
  const order = Object.keys(sections);
  return rows.sort((a, b) => order.indexOf(a.section) - order.indexOf(b.section));
}

// Only relate detailed pieces with a shared placement kind. A form like
// "cabinet" can include many unrelated objects (a radio, a desk, a safe).
export function otherCollections(rows, row) {
  return rows.filter(r => r.section === 'furniture' && r.year && r.year !== row.year &&
    r.aliases.some(k => row.aliases.includes(k))).sort((a, b) => a.year.localeCompare(b.year));
}

export function referenceUrl(source) {
  if (/^met:\d+$/.test(source)) return 'https://www.metmuseum.org/art/collection/search/' + source.slice(4);
  if (/^aic:\d+$/.test(source)) return 'https://www.artic.edu/artworks/' + source.slice(4);
  if (/^si:NMAH-[a-zA-Z0-9-]+$/.test(source)) return 'https://ids.si.edu/ids/deliveryService?id=' + source.slice(3) + '&max=1600';
  return null;
}

export function matches(rows, section, params, saved) {
  const words = normalize(params.get('q') ?? '').split(' ');
  const house = params.get('house'), room = params.get('room'), kit = params.get('kit');
  return rows.filter(r => {
    if (section === 'saved' ? !saved.has(r.path) : section !== 'library' && section !== r.section) return false;
    if (house && !r.places?.[house]) return false;
    if (room && !r.groups?.includes(room) && !(house ? r.places[house].includes(room) : Object.values(r.places ?? {}).some(a => a.includes(room)))) return false;
    if (kit && !(r.h?.kits.includes(kit) || r.k?.code === kit)) return false;
    for (const key of ['year', 'source', 'family', 'grade', 'setting']) {
      if (params.get(key) && r[key] !== params.get(key)) return false;
    }
    return words.every(w => r.search.includes(w));
  });
}

// T-4579 replaced the drawn Windsor. Keep bookmarks and local review lists usable
// without duplicating the museum chair in the catalog.
export function currentPath(path) {
  return path === 'piece/chair_windsor_gchair_d1835' ? 'piece/chair_windsor_gchair_aic78379' : path;
}

export function savedPaths(paths, byPath) {
  return new Set(paths.map(currentPath).filter(path => byPath.has(path)));
}
