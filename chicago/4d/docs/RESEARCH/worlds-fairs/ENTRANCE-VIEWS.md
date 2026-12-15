# Views from the two fair walks

## July 1, 1893

The [walk register](1893/ENTRANCE-WALKS.md) gives the standing points nearest the buildings. To see more of the elevation, the cameras stand farther back on the same approach axes.

* From the east at [California](1893/STATE-ENTRANCES.md), follow the curve of the name across the three arches. At Indiana look up past the pointed stair posts toward the framed panel beneath the arch.
* Compare [Venezuela, Brazil and Guatemala](1893/POND-ENTRANCES.md) from the south, west and north respectively. Look at the thickness of the entrance surround and the step where it meets the ground. The exposed stair is walkable. The door stays shut.

## July 1, 1933

* The [House of Tomorrow](1933/HOUSE-OF-TOMORROW.md) has blinds behind glass and a smaller glazed solarium on top. From the terrace look through the framing to the service mast.
* At [Florida](1933/HOME-PLANNING-DETAIL.md) look through the tall bay to the balcony. Compare the material samples at Johns-Manville with the nursery exhibit at the glass pavilion and the displays in Home Planning Hall.
* On the [other nine home fronts and Cypress Lodge](1933/GUIDE-HOME-DETAIL.md), compare grouped windows, curtains and interior fittings. Follow the paired borders toward the door at Common Brick. The rows of windows and the front garden are visible in the photograph on page 72 of the guide.

## Repeat the views

After a local publish, serve the repository’s `site/` directory on port 8000 and run from `chicago/4d` with Playwright and Chromium.

```sh
for size in mobile desktop; do
  SMOKE_VIEWPORT=$size FAIR_SHOTS=/tmp/entrances \
    node tools/test_fair_entrance_views.cjs http://localhost:8000/4d/ --published
done
```

Append `1893`, `1933` or individual building IDs to select views. The script records local east, north, bearing and pitch. It checks ground contact and visitor eye height, tries nine picks around the center of each image and compares those pixels with a second draw that hides the building geometry. At least three samples must both identify the intended building and change when hidden. The saved images still need visual comparison against the sources linked above. The check cannot certify a historical resemblance or establish that a house was open for tours.
