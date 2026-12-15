"""Indiana Avenue between East 18th and Cullerton on July 1, 1933."""


def indiana_buildings():
    # Compare Sanborn 3/27 (1911) and its June 1950 correction. Use the
    # stable east alley and Cullerton lot corner of indiana_1935, rather
    # than the Indiana kerb, as Indiana widens from 66 to 100 ft. The
    # 1927–30 buildings line up with the new setback on the corrected sheet.
    # x is metres west from the alley and y is metres north from Cullerton.
    def xy(x, y):
        return [round(1333.39-x-.011*y, 5), round(-3462.6+y-.0107*x, 5)]

    def block(w, s, e, n, feet, wall):
        return dict(pts=[xy(w,n), xy(w,s), xy(e,s), xy(e,n)],
                    height_m=round(feet*.3048, 2), style="flat", wall=wall, roof="#544f4a")

    def site(key, label, note, *parts):
        return dict(id=key+"_1933", label=label, note=note, confidence="reconstructed",
                    source_ids=["sanborn_1911_chicago_v3_sheet_27", "sanborn_1950_chicago_v3_sheet_27"],
                    parts=list(parts))

    # A, B, C and D on the corrected plan. In 1911 the two central
    # rooms were both a single level. The press room behind A remains low.
    bank = site("western_bank_note", "Western Bank Note & Engraving · Indiana and Cullerton",
                "The engraving works occupied the corner by 1911. A high block on Cullerton "
                "sheltered the low press room with wire-glass roof lights. The corrected plan "
                "dates the raised middle range to 1905–1920 and the north wing to 1926. "
                "The roof lights, colours and street elevations are estimates.",
                block(122.25, 0, 74.15, 16.1, 66, "#b28365"),
                block(122.25, 16.1, 74.15, 40.8, 16, "#a6755c"),
                block(122.25, 40.8, 74.15, 57.7, 40, "#a6755c"),
                block(122.25, 57.7, 74.15, 69.5, 48, "#b98970"))

    service = site("indiana_service", "1917–1921 South Indiana Avenue · motor service building",
                   "A four-storey building of 1930 replaced houses on Indiana Avenue. "
                   "The corrected plan shows a concrete frame, brick curtain walls, a long "
                   "wire-glass roof light and an elevated tank. The auto repair use comes "
                   "from that later plan. The July tenant and window pattern are uncertain.",
                   block(43.9, 41.6, .1, 62.8, 52, "#a87554"))

    lofts = site("indiana_lofts", "1801–1809 South Indiana Avenue · lofts and corner shops",
                 "The shops and lofts replaced the earlier houses in 1927–28. "
                 "The 1929 wing reaches the alley along the south edge of the site. "
                 "The plan records a reinforced concrete frame and brick walls. "
                 "Entrance details, uses in July and colours are uncertain.",
                 block(43.9, 212.37, 23.3, 244.57, 40, "#b59472"),
                 block(23.3, 212.37, .1, 218.87, 49, "#a67a54"))

    # Three separate masonry fronts on 18th. The continuous block remains
    # in both surveys, with a changed use at 213 on the later plan.
    flats = site("e18th_flats", "213–217 East 18th Street · flats",
                 "Three brick fronts at the alley appear on the 1911 sheet and again "
                 "on its later correction. The west building extends farther back. "
                 "The later sheet shows a shop there. Its conversion date, floor heights "
                 "and window pattern are unknown.",
                 block(19.7, 225.77, 13.25, 244.57, 38, "#a7634e"),
                 block(13.25, 229.97, 6.8, 244.57, 38, "#9a5943"),
                 block(6.8, 229.97, .1, 244.57, 38, "#a7634e"))
    bank["source_ids"] += ["loc_chicago_white_pages_1932_m_z", "loc_chicago_white_pages_1933_09_lyngd_z"]
    bank["note"] += " Both the 1932 and September 1933 directories list the firm at 118 East Cullerton, CALumet 1712."
    return [bank, service, lofts, flats]
