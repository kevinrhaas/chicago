"""Is a caught sky a sky? Reads the .hdr file tile_sky.py leaves beside its picture (T-3910); needs no engine and no numpy."""
import re
from pathlib import Path

# cd/m2, the mean of the upper half: a deep dusk to a glaring noon. Black means the clouds' surface was not built yet.
MEAN = (1.0, 60000.0)


def rows(path, every=16):
    """Each `every`-th line of a Radiance file from the top, as (r, g, b) in the picture's own units."""
    data = Path(path).read_bytes()
    size = re.search(rb'\n-Y (\d+) \+X (\d+)\n', data)
    if not data.startswith(b'#?') or not size:
        raise ValueError(f'{path} is no Radiance picture')
    high, wide, i = int(size[1]), int(size[2]), size.end()
    for y in range(high):
        if data[i:i + 2] != b'\2\2':
            raise ValueError(f'{path}: line {y} is written in another way')
        i, line = i + 4, []
        for _ in range(4):
            part = bytearray()
            while len(part) < wide:
                n, i = data[i], i + 1
                if n > 128:
                    part += data[i:i + 1] * (n - 128)
                    i += 1
                else:
                    part += data[i:i + n]
                    i += n
            line.append(part)
        if y % every == 0:
            yield y / high, [(r * s, g * s, b * s) for r, g, b, e in zip(*line) for s in ((2.0 ** (e - 136)) if e else 0.0,)]


def look(path):
    """What the upper half of it holds, and what is wrong with it."""
    total, n, dark, top = [0.0] * 3, 0, 0, 0.0
    for y, line in rows(path):
        if y >= 0.5:
            break
        for c in line:
            for k in range(3):
                total[k] += c[k]
            top, dark, n = max(top, *c), dark + (max(c) <= 0), n + 1
    mean = [t / n for t in total]
    light = 0.2126 * mean[0] + 0.7152 * mean[1] + 0.0722 * mean[2]
    wrong = [w for w, bad in ((f'its mean light is {light:.3g}', not MEAN[0] < light < MEAN[1]), (f'{dark} of {n} spots are black', dark > n * 0.001)) if bad]
    return {'picture': Path(path).stem, 'mean': [round(v, 1) for v in mean], 'brightest': round(top, 1), 'wrong': wrong}
