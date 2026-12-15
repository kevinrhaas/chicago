# Five views along the Midway Plaisance

The following comparisons use the modeled July 1, 1893 street. The photographs show the fair during the season. None of them establishes the exact July 1 arrangement of signs, flags or shutters. Existing lot outlines and the two branches of the Midway are the starting points. Measurements on the images are approximate pixels from the upper left.

## Visitor positions

Coordinates are local metres. Bearings run clockwise from north. Pitch is in degrees above horizontal. These walking positions show individual details from the public side. They do not reproduce calibrated historical cameras.

| Subject | Pick | East | North | Bearing | Pitch |
| --- | --- | ---: | ---: | ---: | ---: |
| North loading shelter | ferris_wheel | 3202.36 | −11084 | 180 | 17 |
| North ticket sash | ferris_wheel | 3206.99 | −11087.2 | 180 | 5 |
| South shelter and steelwork | ferris_wheel | 3198.02 | −11139.84 | 8 | 17 |
| Lapland Village | midway_11 | 2862.64 | −11125.4 | 180 | 12 |
| International Dress and Costume Exhibit | midway_30 | 4108.92 | −11069.7 | 0 | 10 |

## The two wheel shelters

The [street photograph](https://chicagology.com/wp-content/themes/revolution-20/columbian2/ferriswheelgroundview.jpg) measures 1383 × 1932. Inspect the apron in the first 730 pixels across, from y 1110 to 1510. A wide central panel with a small oval sits between narrow, splayed ribs. At each end a second fan descends toward a pier. The open diagonal work of the nearest tower leg shows against the sky higher up.

The central span in the model rises to 7.38 m. The oval is 0.574 m across. Its contents are illegible. Full uses paired chords and an open web on the outer legs, with 56 diagonal members per leg. Light uses solid supports. The lower entrance is hidden by a temporary screen, so the two sheltered approaches, timber counters and brass grille profiles are interpretations. The sash sits about 0.59 m behind the counter edge. See [the wheel survey](FERRIS-WHEEL.md) for the unchanged boarding levels, wheel lettering and motion.

## The village gate

In [Official Views, plate 111](https://www.gutenberg.org/files/22847/22847-h/images/111.jpg), inspect x 1410–3030, y 890–2380 of the 4591 × 3627 scan. The hanging globe overlaps the opening. Its apparent diameter is a little under half the apparent width of the passage. Foreshortening matters because the globe hangs in front of the wall. In the model it measures 1.386 m against the 3.38 m clear opening. Its lower edge is 2.287 m above the site floor. The arm, surface bands and attachment height are estimates.

The photograph supports the round-headed lower sashes, urns, year on the curved board, repeated 25 numerals and the words WELCOME TO LAPLAND. The longer notices appear in Full. EXIT is visible inside the entrance. Its position on the right wall is inferred. The closed timber doors on the rear hall are also inferred. The painting above the gate has been left out of this architectural study.

## The dress exhibit

In the 4641 × 3673 scan of [Official Views, plate 92](https://www.gutenberg.org/files/22847/22847-h/images/092.jpg), take the 1220 × 442 crop beginning at (2080, 2000). The four visible arches have crowns near x 225, 450, 880 and 1080 in this crop. Between the middle pair, a short curve appears just left of the projecting picture. The framed image is about 160 pixels wide against about 190 pixels for the nearest opening. The modeled frame measures 1.484 m against a clear arch width of 1.9 m.

The model retains four public passages. A narrow central bay behind the picture has an inferred counter because foreground stalls hide the lower part. The oblique view cannot fix the exact pier spacing. The picture's rays are indicated in Full. The subject is unresolved. The striped awnings, shaded triple sashes, balcony panels, patterned outer walls, small standards and two taller masts follow the photograph. The model uses plain fabric because the flag designs and colors are uncertain. The foreground cider stand has no registered position in this lot.

## The eastern booths

The [Newberry entrance slide, 8739](https://commons.wikimedia.org/wiki/File:World%27s_Columbian_Exposition_lantern_slides,_Entrance_at_60th_Street_(NBY_8739).jpg) measures 3600 × 3412. Look at the booth in x 620–1720, y 1870–2570. Three dark lights occupy the long face. At the end one dark opening sits between two pale panels. Posts widen into the ledge and eaves. The booth top has a shallow hip beneath a small raised vent.

This arrangement is repeated on the twelve existing east approach booths. The opposite faces, shutter positions, colors, reveal depths and use of a common pattern across the two approaches are estimates.

## Repeat the checks

Run from the 4D directory.

```sh
node tools/test_plaisance_views_1893.mjs
node tools/test_midway_fronts_1893.mjs
node tools/test_ferris_wheel_1893.mjs
node tools/test_fair_districts.mjs
```

The first test checks the entrances, central display, window recesses, stationary shelters and booth pattern in both detail settings. It walks each public arch and the Lapland gate in both directions. The remaining tests check lot containment, the moving cars, access to all platforms and the surrounding fair paths.
