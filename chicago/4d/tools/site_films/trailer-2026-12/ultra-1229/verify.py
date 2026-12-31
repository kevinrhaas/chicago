import hashlib
import json
import subprocess as sp
import sys
from pathlib import Path

from locked import IDS, MASTER, ROOT, SHOTS, check, packets


def md(p):
    lines = sp.check_output(
        [
            "ffmpeg",
            "-v",
            "error",
            "-xerror",
            "-i",
            str(p),
            "-map",
            "0:v:0",
            "-f",
            "framemd5",
            "-",
        ],
        text=True,
    )
    return [s.split(",")[-1].strip() for s in lines.splitlines() if s and s[0] != "#"]


def verify(p):
    p = Path(p)
    check(
        hashlib.sha256(MASTER.read_bytes()).hexdigest()
        == json.loads((ROOT / "locked.json").read_text())["reference_sha256"],
        "Wrong reference",
    )
    v, a = packets(MASTER)
    v2, a2 = packets(p)
    assert a == a2 and len(a) == 4564
    assert len(v) == len(v2) == 2337 and [t for t, h in v] == [t for t, h in v2]
    ranges = [tuple(round(24 * SHOTS[i - 1][k]) for k in ("in", "out")) for i in IDS]
    fixed = sorted(set(range(2337)) - {i for x, y in ranges for i in range(x, y)})
    assert all(v[i] == v2[i] for i in fixed)
    m = md(MASTER)
    r = md(p)
    assert len(m) == len(r) == 2337 and all(m[i] == r[i] for i in fixed)
    print("Decoded locked images identical:", len(fixed), flush=True)
    assert all(any(m[j] != r[j] for j in range(x, y)) for x, y in ranges)
    report = {
        "master_sha256": hashlib.sha256(p.read_bytes()).hexdigest(),
        "reference_sha256": hashlib.sha256(MASTER.read_bytes()).hexdigest(),
        "video_frames": len(r),
        "locked_frames": len(fixed),
        "matched_audio_packets": len(a),
        "timescale": 48000,
        "changed_segments": IDS,
        "replacement_ranges_end_exclusive": ranges,
    }
    p.with_suffix(".proof.json").write_text(json.dumps(report, indent=2))


if not __debug__:
    raise RuntimeError("Run without -O to enable all assertions")
if __name__ == "__main__":
    verify(sys.argv[1])
