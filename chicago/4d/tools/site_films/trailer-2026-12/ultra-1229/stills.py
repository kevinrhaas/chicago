"""Prepare clean camera takes for the site editor without changing the website."""

from locked import ff


def prepare(takes, output):
    # Logical titles in the site manifest and their current film sources.
    jobs = {
        "1812-wagon": ("1812-wagon", 3, 90),
        "1835-dusk": ("1835-dusk", 2, 90),
        "1812-crossing": ("1812-river-boat", 0, 154),
        "1871-river-front": ("1871-river-sweep", 32, 176),
        "1893-fair-sweep": ("1893-fair-sweep", 16, 200),
        "1893-ferris": ("1893-ferris", 10, 194),
        "1893-fireworks": ("1893-fireworks-court", 0, 75),
        "1893-midway": ("1893-cairo", 0, 144),
        "1893-states": ("1893-states", 8, 112),
        "1893-nations": ("1893-nations", 44, 96),
        "1893-night": ("1893-court-night", 0, 200),
        "1893-wild-west": ("1893-wild-west-orbit", 50, 139),
        "1904-greeting": ("1904-coach-reshoot", 22, 131),
        "1933-midway": ("1933-midway-dolly", 66, 81),
        "1933-fair-road": ("1933-gm-chrysler", 3, 196),
        "1933-sky-ride": ("1933-sky-ride", 16, 210),
        "1933-dusk": ("1933-dusk", 8, 178),
        "1933-coaster": ("1933-turns-ride", 90, 142),
        "1933-flying-turns": ("1933-turns-approach", 71, 112),
        "1933-firestone": ("1933-firestone", 4, 158),
    }
    out = output / "site-candidates"
    out.mkdir(exist_ok=True)
    for site, (src, first, count) in jobs.items():
        p = takes / (src + ".mp4")
        if not (p.exists() and p.with_suffix(".json").exists()):
            continue
        ff(
            "-ss",
            str(first / 24),
            "-i",
            p,
            "-frames:v",
            count,
            "-an",
            "-c:v",
            "libx264",
            "-crf",
            "14",
            "-pix_fmt",
            "yuv420p",
            "-movflags",
            "+faststart",
            out / (site + ".mp4"),
        )
        ff(
            "-i",
            out / (site + ".mp4"),
            "-frames:v",
            "1",
            "-q:v",
            "2",
            out / (site + ".jpg"),
        )
