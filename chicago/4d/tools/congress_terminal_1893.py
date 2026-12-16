"""Place the June 1892 South Side terminal in the registered Congress block."""

from shapely.geometry import box


def congress_terminal(land_box, water, road_bands):
    # Rand McNally NE, Zoomify 6-10-42, row 98. Transfer the relative
    # position between State (154) and Wabash (250) onto the two street nodes.
    fraction = (198 - 154) / (250 - 154)
    east = round(838.39 + fraction * (984.27 - 838.39), 2)
    north = round(-1234.21 + fraction * (-1237.54 + 1234.21) - 10.5, 2)
    # About 110 pixels separate Congress and Harrison. Leave both rights of way open.
    length = 132
    platform = 108
    envelope = box(east - 17, north - length, east + 21, north + 1)
    if not land_box.covers(envelope) or water.intersects(envelope) or road_bands.intersects(envelope):
        raise ValueError('The Congress terminal requires dry ground south of the Congress street band')
    return dict(
        id='congress_alley_elevated_terminal', label='Congress Street · Alley Elevated',
        e=east, n=north, length_m=length, platform_m=platform, floor_m=6.48,
        # South Side roster, lower end of the 46–48 ft coach range.
        train=dict(coaches=3, coach_length_m=14.02, coach_width_m=2.64, coach_height_m=3.81),
        confidence='reconstructed',
        source_ids=['rm_1892_chicago_ne', 'rand_mcnally_1893_alley_elevated',
                    'tribune_1892_congress_terminal', 'chicago_l_congress_terminal',
                    'chicago_l_south_side_wood'],
        note='Five cents bought a ride from Congress Street to the fair in Jackson Park. '
             'The 1892 Tribune describes the climb past the ticket window and up to the platform. '
             'A Baldwin steam engine and wooden coaches illustrate an arrival. Train length, colours, '
             'stairs, shop fronts, signs and station dimensions are inferred. The opening dates of '
             'the extra fair platform and the station house over the street remain uncertain.')
