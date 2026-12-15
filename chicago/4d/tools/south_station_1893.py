"""Illinois Central's Twelfth Street terminus. See downtown/SOUTH-STATION.md."""

from shapely.geometry import LineString, box


def south_station(land_box, water, road_bands):
    # Guide view 89 looks south. The office tower stands east of
    # the arch on Lake Park Place, with the railway on the lake side.
    e, n = 1248, -2063
    # Carry the representative lakefront pair on to the east of the shed.
    path = [[1301.67, -1317.94], [1303.5, -1960], [1303.5, -2350]]
    for area in (box(e-34, n-78, e+42, n+9), box(e-8, n-282, e+40, n-55),
                 box(e-29, n-243, e-10, n-94), LineString(path).buffer(5)):
        if not land_box.covers(area) or water.intersects(area) or road_bands.intersects(area):
            raise ValueError(f'Twelfth Street depot needs dry ground clear of streets at {area.bounds}')
    return dict(
        id='twelfth_street_station_1893', label='Illinois Central Station · Lake Park Place',
        e=e, n=n, path=path, frontage_m=64.6176, depth_m=54.2544, roof_m=47.8536,
        tower_m=68.58, shed_length_m=201.168, shed_width_m=42.672, tracks=8,
        confidence='reconstructed',
        source_ids=['rand_mcnally_1893_downtown_views', 'tribune_1893_twelfth_station',
                    'rm_1892_chicago_ne'],
        note='The first New Orleans limited left this shed on April 17, 1893. '
             'The brick offices and clock tower face Lake Park Place beside the main arch. '
             'Rand McNally describes eight tracks. The Tribune still expected office work '
             'into summer. The finished silhouette is an estimate and the clock face is left '
             'blank. The track layout, platforms and placement are reconstructed.')
