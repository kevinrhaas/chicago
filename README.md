# chicago — 4D Chicago

A year-parameterized, walkable, source-cited reconstruction of early Chicago —
a research dataset with renderers attached. Live at
**[chicago.polecat.live](https://chicago.polecat.live/)**.

| URL | what it is |
|---|---|
| [`/`](https://chicago.polecat.live/) | the Chicago Building Atlas landing page |
| [`/4d/`](https://chicago.polecat.live/4d/) | the 4D walkthrough — opens on the target year, 1835 |
| [`/4d/1835/`](https://chicago.polecat.live/4d/1835/), `/4d/1812/`, `/4d/1880/` | a year's front door (a year with no scene yet says so) |
| `/4d/1904/`, [dev](https://dev.chicago.polecat.live/4d/dev/1904/) `/4d/dev/1904/` | Prairie Avenue, 1 July 1904: opens on the east sidewalk at E. 18th Street facing the Glessner lot (the `glessner_house` viewpoint, `?year=1904&anchor=glessner_house`) |
| [`dev.chicago.polecat.live/4d/dev/`](https://dev.chicago.polecat.live/4d/dev/), `/4d/dev/1835/` | the `dev` branch's preview on its own site (kevinrhaas/chicago-dev) — not production, not indexed |
| `/4d/?year=1835&debug=1` | query parameters sit on top of any door; further state (a structure to open, a camera) goes in more parameters, never more path |
| [`/technicians/#links`](https://chicago.polecat.live/technicians/#links) | every query parameter the app reads (viewpoints, spot links with camera, season and hour, `nav=`/`tab=`, versions, routes, language, display and diagnostic switches), grouped, with examples |
| [`/systems/`](https://chicago.polecat.live/systems/) | the Systems page under Technicians: how the town works inside (sound and falloff, narration and score, stories and people's days, people at every distance, the device profile, frame governor, texture residency, memory ceilings, occlusion, cloud play, light, seasons, the fire clock), each with a live canvas diagram drawn by `site/js/systems.js` (T-3858) |
| [`/extend/`](https://chicago.polecat.live/extend/) | the Extend page under Technicians: how to extend the town end to end (the record-to-town loop, pinning a map with ground-control points, a building from its record and the archetype's refusals, phases and versions, street furniture laid by rule, people's days and jaunts, the gate, the glTF and sidecar contract) with live diagrams from `site/js/extend.js` and a viewer that loads any published structure, `site/js/extend-viewer.js` (T-3858) |
| `/4d/dev/1835/?structure=<id>&version=<label>` | one structure swapped for a committed alternate build of it, to compare builds side by side (`version=default` is the canonical record; an unknown label shows the default and says so) — see [`chicago/4d/docs/STRUCTURE-VERSIONS.md`](chicago/4d/docs/STRUCTURE-VERSIONS.md) |
| [`/architecture/`](https://chicago.polecat.live/architecture/) → `/4d/architecture/` | the Architecture site, for expert readers: the sixteen building kits (parts, measures, specimens in 3D) and every building built on them. Data derived at publish by `chicago/4d/tools/architecture_site.py`; linked from Technicians and Settings › Research, not the main menu (T-3750) |
| [`/pre-fire/viewer/`](https://chicago.polecat.live/pre-fire/viewer/), [`/rebuilding-1870s/viewer/`](https://chicago.polecat.live/rebuilding-1870s/viewer/) | the Atlas's two map viewers |

The Prairie Avenue 1904 research package is in [`chicago/prairie_1904_v1/`](chicago/prairie_1904_v1/README.md); its dev browser is `dev.chicago.polecat.live/4d/dev/prairie-1904/viewer/`.

The documentation sites (landing, pre-fire, rebuilding, Prairie Avenue — not 4D) carry **notes**: a pencil on each card, map, image and page, read by anyone, written through personal edit links. Setup and access rules: [`chicago/atlas-notes/`](chicago/atlas-notes/README.md).

## Where things are

| path | what it is |
|---|---|
| `chicago/4d/` | **the 4D project** — data, generators, renderers, tools, docs. Start at [`chicago/4d/AGENTS.md`](chicago/4d/AGENTS.md) |
| `chicago/reference/` | the research corpus the 4D data cites (large originals live on the Internet Archive; see `CORPUS_MANIFEST.csv`) |
| `chicago/pre_fire_v1/`, `chicago/postfire_1870s_v1/` | the Atlas datasets behind the two viewers |
| `site/` | the Pages root. `site/4d/` is **generated** by `chicago/4d/tools/publish.sh` and never committed |
| `.github/` | deploy (single deploy authority), the 4D dev gate, bake, promotion and PR-lap workflows |

**Tickets are not in this repo.** They live in
[kevinrhaas/chicago-tickets](https://github.com/kevinrhaas/chicago-tickets) — tickets
in folders of 250, `QUEUE.md` at its root — and are cloned into `chicago/4d/tickets/`
(gitignored here) by `bash chicago/4d/tools/tickets.sh`. Every ticket change is a
direct commit to that repo's `main`, so a code PR never carries, or conflicts on, a
ticket or the queue.

## History

This project was split out of [kevinrhaas/custom](https://github.com/kevinrhaas/custom)
on 2026-09-23, where it lived at `chicago/` and was served at
`custom.polecat.live/chicago/` (those URLs now redirect here). Its full commit history
— every PR a ticket's `pr:` field names from before that date — is in that repository;
this one starts from a snapshot of it (`main` from custom's `main`, `dev` from custom's
`dev`), with the paths inside `chicago/` unchanged so every tool and document still
reads the same.
