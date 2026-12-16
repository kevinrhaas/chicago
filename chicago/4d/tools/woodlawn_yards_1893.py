"""Rear buildings read separately from the dwelling and address survey."""
import csv

from woodlawn_lots_1893 import SURVEY

# Axis pixels on 710-pixel reductions of the Sanborn sheets.
AXES = {
    8: dict(kimbark=35, monroe=363, madison=694),
    9: dict(madison=82, washington=361),
    30: dict(sheridan=356, oglesby=684),
    31: dict(oglesby=30, madison=374),
    44: dict(sheridan=40, oglesby=363),
    58: dict(sheridan=66, oglesby=395),
}


def rear_lots(grid):
    with (SURVEY/'rear_lots.csv').open(encoding='utf-8', newline='') as f:
        for row in csv.DictReader(f):
            sheet, x0, x1, y0, y1 = (int(row[k]) for k in ('sheet','x0','x1','y0','y1'))
            avenue = row['avenue']
            route = avenue + ('_north' if sheet < 10 else '_south')
            x, y = (x0+x1)/2, (y0+y1)/2
            across = x - AXES[sheet][avenue]
            if (across > 0) != (row['side']=='E') or x1 <= x0 or y1 <= y0:
                raise ValueError(row)
            # Follow the cross-street fits of NORTH-LOTS and SOUTH-LOTS.
            scale = 15.24*3447/(186*710)
            if sheet < 10:
                scale = 15.24*1989/((105.5 if sheet==9 else 107)*710)
                cross = '57th_st' if y < 545 else '59th_st'
                origin = 35 if y < 545 else 1046
            elif sheet in (30,31):
                cross, origin = '62nd_st_west', 537 if sheet == 30 else 534
            elif sheet == 44:
                cross, origin = '64th_st_west',531
            else:
                cross, origin = '66th_st_west',542
            unit, along = scale, (origin-y)*scale
            if sheet == 9:
                unit = (196.5/1433 if y < 545 else 136/1053)*1989/710
                along = (24-y)*unit if y < 545 else 53+(933-y)*unit
            angle, position = grid.site(dict(route=route, side=row['side'], cross=cross,
                                             along_m=along, number=f'sheet {sheet}, y={y}'))
            e,n = position(abs(across)*scale)
            width, depth = round((y1-y0)*unit-.16,2), round((x1-x0)*scale-.16,2)
            yield [e,n,round((angle+180)%360,4),width,depth,float(row['levels']),
                   row['kind'],sheet,grid.names[route]]


def service_lanes(grid):
    # On sheets 30 and 44 the lanes run between the two rows of outbuildings.
    # Fit the openings between the axes surveyed on the fair plan. Stop at
    # 62nd where the hotel and coal parcels break the alignment.
    for north, south in [('61st_st_west','62nd_st_west'), ('63rd_st','64th_st_west'),
                         ('64th_st_west','65th_st_west')]:
        yield [tuple(round((u+v)/2,3) for u,v in zip(grid.knot('sheridan_south',cross),
                                                      grid.knot('oglesby_south',cross)))
               for cross in (north,south)]
