# T-3971: 1871's own Full and Balanced ceilings

Owner decision, 2026-12-03 (card "How should we handle 1871's triangle budget?",
option "Raise Full/Balanced, keep Light"). The Full/Balanced/Light setting is one
choice shared by every year; only the ceiling 1871 is held to moves. Light stays
1,305,000 in every year: it is the floor phones and weak computers run, and 1871
is brought under it by simplifying distant detail, not by a raise.

## Readings

Instrument: `tools/smoke_1871_business_inspect.mjs`, run by the temporary
T-3968 business-inspect evidence workflow on nine heads of PRs #2632/#2633
(2026-12-02/03), each on top of the dev of its day. Each run stands at named,
generic, upstairs, wall-advertisement, far and landmark storefronts and at two
jaunt stands, at all three tiers, at both release viewports, and reads
`__chicago4d.stats()`. The highest reading per tier and viewport:

| tier | viewport | triangles | draws | stand | run (head) |
|---|---|---:|---:|---|---|
| full | desktop 1280x800 | 4,996,189 | 1,301 | generic | 47033940310 (b00414ca4) |
| full | mobile 390x780 | 4,837,533 | 1,019 | upper | 47089205113 (83286525c) |
| balanced | desktop 1280x800 | 4,242,454 | 1,239 | generic | 47113030889 (db91e65de) |
| balanced | mobile 390x780 | 3,882,379 | 946 | upper | 47089205113 (83286525c) |
| light | desktop 1280x800 | 3,419,227 | 1,171 | generic | 47033940310 (b00414ca4) |
| light | mobile 390x780 | 2,635,091 | 810 | upper | 47089205113 (83286525c) |
| jaunt | desktop 1280x800 | 4,259,465 | 727 | upper | 47096448034 (f0a525dad) |
| jaunt | mobile 390x780 | 3,957,400 | 746 | named | 47089205113 (83286525c) |

`jaunt` stands are read at the tier the jaunt runs; both sit under the new Full.

## Price

The standing rule every raise in `main.js` `DETAIL_DECLARED` uses: highest
reading + that tier's defended margin, rounded up to 5,000.

- Full: 4,996,189 + 18,059 = 5,014,248 -> **5,015,000** (was 3,630,000 for 1871)
- Balanced: 4,242,454 + 16,806 = 4,259,260 -> **4,260,000** (was 2,750,000 for 1871)
- Light: unchanged, 1,305,000. 1871 reads up to 3,419,227 there; that stays red
  until 1871's distant detail is simplified.

Draw calls are unchanged (7,800; 1871 reads at most 1,301). Every other year keeps
the shared table. Code: `renderers/web/js/render-budget.js` `yearDetailLevels`,
applied where `main.js` builds `detailLevels`; pinned in `tools/test_render_budget.mjs`.

Who starts on which tier (`device-profile.js`): phones Light (strong phones
Balanced); weak computers such as integrated-GPU desktops Balanced; other
computers Full. A Balanced raise reaches the integrated-GPU class, so its frame
rate in 1871 should be read on that class of machine.


## Raised again, 2026-12-11 (T-4010, owner card)

Kevin chose "Raise to 5.615M / 4.59M" on 2026-12-11. Since 2026-12-03, 1871 has grown
(every building type, 25 ft lots, the Dec 9 world fixes), and the sign check's named
stand is now Northwestern Publishing Co. (106 Randolph). From there, the camera looks
south down Clark Street. `tools/smoke_1871_business_inspect.mjs desktop` read the stand
at dev 2cced95cb plus the T-4010 far twin:

| tier | viewport | triangles | stand |
|---|---|---:|---|
| full | desktop 1280x800 | 5,593,156 | named (Northwestern Publishing Co.) |
| balanced | desktop 1280x800 | 4,570,083 | named (Northwestern Publishing Co.) |
| light | desktop 1280x800 | 1,254,541 | far fascia, the same front (1,327,714 before the T-4010 far twin) |

Every other stand, desktop and phone, read under the old ceilings. The rule is the same:
the highest reading plus the tier's margin, rounded up to 5,000.

- Full: 5,593,156 + 18,059 = 5,611,215 -> **5,615,000**
- Balanced: 4,570,083 + 16,806 = 4,586,889 -> **4,590,000**
- Light: unchanged, 1,305,000. Every sign stand now reads under it, desktop and phone.
