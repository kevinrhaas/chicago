"""Where the town's frame time goes on a cloud machine: run INSIDE the town container while a
session is live (tools/stream/diagnose.sh does it), with Chromium started with
--remote-debugging-port=9222. Standard library only.

It reads the town's own counters (window.__chicago4d.stats()), counts requestAnimationFrame for
three seconds, then turns the camera by dragging for six seconds under the JavaScript profiler
and prints where the main thread spent that time: the town's own functions, the garbage
collector, and (idle), which is the main thread waiting on the GPU process or the display."""
import functools, threading, base64, json, math, os, socket, struct, sys, time, urllib.request
from collections import Counter
print = functools.partial(print, flush=True)

PORT = 9222


def target():
    tabs = json.load(urllib.request.urlopen(f"http://127.0.0.1:{PORT}/json"))
    pages = [t for t in tabs if t.get("type") == "page" and "/4d/" in t.get("url", "")]
    return (pages or [t for t in tabs if t.get("type") == "page"])[0]


class CDP:
    def __init__(self, ws_url):
        rest = ws_url.split("://", 1)[1]
        hostport, path = rest.split("/", 1)
        host, port = hostport.split(":")
        self.s = socket.create_connection((host, int(port)))
        key = base64.b64encode(os.urandom(16)).decode()
        self.s.sendall((f"GET /{path} HTTP/1.1\r\nHost: {hostport}\r\nUpgrade: websocket\r\n"
                        f"Connection: Upgrade\r\nSec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n").encode())
        buf = b""
        while b"\r\n\r\n" not in buf:
            buf += self.s.recv(4096)
        self.buf = buf.split(b"\r\n\r\n", 1)[1]
        self.n = 0

    def _read(self, k):
        while len(self.buf) < k:
            chunk = self.s.recv(1 << 20)
            if not chunk:
                raise EOFError
            self.buf += chunk
        out, self.buf = self.buf[:k], self.buf[k:]
        return out

    def _frame(self):
        b1, b2 = self._read(2)
        ln = b2 & 0x7F
        if ln == 126:
            ln = struct.unpack(">H", self._read(2))[0]
        elif ln == 127:
            ln = struct.unpack(">Q", self._read(8))[0]
        return b1 & 0x0F, b1 & 0x80, self._read(ln)

    def recv(self):
        data = b""
        while True:
            op, fin, payload = self._frame()
            if op in (1, 0, 2):
                data += payload
                if fin:
                    return json.loads(data)

    def call(self, method, **params):
        self.n += 1
        msg = json.dumps({"id": self.n, "method": method, "params": params}).encode()
        mask = os.urandom(4)
        hdr = bytes([0x81])
        ln = len(msg)
        hdr += bytes([0x80 | ln]) if ln < 126 else (bytes([0x80 | 126]) + struct.pack(">H", ln) if ln < 65536 else bytes([0x80 | 127]) + struct.pack(">Q", ln))
        self.s.sendall(hdr + mask + bytes(c ^ mask[i % 4] for i, c in enumerate(msg)))
        while True:
            r = self.recv()
            if r.get("id") == self.n:
                if "error" in r:
                    raise RuntimeError(r["error"])
                return r.get("result", {})


def evaluate(c, expr):
    r = c.call("Runtime.evaluate", expression=expr, awaitPromise=True, returnByValue=True)
    return r.get("result", {}).get("value")


READ = """(async () => {
  let n = 0; const t0 = performance.now(); const gaps = []; let last = t0;
  await new Promise((r) => { const f = (t) => { n++; gaps.push(t - last); last = t;
    if (performance.now() - t0 < 3000) requestAnimationFrame(f); else r(); }; requestAnimationFrame(f); });
  gaps.sort((a, b) => a - b);
  const s = window.__chicago4d?.stats?.() ?? {};
  let gl = '';
  try { const x = document.createElement('canvas').getContext('webgl2'); const d = x.getExtension('WEBGL_debug_renderer_info'); gl = x.getParameter(d.UNMASKED_RENDERER_WEBGL); } catch (e) { gl = String(e); }
  return { raf_per_s: +(n / 3).toFixed(1), gap_median_ms: +gaps[gaps.length >> 1].toFixed(1), gap_p90_ms: +gaps[Math.floor(gaps.length * 0.9)].toFixed(1),
    town_fps: s.fps, draw_calls: s.drawCalls, triangles: s.triangles, dpr: devicePixelRatio, css: [innerWidth, innerHeight], gl,
    visibility: document.visibilityState, focus: document.hasFocus() };
})()"""


def drag(c, secs):
    x, y = 800, 450
    c.call("Input.dispatchMouseEvent", type="mousePressed", x=x, y=y, button="left", buttons=1, clickCount=1)
    t0 = time.time()
    while time.time() - t0 < secs:
        x += 4
        c.call("Input.dispatchMouseEvent", type="mouseMoved", x=x, y=y, button="left", buttons=1)
        time.sleep(1 / 60)
    c.call("Input.dispatchMouseEvent", type="mouseReleased", x=x, y=y, button="left", buttons=0, clickCount=1)


STANDS = (  # tools/qa_draft_t3008.mjs: walking eye height, looking at the second point
    ("east down 18th", (1418, -3207), (1495, -3290)),
    ("between Prairie's east houses", (1392, -3330), (1495, -3345)),
    ("Calumet's east walk at 20th", (1539, -3470), (1505, -3360)),
)


def sway(c, secs):
    """A turn that comes back: right for half the time, then left, so every reading looks the same way."""
    x, y = 800, 450
    c.call("Input.dispatchMouseEvent", type="mousePressed", x=x, y=y, button="left", buttons=1, clickCount=1)
    t0 = time.time()
    while time.time() - t0 < secs:
        x += 4 if time.time() - t0 < secs / 2 else -4
        c.call("Input.dispatchMouseEvent", type="mouseMoved", x=x, y=y, button="left", buttons=1)
        time.sleep(1 / 60)
    c.call("Input.dispatchMouseEvent", type="mouseReleased", x=x, y=y, button="left", buttons=0, clickCount=1)


def levels(c, t):
    """Full, Balanced and Light at the same three stands, each read standing and swaying, once the
    level has loaded and settled; then the level the town chose is put back."""
    keys = ("raf_per_s", "gap_median_ms", "town_fps", "draw_calls", "triangles")
    chose = evaluate(c, "window.__chicago4d.detail")
    print("level the town chose:", chose, "| window:", json.dumps({k: v for k, v in evaluate(c, READ).items() if k in ("dpr", "css")}))
    for level in ("full", "balanced", "light"):
        evaluate(c, f"window.__chicago4d.setDetail('{level}')")
        time.sleep(20)
        for name, (e, n), (te, tn) in STANDS:
            yaw = math.degrees(math.atan2(te - e, tn - n))
            evaluate(c, f"window.__chicago4d.walker.teleport({{local_e: {e}, local_n: {n}, yaw_deg: {yaw}, pitch_deg: 0}})")
            time.sleep(4)
            stand = {k: v for k, v in evaluate(c, READ).items() if k in keys}
            d = CDP(t["webSocketDebuggerUrl"])
            th = threading.Thread(target=sway, args=(d, 4))
            th.start()
            time.sleep(0.3)
            turn = {k: v for k, v in evaluate(c, READ).items() if k in keys}
            th.join()
            print(f"{level:8} | {name:30} | standing {stand['raf_per_s']:5} fps | turning {turn['raf_per_s']:5} fps"
                  f" | {stand['draw_calls']} draws, {stand['triangles']} triangles")
    evaluate(c, f"window.__chicago4d.setDetail('{chose}')")


def main():
    # Pages left by an earlier probe would hide the town behind them.
    for p in json.load(urllib.request.urlopen(f"http://127.0.0.1:{PORT}/json")):
        if p.get("type") == "page" and p.get("url") == "about:blank":
            urllib.request.urlopen(f"http://127.0.0.1:{PORT}/json/close/{p['id']}")
    t = target()
    print("page:", t.get("url", "")[:80].split("#")[0])
    c = CDP(t["webSocketDebuggerUrl"])
    if "levels" in sys.argv[1:]:
        c.call("Page.bringToFront")
        levels(c, t)
        return
    print("standing:", json.dumps(evaluate(c, READ)))
    # The same count on an empty page beside it: whether the browser itself paces every page slowly.
    try:
        blank = json.load(urllib.request.urlopen(urllib.request.Request(f"http://127.0.0.1:{PORT}/json/new?about:blank", method="PUT")))
        b = CDP(blank["webSocketDebuggerUrl"])
        time.sleep(1)
        print("empty page:", json.dumps(evaluate(b, READ)))
        # A bare WebGL canvas cleared every frame: whether presenting WebGL is what holds the pace.
        for opts in ("{}", "{desynchronized: true}", "{antialias: false, alpha: false}"):
            gl_page = f"""(async () => {{ const c = document.createElement('canvas'); c.width = innerWidth; c.height = innerHeight;
              document.body.appendChild(c); const g = c.getContext('webgl2', {opts}); let n = 0; const t0 = performance.now();
              await new Promise((r) => {{ setTimeout(r, 5000); const f = () => {{ n++; g.clearColor(Math.random(), 0.3, 0.5, 1); g.clear(g.COLOR_BUFFER_BIT);
                if (performance.now() - t0 < 3000) requestAnimationFrame(f); else r(); }}; requestAnimationFrame(f); }});
              c.remove(); return {{ opts: '{opts}', raf_per_s: +(n / 3).toFixed(1) }}; }})()"""
            print("webgl page:", json.dumps(evaluate(b, gl_page)))
        info = b.call("SystemInfo.getInfo")
        print("gpu features:", json.dumps({k: v for k, v in info.get("gpu", {}).get("featureStatus", {}).items() if k in ("gpu_compositing", "webgl", "webgl2", "rasterization", "video_decode", "opengl", "vulkan", "skia_graphite")}))
        print("gl driver:", json.dumps({k: info.get("gpu", {}).get("auxAttributes", {}).get(k) for k in ("glImplementationParts", "displayType", "glVersion", "gpuCompositingDisabled")}))
    except Exception as e:
        print("empty page probe failed:", e)
    finally:
        try:
            urllib.request.urlopen(f"http://127.0.0.1:{PORT}/json/close/{blank['id']}")
        except Exception:
            pass
        c.call("Page.bringToFront")
    def profile(label, top=14):
        c.call("Profiler.enable")
        c.call("Profiler.setSamplingInterval", interval=500)
        c.call("Profiler.start")
        drag(c, 6)
        prof = c.call("Profiler.stop")["profile"]
        nodes = {n["id"]: n for n in prof["nodes"]}
        counts = Counter(prof.get("samples", []))
        total = sum(counts.values()) or 1
        by = Counter()
        for nid, k in counts.items():
            f = nodes[nid]["callFrame"]
            name = f["functionName"] or "(anonymous)"
            url = f["url"].rsplit("/", 1)[-1]
            by[f"{name} {url}:{f['lineNumber'] + 1}" if url else name] += k
        print(f"main thread while turning, {label}, {total} samples:")
        for k, v in by.most_common(top):
            print(f"  {100 * v / total:5.1f} %  {k}")
    profile("as the town chose")
    print("turning: ", json.dumps(evaluate(c, READ)))
    # The town's own CPU-for-triangles trades, each off for one turning reading and back on.
    def turning(label):
        d = CDP(t["webSocketDebuggerUrl"])
        th = threading.Thread(target=drag, args=(d, 4))
        th.start()
        time.sleep(0.3)
        print(f"{label}:", json.dumps({k: v for k, v in evaluate(c, READ).items() if k in ("raf_per_s", "gap_median_ms", "gap_p90_ms", "town_fps", "draw_calls", "triangles")}))
        th.join()
    turning("turning, all on")
    for setter in ("setGlessnerOcclusion", "setPlanarCovers"):
        if evaluate(c, f"typeof window.__chicago4d?.{setter} === 'function'"):
            evaluate(c, f"window.__chicago4d.{setter}(false)")
            turning(f"turning, {setter} off")
            if setter == "setGlessnerOcclusion":
                profile("view occlusion off", 12)
            evaluate(c, f"window.__chicago4d.{setter}(true)")


if __name__ == "__main__":
    try:
        main()
    except Exception as e:  # a probe, not a gate
        print("cdp probe failed:", e)
        sys.exit(0)
