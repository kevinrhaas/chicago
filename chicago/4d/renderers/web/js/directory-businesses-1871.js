const directions = { n: 'north', s: 'south', e: 'east', w: 'west' };

/** Keep the directional and street name together: West Lake is a different address from Lake. */
export function directorySearchTerms(query) {
  const expanded = query.replace(/\b([nsew])\.?(?=\s+[a-z]{2,}\b)/g, (initial, letter) => directions[letter]);
  return expanded.match(/(?:\b\d+\s+)?(?:north|south|east|west)\s+[a-z]+|\b\d+\s+[a-z]+|\S+/g) ?? [];
}

/** One destination per cited address. The directory never supplies a walk target itself. */
export function directoryBusinesses(directory, catalog, people, rendered, evidence) {
  const faces = new Map((directory?.faces ?? []).map(f => [f.id, f]));
  const firms = new Map((directory?.firms ?? []).map(f => [f.id, f]));
  for (const f of catalog?.firms ?? []) firms.set(f.id, { ...firms.get(f.id), ...f });
  return [...firms.values()].map(f => {
    const placement = evidence?.placements?.[f.id];
    const disputed = placement?.grade === 'attested_address' || f.location_status === 'unlocated';
    const modeled = f.research?.modeled_structure_id;
    const front = disputed || modeled ? null : rendered?.get(f.id);
    const face = disputed ? null : faces.get(f.face);
    let pin = front;
    if (!modeled && !pin && face && Number.isFinite(f.along)) {
      const dx = face.b[0] - face.a[0], dy = face.b[1] - face.a[1];
      const length = Math.hypot(dx, dy);
      const along = face.cross_half_m[0] + f.along * (length - face.cross_half_m[0] - face.cross_half_m[1]);
      const side = { n: [0, 1], s: [0, -1], w: [-1, 0], e: [1, 0] }[face.side];
      if (length > 0 && side) pin = { e: face.a[0] + dx * along / length + side[0] * face.half_m,
        n: face.a[1] + dy * along / length + side[1] * face.half_m };
    }
    const associates = people?.firms?.[f.id] ?? [];
    const position = modeled ? 'Modeled stable on the documented block; exact lot unresolved' : front ? 'Inferred location on a reconstructed storefront' : face ? 'Inferred block face; storefront unresolved' : 'Location unresolved';
    return { kind: 'business', group: 'businesses', id: f.id, label: f.name,
      directory: f, associates, placement, mapE: pin?.e, mapN: pin?.n, presence: 'attested', position: modeled ? 'reconstructed' : front || face ? 'inferred' : null,
      roleId: front?.roleId, e: front?.e, n: front?.n,
      sub: [f.trade, f.address, f.floor === 'upstairs' && 'Upstairs office', 'Documented listing', placement?.label, position].filter(Boolean).join(' · '),
      address: f.address ? { text: f.address, number: f.number ?? f.numbers?.[0], street: f.street ?? f.address.replace(/^\d+\s*/, '') } : null,
      owner: associates.map(p => p.name).join(', ') || null, limit: front ? null : 'Open directory record',
      search: [f.name, f.trade, f.address, f.floor, f.research?.attributes?.modeled_premises?.value, ...(f.aliases ?? []), ...associates.map(p => p.name)].filter(Boolean).join(' ') };
  });
}

export function directoryRecord(row) {
  const f = row.directory, source = f.source_id ?? 'edwards_chicago_directory_1871';
  const book = 'https://archive.org/details/edwardsannualdir141871chic';
  const scans = new Map();
  for (const l of f.listings ?? []) {
    if (Number.isInteger(l.scan_image)) scans.set(l.scan_image, {source_id: source,
      citation: "Edwards’ 1871 Chicago City Directory · printed p. " + l.page,
      url: book + '/page/n' + l.scan_image + '/mode/1up'});
  }
  const citations = scans.size ? [...scans.values()] : [{source_id: source, citation: "Edwards’ 1871 Chicago City Directory", url: book}];
  citations.push(...(f.research?.citations ?? []));
  return { id: 'business_1871_' + f.id, businessPeople: row.associates, sidecar: {
    name: f.name, change_note: row.sub,
    placement: { symbolic_location: f.address, position_confidence: row.position, position_note: row.sub },
    attributes: { ...f.research?.attributes, ...(f.name_note ? { name_reading: { value: f.name, confidence: 'attested', sources: [source],
      note: f.name_note } } : {}), ...(row.placement ? { placement_evidence: { value: row.placement.label,
      confidence: 'inferred', sources: row.placement.sources, note: row.placement.note } } : {}), listing: { value: [f.trade, f.address].filter(Boolean).join(' · '), confidence: 'attested', sources: [source],
      note: (f.listings ?? []).map(l => [l.section, l.page && 'printed p. ' + l.page, l.line && 'OCR line ' + l.line, l.text].filter(Boolean).join(' · ')).join('\n') } },
    citations } };
}
