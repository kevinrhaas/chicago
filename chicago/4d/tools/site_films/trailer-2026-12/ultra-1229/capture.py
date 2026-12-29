"""Run one film at a time against an already published local mirror."""

import argparse
import hashlib
import json
import os
import shutil
import subprocess as sp
import tempfile
import time
from pathlib import Path

from locked import ROOT, check, ff


def get(*args, cwd=None):
    return sp.check_output([str(x) for x in args], cwd=cwd, text=True).strip()


def head(p):
    return get("git", "rev-parse", "HEAD", cwd=p)


PROBE = """const gl=api.renderer.getContext(); const ext=gl.getExtension('WEBGL_debug_renderer_info');
const gpu=ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);
await api.setUltra(true); api.nameCards?.setShown?.(false); api.targetTag?.setTagShown?.(false);
for(let i=0;i<8;i++)api.step();
return {gpu,state:api.ultraState,people:api.peopleBudget?.id,detail:api.detail,ultra:api.ultraState.drawn,shadow:api.ultraState.shadowMap,width:gl.drawingBufferWidth,height:gl.drawingBufferHeight};"""


def film(repo, takes, job, controller):
    name = job["id"]
    yr = name[:4]
    ctl = takes / "control" / name
    ctl.mkdir(parents=True, exist_ok=True)
    log = ctl / "process.log"

    def until(p, secs=2400):
        deadline = time.monotonic() + secs
        while not p.exists():
            check(
                child.poll() is None and time.monotonic() < deadline,
                f"{name} stopped or timed out. See {log}",
            )
            time.sleep(0.2)

    seq = 0

    def feed(obj):
        nonlocal seq
        seq += 1
        key = f"take-{seq:02d}.json"
        tmp = ctl / (key + ".tmp")
        tmp.write_text(json.dumps(obj))
        tmp.replace(ctl / "queue" / key)
        done = ctl / "done" / key
        until(done, 10800)
        ans = json.loads(done.read_text())
        check(not ans.get("error"), str(ans.get("error")))
        return ans.get("result")

    spec = hashlib.sha256(json.dumps(job, sort_keys=True).encode()).hexdigest()
    mp4 = takes / (name + ".mp4")
    proof = mp4.with_suffix(".json")
    if (
        mp4.is_file()
        and proof.is_file()
        and json.loads(proof.read_text()).get("spec") == spec
        and json.loads(proof.read_text()).get("commit") == head(repo)
    ):
        print("Already verified", name, flush=True)
        return
    ctl = Path(tempfile.mkdtemp(dir=ctl))
    log = ctl / "process.log"
    with open(log, "w") as stream:
        child = sp.Popen(
            [
                "node",
                str(controller),
                "--site",
                "--gpu",
                "--headed",
                "--year",
                yr,
                "--ctl",
                str(ctl),
                "--view",
                "1920x1080",
                "--detail",
                "full",
            ],
            cwd=repo / "chicago/4d",
            stdout=stream,
            stderr=sp.STDOUT,
        )
        try:
            until(ctl / "ready")
            gpu = feed({"type": "eval", "js": PROBE})
            print(name, gpu, flush=True)
            check(
                "Metal" in gpu["gpu"]
                and "SwiftShader" not in gpu["gpu"]
                and gpu.get("detail") == "full"
                and gpu["ultra"]
                and gpu["shadow"] >= 6144
                and (gpu["width"], gpu["height"]) == (1920, 1080),
                "Real Metal, Ultra, 6144 shadows and 1080p are required",
            )
            for pre in job.pop("pre", []):
                feed(pre)
            job["ui"] = False
            job["setup"] = (
                "api.nameCards?.setShown?.(false);api.targetTag?.setTagShown?.(false);"
                + job.get("setup", "")
                + "\n;return true;"
            )
            if job.get("start"):
                job["start"] += "\n;return true;"
            details = feed(job)
            if name == "1812-the-bank":
                (takes / "1812-the-bank.joints.json").write_text(
                    json.dumps(
                        feed({"type": "eval", "js": "return window.battleTrace??[];"})
                    )
                )
            check("pageerror" not in log.read_text(), f"Page error, see {log}")
            again = feed(
                {
                    "type": "eval",
                    "js": "return {detail:api.detail,ultra:api.ultraState.drawn,shadow:api.ultraState.shadowMap,width:api.renderer.domElement.width,height:api.renderer.domElement.height};",
                }
            )
            check(
                again["detail"] == "full"
                and (again["width"], again["height"]) == (1920, 1080)
                and again["ultra"]
                and again["shadow"] >= 6144,
                "Quality dropped during capture",
            )
            n = round(job["seconds"] * 24)
            check(details["frames"] == n, "Missing frames")
            tmp = ctl / (name + ".mp4")
            ff(
                "-framerate",
                "24",
                "-i",
                ctl / "frames" / name / "%04d.jpg",
                "-frames:v",
                n,
                "-vf",
                "scale=in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p",
                "-c:v",
                "libx264",
                "-preset",
                "slow",
                "-crf",
                "12",
                "-color_primaries",
                "bt709",
                "-colorspace",
                "bt709",
                "-color_trc",
                "bt709",
                "-movflags",
                "+faststart",
                tmp,
            )
            check(
                int(
                    get(
                        "ffprobe",
                        "-v",
                        "error",
                        "-select_streams",
                        "v:0",
                        "-show_entries",
                        "stream=nb_frames",
                        "-of",
                        "default=nk=1:nw=1",
                        tmp,
                    )
                )
                == n,
                "Incomplete encoder output",
            )
            ff(
                "-i",
                tmp,
                "-vf",
                f"fps=12/{job['seconds']},scale=480:270,tile=3x4",
                "-frames:v",
                "1",
                "-q:v",
                "2",
                mp4.with_suffix(".jpg"),
            )
            tmp.replace(mp4)
            proof.write_text(
                json.dumps(
                    {
                        "commit": head(repo), "spec": spec, "gpu": gpu, "film": details, "after": again
                    },
                    indent=2,
                )
            )
            shutil.rmtree(ctl / "frames" / name)
        finally:
            if child.poll() is None:
                try:
                    feed({"type": "quit"})
                    child.wait(timeout=15)
                except (OSError, ValueError, RuntimeError, sp.TimeoutExpired):
                    child.terminate()


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("output", type=Path)
    cli.add_argument(
        "jobs",
        nargs="+",
        choices=sorted(p.stem for p in (ROOT / "jobs").glob("*.json")),
    )
    args = cli.parse_args()
    repo = ROOT.parents[5]
    mirror = repo / "site/4d/walk"
    check(
        (mirror / "index.html").is_file(),
        "First run bash tools/publish.sh in chicago/4d",
    )
    takes = args.output.resolve()
    takes.mkdir(parents=True, exist_ok=True)
    os.environ.setdefault("PW_CHANNEL", "chrome")
    # Use the same camera and clock, but send the camera originals at quality 1
    # to a single encode with explicit colour conversion.
    s = (
        (repo / "chicago/4d/tools/site_films.mjs")
        .read_text()
        .replace("const APP = path.resolve(HERE, '..');", "const APP = process.cwd();")
    )
    s = (
        s.replace(
            "const bytes = encode(dir, path.join(CTL, 'out', job.id), fps, job.crf ?? 26);",
            "const bytes = 0;",
        )
        .replace("'image/jpeg', 0.95", "'image/jpeg', 1.0")
        .replace("setTimeout(r, 1000)); continue;", "setTimeout(r, 90)); continue;")
    )

    with tempfile.TemporaryDirectory(dir=takes) as tmp:
        controller = Path(tmp) / "capture.mjs"
        controller.write_text(s)
        for name in args.jobs:
            job = json.loads((ROOT / "jobs" / (name + ".json")).read_text())
            check(name == job["id"], "Unexpected camera ID")
            film(repo, takes, job, controller)


if __name__ == "__main__":
    main()
