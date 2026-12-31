"""Render annual cuts from the original takes or their verified Mac replacements."""

import json
import subprocess as sp
from pathlib import Path

HERE = Path(__file__).resolve().parent


def run(cmd):
    sp.run([str(i) for i in cmd], check=True)


def render(y, recordings, out, site, ev, dec, early, final=False):
    g = HERE / "graphics"
    _title, plan = json.loads((HERE / "plan.json").read_text())[str(y)]
    clips = []
    flags = ["ffmpeg", "-v", "error", "-y", "-filter_complex_threads", "2"]
    fc = []
    at = 0
    swaps = {
        (1812, 1): ("1812-river-boat", 4),
        (1812, 4): ("1812-the-bank", 32),
        (1893, 2): ("1893-nations", 49),
        (1893, 3): ("1893-cairo", 42),
    }
    for i, (name, f, length, caption) in enumerate(plan):
        if final and y == 1812:
            length += {0: -35, 1: 52, 2: -4, 3: -21, 4: 43, 5: -9, 6: -26}.get(i, 0)
        new = (y, i) in swaps and final
        if new:
            name, f = swaps[y, i]
        if final and (HERE / "jobs" / (name + ".json")).exists():
            src = recordings / (name + ".mp4")
        else:
            paths = [
                d / (name + ".mp4")
                for d in [
                    dec,
                    ev / "home",
                    ev / "takes",
                    ev / "takes-ultra",
                    early / "films",
                ]
            ]
            src = next(
                (p for p in paths + list(site.glob(name + ".*.mp4")) if p.is_file()),
                None,
            )
        if not src or not src.is_file():
            raise FileNotFoundError(name)
        nb = int(
            sp.check_output(
                [
                    "ffprobe",
                    "-v",
                    "error",
                    "-select_streams",
                    "v:0",
                    "-show_entries",
                    "stream=nb_frames",
                    "-of",
                    "default=nk=1:nw=1",
                    str(src),
                ]
            ).strip()
        )
        if f + length > nb:
            raise ValueError((src, f, length, nb))
        card = g / (f"{y}-{i}" + ("-new" if new else "") + ".png")
        flags += [
            "-threads",
            "2",
            "-ss",
            str(f / 24),
            "-t",
            str((length + 1) / 24),
            "-i",
            src,
            "-threads",
            "1",
            "-framerate",
            "24",
            "-i",
            card,
        ]
        # One continuous range of source frames per shot, with titles on a separate layer.
        crop = "crop=1540:866:190:20," if name == "1893-midway" else ""
        if name == "1812-river-boat":
            crop = "eq=gamma=1.23,"
        elif name == "1904-house-inside":
            crop = "eq=gamma=1.46:contrast=1.73:brightness=0.335:saturation=1.24,"
        elif name == "1904-night-people":
            crop = "eq=gamma=1.22,"
        elif y == 1904 and i in (0, 2, 5):
            crop = "eq=gamma=1.12,"
        fade_end = 564 - at - 8 if i == len(plan) - 1 else length - 6
        title_size = (
            "scale=2112:1188:flags=lanczos,crop=1920:1080:10:98"
            if not i
            else "scale=2400:1350:flags=lanczos,crop=1920:1080:24:246"
        )
        fc += [
            f"[{i * 2}:v]trim=end_frame={length},settb=1/24,setpts=N,{crop}scale=1920:1080:flags=lanczos:out_color_matrix=bt709:out_range=tv,setsar=1,format=yuv420p[v{i}]",
            f"[{2 * i + 1}:v]{title_size},loop=-1:1:0,trim=end_frame={length},settb=1/24,setpts=N,format=rgba,fade=in:s=1:n=5:alpha=1,fade=out:s={fade_end}:n=5:alpha=1[card{i}]",
            f"[v{i}][card{i}]overlay=shortest=0:format=yuv420,trim=end_frame={length},settb=1/24,setpts=N[c{i}]",
        ]
        clips.append((at, src.name, f, length))
        at += length
    n = len(clips)
    flags += ["-framerate", "24", "-i", g / f"{y}-end.png", "-i", HERE / "theme.mp3"]
    fc += [
        "".join(f"[c{i}]" for i in range(n))
        + f"concat=n={n}:v=1:a=0,settb=1/24,setpts=N,fade=in:s=0:n=12[film]",
        f"[{2 * n}:v]loop=-1:1:0,trim=end_frame=636,settb=1/24,setpts=N,format=rgba,fade=in:s=564:n=16:alpha=1[end]",
        "[film][end]overlay=shortest=0,trim=end_frame=636,fade=out:s=625:n=10,format=yuv420p[movie]",
        f"[{2 * n + 1}:a]asplit=2[x][z]",
        "[x]atrim=0:22.22,asetpts=PTS-STARTPTS[open]",
        "[z]atrim=start=70.04,asetpts=PTS-STARTPTS[resolve]",
        "[open][resolve]acrossfade=d=0.18:c1=qsin:c2=qsin,afade=out:st=25.55:d=0.63,aresample=48000,volume=-1.8dB,apad,atrim=duration=26.5[music]",
    ]
    out.mkdir(parents=True, exist_ok=True)
    base = out / f"Chicago_4D_{y}_{'Ultra' if final else 'V2'}"
    cmd = flags + [
        "-filter_complex",
        ";".join(fc),
        "-r",
        "24",
        "-map",
        "[movie]",
        "-map",
        "[music]",
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-profile:v",
        "high",
        "-threads",
        "5",
        "-preset",
        "fast" if final else "veryfast",
        "-crf",
        "16" if final else "19",
        "-color_primaries",
        "bt709",
        "-color_trc",
        "bt709",
        "-colorspace",
        "bt709",
        "-c:a",
        "aac",
        "-b:a",
        "224k",
        "-movflags",
        "+faststart",
        base.with_suffix(".mp4"),
    ]
    print("Rendering", y, flush=True)
    run(cmd)
    base.with_suffix(".json").write_text(json.dumps(clips, indent=1))
    count = sp.check_output(
        [
            "ffprobe",
            "-loglevel",
            "error",
            "-select_streams",
            "v:0",
            "-show_entries",
            "stream=nb_frames",
            "-of",
            "csv=p=0",
            str(base.with_suffix(".mp4")),
        ]
    )
    assert count.strip().startswith(b"636"), count
