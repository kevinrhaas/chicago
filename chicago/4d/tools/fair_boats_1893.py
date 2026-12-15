"""Register the guide's inland water service against the updated channels."""
from shapely.affinity import rotate, translate
from shapely.geometry import LineString, Point, box, shape
from shapely.ops import unary_union


def compile_boats(plan, doc, water):
    wet = unary_union([shape(f['geometry']) for f in water['features']])
    # Existing cafe landing and moored craft, then the full bridge approaches
    # and the basin monuments, keeping a margin around their active jets.
    occupied = [Point(4490, -11053).buffer(42)]
    occupied.extend(LineString(b['axis']).buffer(b['width_m']/2+5) for b in doc['fair_crossings'])
    occupied.extend(Point(s['e'],s['n']).buffer(s['radius_m']+11) for s in doc['fair_basin']['sites'])
    sites = []
    for source in plan['sites']:
        site = dict(source)
        e, n = site['e'], site['n']
        landing = site.get('landing')
        if site['kind'] not in ('launch', 'gondola'):
            raise ValueError('Unrecognized inland craft')
        launch = site['kind'] == 'launch'
        length, width = (14.8, 3.07) if launch else (10.8, 1.44)
        # Local north is the bow. Reserve water for the wake as well as the hull.
        extent = width/2 + (1.85 if landing else 4.2)
        local = box(-extent, -length/2-(1 if landing else 6), extent, length/2+1)
        envelope = translate(rotate(local, -site['heading'], origin=(0,0)), e, n)
        if landing:
            head, slope = landing['head_e'], landing['slope_e']
            if not (launch and site['heading']==0 and head<slope<e-5.2):
                raise ValueError('Invalid east-facing boarding approach')
            if box(head,n-1,head+.3,n+1).intersects(wet):
                raise ValueError('Boarding approach must start on dry ground')
            envelope = envelope.union(box(e-5.2,n-9,e-2.2,n+9))
        if not wet.covers(envelope):
            raise ValueError('Boat, wake or float leaves the water at '+site['id'])
        if landing:
            envelope = envelope.union(box(head,n-5.4,e-5.2,n+5.4))
        if any(envelope.intersects(area) for area in occupied):
            raise ValueError('Obstructed boat or berth at '+site['id'])
        occupied.append(envelope)
        site.update(confidence='reconstructed',source_ids=plan['source_ids'],
                    note=(site.pop('reading','')+' '+plan['note']).strip(),length_m=length,width_m=width)
        sites.append(site)
    return sites
