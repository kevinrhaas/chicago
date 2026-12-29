"""Film-only conform. Restore the original sound and copy every untouched GOP."""

import hashlib
import json
import os
import shutil
import subprocess as sp
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
MASTER = ROOT / "locked.mp4"
IDS = (5, 11, 12, 13, 16, 17, 18, 19, 20, 21, 22, 23, 27, 28, 29)
SHOTS = json.loads((ROOT.parent / "shots.json").read_text())["shots"]


def check(b, why):
    if not b:
        raise RuntimeError(why)


def ff(*args):
    sp.run(["ffmpeg", "-v", "error", "-nostdin", "-y", *map(str, args)], check=True)


def packets(f):
    p = json.loads(
        sp.check_output(
            [
                "ffprobe",
                "-v",
                "error",
                "-show_packets",
                "-show_entries",
                "packet=stream_index,pts_time,data_hash",
                "-show_data_hash",
                "sha256",
                "-of",
                "json",
                str(f),
            ]
        )
    )["packets"]
    return [
        sorted(
            (round(float(q["pts_time"]) * 48000), q["data_hash"])
            for q in p
            if q["stream_index"] == i
        )
        for i in (0, 1)
    ]


def build(takes, out, verify_only=False):
    check(
        hashlib.sha256(MASTER.read_bytes()).hexdigest()
        == "b92127a818d692f352d7d44af9ec567fce147b31f2953831d922ea3b7b64a0d3",
        "Wrong reference",
    )
    out.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=out) as td:
        w = Path(td).resolve()
        os.environ["TRAILER_WORK"] = str(w)
        shutil.copytree(ROOT / "cards", w / "cards")
        sys.path.insert(0, str(ROOT.parent))
        import cut

        check(len(cut.segs) == len(SHOTS) == 31, "Timeline mismatch")
        # Reproduce the exact graphic layers, speed ramps, duration and clip starts from the approved edit.
        cut.manifest(str(w / "shots.json"))
        check(
            json.loads((w / "shots.json").read_text())["shots"] == SHOTS,
            "Manifest drift",
        )
        pieces = []
        last = 0
        changed = set()

        def copy_frames(a, b):
            if b <= a:
                return
            p = w / f"copy{a}.mp4"
            ff(
                "-ss",
                f"{a / 24:.8f}",
                "-i",
                MASTER,
                "-map",
                "0:v:0",
                "-frames:v",
                b - a,
                "-c:v",
                "copy",
                p,
            )
            pieces.append((p, b - a))

        for i in IDS:
            shot = SHOTS[i - 1]
            a, b = [round(24 * shot[k]) for k in ("in", "out")]
            copy_frames(last, a)
            if verify_only:
                copy_frames(a, b)
            else:
                seg = cut.segs[i - 1]
                seg["dur"] = (b - a) / 24
                check(len(seg["clips"]) == 1, "Unexpected edit")
                c = seg["clips"][0]
                source = takes / Path(c["src"]).name
                check(source.is_file(), f"Missing {source}")
                c["src"] = str(source)
                part = cut.render(i - 1, seg, False)
                p = w / f"new{i}.mp4"
                ff(
                    "-i",
                    part,
                    "-an",
                    "-vf",
                    "scale=1600:900:flags=lanczos:out_range=tv:out_color_matrix=bt601,format=yuv420p,setparams=range=limited:colorspace=bt470bg:color_primaries=unknown:color_trc=unknown",
                    "-colorspace",
                    "bt470bg",
                    "-color_range",
                    "tv",
                    "-color_primaries",
                    "unknown",
                    "-color_trc",
                    "unknown",
                    "-c:v",
                    "libx264",
                    "-profile:v",
                    "high",
                    "-threads",
                    "5",
                    "-preset",
                    "slow",
                    "-crf",
                    "28",
                    "-pix_fmt",
                    "yuv420p",
                    p,
                )
                pieces.append((p, b - a))
                changed.update(range(a, b))
            last = b
        copy_frames(last, 2337)
        for p, n in pieces:
            got = int(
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
                        str(p),
                    ]
                )
            )
            check(got == n, f"Frame mismatch {p.name} got {got}, expected {n}")
        (w / "seq").write_text(
            "".join(f"file '{p.name}'\nduration {n / 24:.10f}\n" for p, n in pieces)
        )
        result = w / "checked.mp4"
        ff(
            "-f",
            "concat",
            "-safe",
            "0",
            "-auto_convert",
            "0",
            "-i",
            w / "seq",
            "-i",
            MASTER,
            "-map",
            "0:v",
            "-map",
            "1:a",
            "-c",
            "copy",
            "-movflags",
            "+faststart",
            result,
        )
        v, a = packets(MASTER)
        v2, a2 = packets(result)
        check(a == a2, "Audio changed")
        check(len(v) == len(v2) == 2337, "Video length changed")
        check([t for t, h in v] == [t for t, h in v2], "Clock changed")
        check(
            all(i in changed or z == v2[i] for i, z in enumerate(v)),
            "Frame outside pickup changed",
        )
        ff("-xerror", "-i", result, "-f", "null", "-")
        print(
            f"Pass. {len(v)} frames, {len(a)} untouched audio packets, {len(v) - len(changed)} locked video packets.",
            flush=True,
        )
        if not verify_only:
            os.replace(result, out / "Chicago_4D_Trailer_Ultra.mp4")


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as folder:
        build(Path("takes"), Path(folder), True)
