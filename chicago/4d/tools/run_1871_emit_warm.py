#!/usr/bin/env python3
"""Run generators/city_1871_emit.py exactly as `python3 generators/city_1871_emit.py ARGS` would,
with its heavy imports done first. The gate's "1871 city, infrastructure and terrain are
reproducible" step runs it this way (2026-12-19).

    python3 tools/run_1871_emit_warm.py generators/city_1871_emit.py --check

WHY. The emitter's division_fill() puts tools/ at the head of sys.path on every call, about
364,000 calls in a run, so by the time lay_sanborn() imports generators/sanborn_draw_1871.py
(and through it numpy, PIL, scipy.ndimage and shapely), every one of those module searches walks
a 364,000-entry path: about 130 s of the step's ~570 s on CI, where it alone sets the length of
gate part 1/8 against its per-part cap. The real fix is one line in the emitter, but the emitter's
own source is hashed into the 1871 recipe stamp, so editing it re-stamps every 1871 output and
everything derived from them. Importing those modules first, while sys.path is still short,
changes nothing the emitter computes or writes: the module objects are the ones it would import
itself, the script runs as __main__ with its own absolute __file__ and its own directory at the
head of sys.path, as `python3 <script>` gives it. The outputs, the stamp and the verdict are the
emitter's. Drop this wrapper when the emitter adds tools/ to sys.path once.
"""
from __future__ import annotations

import runpy
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "generators" / "city_1871_emit.py"


def main() -> None:
    if len(sys.argv) < 2 or Path(sys.argv[1]).resolve() != SCRIPT:
        sys.exit("usage: python3 tools/run_1871_emit_warm.py generators/city_1871_emit.py [--check]")
    sys.path.insert(0, str(SCRIPT.parent))
    import numpy  # noqa: F401
    import PIL.Image  # noqa: F401
    import scipy.ndimage  # noqa: F401
    import shapely  # noqa: F401
    import sanborn_draw_1871  # noqa: F401  (lay_sanborn's own import, made while sys.path is short)
    sys.argv = [str(SCRIPT)] + sys.argv[2:]
    runpy.run_path(str(SCRIPT), run_name="__main__")


if __name__ == "__main__":
    main()
