# Both Midways at walking height

These are visitor views for July 1 of each fair. The positions follow the modeled streets. The historical sources do not assign a camera to every shop, or establish which goods were out on a given morning.

## 1893 Midway Plaisance

| Stop | What to compare |
| --- | --- |
| [Street in Cairo](1893/CAIRO-DETAIL.md) | Compare the unequal drop of the two shades above shops 50 and 51. The vendor lettering appears in Full. |
| [Japanese Bazaar and East Indian Palace](1893/MIDWAY-BAZAARS.md) | Step to one side to see the depth of the Japanese display bays and the shaded Indian entrance. |
| [Turkish Village](1893/TURKISH-MIDWAY.md) | Look through the passage and into the stalls around the court. The cloth, roundels and transoms follow a photographed shop. |
| [Donegal and Irish Industries](1893/IRISH-MIDWAY.md) | Compare the striped booths in front of the Donegal towers with the stone arch of the other Irish concession. |
| [Hagenbeck’s Arena](1893/SHOWS-MIDWAY.md) | Look over the canopy at the boards and attic window. |

## 1933 Midway

| Stop | What to compare |
| --- | --- |
| [Streets of Paris](1933/PARIS.md) | Look across the café tables at the serving counter. The guide names the cafés. The assignment of each name to a frontage is tentative. |
| [Carter’s and the neighboring shows](1933/MIDWAY.md) | Compare the show entrance, signs, ticket windows and globe against the street photograph. |
| [Games and refreshment stands](1933/STALLS.md) | Walk the alleys between game counters. Compare the separate service windows at Edwards’ Rancho and Fisher’s Restaurant. |
| [Village market](1933/VILLAGE.md) | Look obliquely along the western row to see the arches, counters and textiles. The View Book is an illustration. |

## Repeating the checks

The two sets of seven camera positions in `tools/test_fair_entrance_views.cjs` use local east and north in metres, a compass bearing in degrees, then pitch in degrees above horizontal. Each camera uses the walker’s normal eye height. Each view must have dry, stable footing and at least three of nine central samples that both select the expected building and change color when the fair geometry is hidden.

Serve the published site directory on port 8000, then run from `chicago/4d` with Playwright and Chromium available.

```sh
SMOKE_VIEWPORT=mobile FAIR_SHOTS=/tmp/midway node tools/test_fair_entrance_views.cjs http://localhost:8000/4d/ --published --midways
SMOKE_VIEWPORT=desktop FAIR_SHOTS=/tmp/midway node tools/test_fair_entrance_views.cjs http://localhost:8000/4d/ --published --midways
```

The narrow view uses Light and the wide view uses Full. Review the saved images for obstructed openings, clipping, colors and legibility. The tests establish visibility and picking. They cannot establish a photographic match or the precise July 1 arrangement of signs, stock or equipment.
