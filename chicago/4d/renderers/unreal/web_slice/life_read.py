"""What the tests of the people read for themselves: where a walker is, and the poses in a figure's file."""
import collections
import math

import numpy as np


def where(w, t):
    """The round of one walker, worked out here from docs/unreal/TILES.md and not from the exporter's code."""
    x, go, out = (t + w['start_s']) % w['round_s'], w['length_m'] / w['speed_m_s'], math.degrees(math.atan2(w['to'][0] - w['from'][0], w['to'][1] - w['from'][1]))
    s, t_, rest, face = w['from'], w['to'], w['rest_at_to_s'], out
    if x >= go + rest:
        x, s, t_, rest, face = x - go - rest, w['to'], w['from'], w['rest_at_from_s'], out + 180
    k, u = min(1, x / go), min(1, max(0, (x - go - rest + w['turn_s']) / w['turn_s']))
    return s[0] + (t_[0] - s[0]) * k, s[1] + (t_[1] - s[1]) * k, face + (180 if w['turns'] == 'right' else -180) * u * u * (3 - 2 * u), x < go


def turn(q):
    x, y, z, w = q.T
    return np.stack([1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w),
                     2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)], -1).reshape(-1, 3, 3)


def still(g):
    """Every node's matrix in a file's own pose."""
    return played(g, None)[1][0]


def played(g, name):
    """times, and every node's matrix at each: [time, node, 4, 4]."""
    an = next(x for x in g.j['animations'] if x['name'] == name) if name else {'channels': []}
    times = max((g.real(s['input'])[:, 0] for s in an['samplers']), key=len) if name else np.zeros(1)
    nodes, moves = g.j['nodes'], collections.defaultdict(dict)
    for c in an['channels']:
        s = an['samplers'][c['sampler']]
        t, v = g.real(s['input'])[:, 0], g.real(s['output'])
        moves[c['target']['node']][c['target']['path']] = np.stack([np.interp(times, t, v[:, k]) for k in range(v.shape[1])], -1)
    parent = {c: i for i, nd in enumerate(nodes) for c in nd.get('children', [])}
    out = np.zeros((len(times), len(nodes), 4, 4))
    ready = set()

    def fill(i):
        if i in ready:
            return
        nd, n = nodes[i], len(times)
        if 'matrix' in nd:
            own = np.broadcast_to(np.array(nd['matrix']).reshape(4, 4).T, (n, 4, 4))
        else:
            get = lambda k, d: moves[i].get(k, np.broadcast_to(np.array(nd.get(k, d), float), (n, len(d))))
            q = get('rotation', (0, 0, 0, 1))
            own = np.zeros((n, 4, 4))
            own[:, :3, :3] = turn(q / np.linalg.norm(q, axis=1, keepdims=True)) * get('scale', (1, 1, 1))[:, None, :]
            own[:, :3, 3], own[:, 3, 3] = get('translation', (0, 0, 0)), 1
        if i in parent:
            fill(parent[i])
            own = out[:, parent[i]] @ own
        out[:, i] = own
        ready.add(i)
    for i in range(len(nodes)):
        fill(i)
    return times, out
