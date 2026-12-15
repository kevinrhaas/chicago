"""Project reviewed earlier exteriors in the common Chicago local frame."""
from datetime import date
from math import radians, tan
import structure_registry

from shapely.affinity import rotate, translate
from shapely.geometry import Polygon, box
from shapely.ops import unary_union
from structure_history import DATA, evidence_for, read, supports_reuse
from prairie_fronts_1933 import front, walk_end


def _source(key, data):
    for year in ('1904', '1871'):
        path = data/'sidecars'/year/(key+'.json')
        if path.is_file():
            return year, read(path)
    raise ValueError(f'No source geometry for {key}')


def reserve_geometry(row, data=DATA):
    """Reserve the whole modeled house, keeping the front block for its facade."""
    _, sidecar = _source(row['id'], data)
    attrs = sidecar['attributes']
    parts = [Polygon(sidecar['footprint']['polygon'])]
    # K01 uses u0,u1,v0,v1. District drafts use u0,v0,u1,v1.
    for wing in attrs.get('rear_wings', {}).get('value', []):
        u0, u1, v0, v1 = wing['rect']
        parts.append(box(u0, v0, u1, v1))
    for part in attrs.get('draft_plan', {}).get('value', {}).get('parts', []):
        parts.append(box(*part['rect']))
    local = unary_union(parts)
    return translate(rotate(local, -row['rotation_deg'], origin=(0, 0)), row['e'], row['n'])


def street_label(key, name):
    # Source titles also include modeling notes and ticket numbers.
    if key.endswith('_coach_house') and key != 'marshall_field_house_1905_prairie_coach_house':
        number = next(part for part in key.split('_') if part.isdecimal())
        avenue = 'Indiana' if '_indiana_' in key else 'Calumet' if '_calumet_' in key else 'Prairie'
        return f'{number} {avenue} Avenue · rear carriage building'
    address, _, description = name.partition(' — ')
    short = {
        'coleman_ames_house_1811_prairie': 'Miner T. Ames (Coleman) house',
        'sears_meeker_house_1815_prairie': 'Sears–Meeker house',
        'wheeler_kohn_house_2018_calumet': 'Wheeler–Kohn house',
        'kimball_house_1801_prairie': 'W. W. Kimball house',
        'marshall_field_house_1905_prairie_coach_house': 'Marshall Field’s stable',
        'robbins_house_2126_prairie': 'Robbins house',
        'house_1625_prairie': 'Hugh J. McBirney house',
    }.get(key, description.split(',')[0].split(' (')[0].removeprefix('the '))
    return f'{address} — {short}' if short else address


def earlier_buildings(data=DATA):
    scene = read(data/'scenes/1933.json')
    day = date.fromisoformat(scene['target_date'])
    bounds = read(data/'terrain/epochs'/scene['terrain_epoch']/'terrain_spec.json')['grid']
    land = box(bounds['e_min_m'], bounds['n_min_m'], bounds['e_max_m'], bounds['n_max_m'])
    # A review can bridge the end of a survey, never an actual phase end,
    # recorded loss, conflicting version, missing asset or damaged site.
    registry = structure_registry.build_registry(data.parent)
    candidates = {(p["id"], p["phase"], p["asset"]): p
                  for p in structure_registry.select(registry, day) if p["asset_registered"]}
    rows = []
    for key, ruling in evidence_for(day, data).items():
        if key in scene['structure_ids'] or not supports_reuse(ruling, day):
            continue
        year, sidecar = _source(key, data)
        p = sidecar['placement']
        e, n, angle = p['local_e'], p['local_n'], p['rotation_deg']
        # Small overlaps including projecting trim at shared walls in the 1904 registration.
        n += {"house_1708_prairie": -.01, "house_2001_prairie": .13, "mayer_house_2009_prairie": .06, "stone_house_2035_prairie": -.02}.get(key, 0)
        footprint = sidecar['footprint']
        local = Polygon(footprint['polygon'])
        outline = translate(rotate(local, -angle, origin=(0, 0)), e, n)
        if not land.covers(outline):
            continue
        phase = candidates.get((key, sidecar['phase'], sidecar['asset']))
        if not phase or year not in phase['selected_scenes'] or phase['reason'] not in (None, 'after_phase'):
            raise ValueError(f"Check shared phase and source model for {key}")
        attrs = {k: v['value'] for k, v in sidecar['attributes'].items() if 'value' in v}
        height = sum(attrs.get('storey_heights_m', [])) or 3.6*attrs['stories']
        height += attrs.get('principal_floor_m', 0)
        width = min(local.bounds[i+2]-local.bounds[i] for i in (0, 1))
        rise = min(height*.5, width/2*tan(radians(attrs.get('roof_pitch_deg', 0))))
        construction = attrs.get('construction', '')
        color = '#c0af95' if 'stone' in construction else '#9b6750'
        ids = sorted(set(ruling['sources']+footprint.get('sources', [])+p.get('position_sources', [])))
        row = {
            'id': key, 'label': street_label(key, sidecar['name']), 'source_ids': ids,
            'note': ruling['note']+f' The {year} model supplies the exterior. Later alterations and finishes are uncertain.',
            'phase': sidecar['phase'], 'asset': sidecar['asset'],
            'e': e, 'n': n, 'rotation_deg': angle, 'height_m': round(height, 2),
            'roof_m': round(rise, 2), 'color': color,
            'pts': [[round(x, 3), round(y, 3)] for x, y in list(outline.exterior.coords)[:-1]],
        }
        if sidecar.get('asset_lods'):
            row['asset_lods'] = sidecar['asset_lods']
        flags = []
        row["front"] = front(sidecar, data.parent/"assets", flags)
        flight = row["front"][7]
        center = sum(flight[:2])/2 if flight else local.centroid.y
        walk = walk_end(flags, row["front"][2], center)
        if walk:
            row["walk"] = walk
        rows.append(row)
    return rows
