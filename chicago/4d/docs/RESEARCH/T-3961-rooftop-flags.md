# T-3961 — 1871 rooftop flags

Base: `kevinrhaas/chicago` dev `2d03ec22727bf4a888a93dcedde30aab910d0686`.

Four landmark compositions still used the static `flag()` panel path: McVicker’s
Theatre, Crosby’s Opera House, Tremont House and the Merchants’ Insurance Building.
Each existing flag now declares `wave: us_flag_37_star`, using the same GLB anchor
and vertex shader path as the ball grounds and Fort Dearborn. The generator omits
the rigid panel and emits a cloth anchor instead. Existing staff positions, flag
sizes, building geometry, materials and texture payloads are retained.

The United States flag had 37 stars and 13 stripes in 1871. The Smithsonian dates
the 37-star flag to 4 July 1867 through 3 July 1877:
https://www.si.edu/spotlight/flag-day/flag-facts . The existing shared pattern uses
rows of 8, 7, 7, 7 and 8 stars. Its row arrangement, wear and the simulated breeze
remain reconstruction, using the existing flag layer’s L390 treatment. The 1812
15-star/15-stripe and 1835 24-star patterns are unchanged.

Validation completed locally:

- Original records reproduce all four committed master GLBs byte for byte.
- Original input hashes match all four committed manifest entries, including the
  complete current set of landmark texture sheets.
- Each changed master contains exactly one 37-star cloth anchor. Its static
  geometry equals the same model with the flag removed and the staff retained.
- All four original compressed derivatives reproduce byte for byte with pinned
  glTF-Transform 4.5.0. New derivatives preserve the identical canonical KTX2
  texture payloads, with source-image hashes checked before reuse.
- The actual flag factory consumes all four derivative anchors. Its shader time
  uniform advances, a zero delta holds it, and position attributes are not uploaded.
  Canvas drawing was stubbed for this wiring check; it is not a GPU/browser pass.

Pending: the complete four-part project gate and published desktop/390×780 checks.
The local sandbox blocks HTTP binding and Chromium’s Mach-port startup, and Cloud
runtime tools are not attached. No full gate, moving screenshot, merge or deployment
is claimed by this preparation. Kevin explicitly approved substituting GitHub CI for
the unavailable local pre-commit gate on 2 December 2026 and merging to dev when green.
Every check assertion and the production-promotion boundary remain in force.
