# SPDX-License-Identifier: GPL-3.0-or-later
"""July forms where carrying the complete Prairie kit back would date the scene wrong.

The 1904 ID registers a site. Only the earlier house gets an 1893 context ID.
See docs/RESEARCH/worlds-fairs/1893/PRAIRIE-EARLIER-FRONTS.md.
"""

ATLAS = 'greeley_carlson_1891_92_volume_1'
DIRECTORIES = ['chicago_blue_book_1893', 'chicago_blue_book_1894']
SOUTH = 'chicagology_prairie_2000_2100_address_files'

# The exhibition-year register holds 1919, 2013 and 2126 out of the model
# loans. Keep those decisions, even where both directories give one name.
EARLIER = {
    1613: 'house_1613_prairie',
    1615: 'house_1615_prairie',
    1702: 'glessner_lee_house_1700_prairie',
    1919: 'marshall_field_jr_house_1919_prairie',
    2013: 'reid_house_2013_prairie',
    2126: 'robbins_house_2126_prairie',
}

# (depth, width) around the later frontage centre in metres. 1702 lies over
# two later plots. Register to the seam of the two townhouses instead.
RESIZE = {
    1702: (23, 17), 1919: (16.5, 7.4), 2003: (17.5, 6.6),
    2013: (14.5, 7.5), 2120: (14, 8.5), 2126: (9.5, 9.5),
}


def earlier_outline(number, bounds):
    x0, y0, x1, y1 = bounds
    if number in RESIZE:
        depth, width = RESIZE[number]
        center = (y0 + y1) / 2
        if number == 1702:
            center = y0
            x1 -= 1.2
        x0, y0, y1 = x1 - depth, center - width/2, center + width/2
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


def earlier_front(number, attrs):
    """Return July-specific changes to a kit front, evidence and sources."""
    sources = [ATLAS]
    if number == 1600:
        note = 'Three levels on the corner in the earlier atlas. The later kit has two.'
        changes = dict(storeys=attrs['storey_heights_m'] + [3.3],
                       bays=attrs['front_bays'], door=1.8)
    elif number in (1613, 1615):
        note = ('East lot 7 has a two-storey brick pair in 1891–92. The street numbers '
                'and mirror-image doors follow the later four-storey pair.')
        bays = attrs['front_bays']
        changes = dict(storeys=attrs['storey_heights_m'][:2], bays=bays,
                       door=bays[0 if number == 1613 else -1])
    elif number == 1619:
        note = 'Three brick levels on east lot 12. The later fourth floor and bow are omitted.'
        changes = dict(storeys=attrs['storey_heights_m'][:3], wall='brick',
                       bays=[1.9, 4.3, 6.6], door=1.9)
    elif number == 1637:
        note = ('East lots 7 and 8 have a two-storey brick house with a projecting south '
                'section. The date of the remodeling shown in the engraving is uncertain.')
        sources.append('glessner_blog_1637_spalding_remodel_engraving')
        changes = dict(bays=attrs['front_bays'], door=6.71, projections=[
            dict(kind='swell', points=[[.7,0],[1.4,.94],[2.7,1.2],[4,.94],[4.7,0]], sill=0),
            dict(kind='wing', points=[[8.3,0],[8.3,1],[13.1,1],[13.1,0]], sill=0)])
    elif number == 1702:
        note = ('One large residence on west lot 2 before the two Glessner townhouses '
                'of 1901. The remodeled house is shown with a mansard and a tower at the right.')
        sources += DIRECTORIES + ['rand_mcnally_1893_views_prairie_west_1702_1812']
        changes = dict(wall='brick_with_stone_front', storeys=[4.2, 3.7], base=1.6,
                       roof='mansard', pitch=10, bays=[2.4, 5.2, 8, 10.8, 14.75],
                       door=10.8, fence=True, veranda=[1.23, 3.8, 6.6, 11.97],
                       projections=[dict(kind='tower', sill=0, points=[
                           [12.65,0],[13.15,1.35],[14,1.9],[15.5,1.9],[16.35,1.35],[16.85,0]])])
    elif number == 1815:
        note = ('The 1893 view guides the raised entrance on the original front. '
                'The later entrance stands in the addition of 1902.')
        sources.append('rand_mcnally_1893_views_prairie_east_1701_1815')
        changes = dict(bays=[2.02, 5.07, 7.87], door=2.02, veranda=[.77, 3.27],
                       gable_center=2.45)
    elif number == 1919:
        note = ('The 1893 view shows a narrow front with a high gable and an arched '
                'entrance on the right. The substantial addition dates to 1902.')
        sources += DIRECTORIES + ['hmdb_prairie_heritage_preserved',
                                  'rand_mcnally_1893_views_prairie_east_1823_1945']
        changes = dict(bays=[2.55, 5.75], door=5.75, arch=True, fence=True, roof='mansard',
                       gable_center=2.55, wall='brick', stone_bands=True)
    elif number == 2003:
        note = ('The earlier atlas shows one two-storey brick house beyond 2001. '
                'The later attached pair and its curved fronts are omitted.')
        sources.append(SOUTH)
        changes = dict(storeys=attrs['storey_heights_m'][:2], door=1.35,
                       bays=[1.35, 3.4, 5.35])
    elif number == 2013:
        note = ('The atlas shows a short three-storey brick front beside 2011. '
                'The replacement Reid house dates to 1894.')
        sources += DIRECTORIES + [SOUTH, 'nrhp_2003_reid_house_nomination']
        changes = dict(wall='brick', storeys=[3.8, 3.5, 3.25], base=1.4,
                       bays=[1.3, 3.75, 6.2], door=1.3)
    elif number == 2120:
        note = ('The compact two-storey house in the early atlas has a south bay. '
                'An undated photograph suggests the portico and paired upper windows.')
        sources.append('chicagology_2120_gorton_photo')
        changes = dict(bays=[1.45, 3.58, 4.92, 7.05], door=4.25,
                       veranda=[3.13, 5.37], projections=[dict(kind='side', sill=0,
                           points=[[6.8,0],[7.65,.98],[9.35,.98],[10.2,0]])])
    elif number == 2126:
        note = ('A shallow three-storey masonry house stands on the earlier map. '
                'The Robbins house dates to 1904.')
        sources += DIRECTORIES + [SOUTH, 'hmdb_prairie_lost_houses_2000_2100']
        changes = dict(wall='brick_with_stone_front', roof='hip', pitch=28,
                       base=1.4, storeys=[3.9, 3.6, 3.25], door=7.75,
                       bays=[1.75, 4.75, 7.75])
    else:
        return {}, '', []
    return changes, note, sources
