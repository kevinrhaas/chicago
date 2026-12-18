// SPDX-License-Identifier: GPL-3.0-or-later
// The renderer indexes polygons, points and bridge axes separately.
export function fairSites(doc) {
  return [...doc.fair_districts.flatMap(d=>d.buildings),doc.fair_landmark,
    ...(doc.fair_basin?.sites ?? []),...(doc.lagoon_bridges ?? []),
    ...(doc.north_bridge ? [doc.north_bridge] : [])];
}

export function planParts(site) {
  if (site.parts || site.footprints) return site.parts ?? site.footprints;
  if (site.ends_m || site.axis) return [{pts:site.ends_m ?? site.axis}];
  const {e,n,radius_m:r}=site;
  return [{pts:[[e-r,n-r],[e+r,n+r]]}];
}

// Keep actual plates, external sources and research gaps distinct.
// A single scan may depict many buildings. Key annotations by site and view.
export function register(doc,library) {
  const rows=[];
  for (const site of fairSites(doc)) {
    const pictures=library.by_structure[site.id] ?? [];
    const pages=library.fairReferences?.[site.id] ?? [];
    for (const picture of pictures) rows.push({site,picture,kind:'plate'});
    for (const picture of pages) rows.push({site,picture,kind:'external'});
    if (!pictures.length && !pages.length) {
      rows.push({site,picture:{id:'overview',title:'No linked view'},kind:'gap'});
    }
  }
  return rows.sort((a,b)=>a.site.label.localeCompare(b.site.label));
}

export function keyFor({site,picture}) {
  return site.id+'/'+picture.id;
}
