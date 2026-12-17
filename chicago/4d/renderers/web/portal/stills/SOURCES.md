# Launch page stills (T-3798)

The year tiles and the full-screen backdrop on the launch page (`/4d/`). The four stills below are WebP
derivatives (1600 px wide and an 800 px copy) of poster frames from the public site's films,
`site/media/films/`: renders of this project's own published scenes, so they carry no outside
rights and are not shown as evidence about the scene.

| still | poster it was cut from | what it shows |
|---|---|---|
| `1835.webp`, `1835-800.webp` | `site/media/films/1835-forks-fly.jpg` | the 1835 scene, flying over the forks of the river |
| `1904.webp`, `1904-800.webp` | `site/media/films/1904-dusk.jpg` | the 1904 scene on Prairie Avenue at dusk |
| `1812.webp`, `1812-800.webp` | `site/media/films/1812-dawn.jpg` | the 1812 scene at dawn |
| `1871.webp`, `1871-800.webp` | `site/media/films/1871-fire-night.jpg` | the 1871 scene, the fire at night |

The two fair previews (Kevin, 2026-12-17: update the 1893 and 1933 cards) are frames of this project's own
renders, filmed on 2026-12-17 for the trailer at detail Full (chicago-evidence, `trailer-1217/`):

| still | take it was cut from | what it shows |
|---|---|---|
| `1893.webp`, `1893-800.webp` | `trailer-1217/takes/1893-fair-sweep.mp4`, 60 % in | the 1893 preview, over the Grand Basin toward the Administration Building |
| `1933.webp`, `1933-800.webp` | `trailer-1217/plates/1933-lagoonPass.mp4`, 60 % in | the 1933 preview, a Sky Ride car over the lagoon |

Until then the two tiles showed the Raymond & Whitcomb 1893 map of the fairgrounds (University of Chicago
Library) and the April 1933 Sanborn plan of Burnham Park (Library of Congress), from when the previews
were terrain only.

`tools/test_launch_page.mjs` holds each still under 90 KB and fails on a still no tile uses.
