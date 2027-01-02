"""Where a group of trees, lamps or posts changes its detail in Unreal, and the one number that brings it to where the web's does.

The web changes a piece at a distance and nothing else. Unreal (HierarchicalInstancedStaticMesh.cpp, 5.8) reckons with the piece's size, by the middle
between the group's smallest and largest scale, and it changes a whole cluster at once, when its nearest edge is that far: a piece comes the
cluster's half width later. How wide a cluster is follows from the corners of the mesh. A heavy one is a cluster by itself. A light one
stands in leaves of up to 8192 corners; and of a level with few corners the engine keeps a whole branch of its tree together. So the tree is built here
as the engine builds it, from the same places, and nothing about it is guessed.
"""
import math

WEB_LENS = 1 / math.tan(math.radians(55) / 2)      # the web's eye sees 55 degrees from top to bottom (the walk of the app, 85.6 degrees across at 16:9, is the same)
TOGETHER = 8192                                    # foliage.MinVertsToSplitNode: fewer corners than this stay together
LEAF_MAX = 1024                                    # DesiredInstancesPerLeaf, and FClusterBuilder::Init: the most pieces in one leaf
BRANCHES = 16                                      # foliage.SplitFactor, and foliage.MaxOcclusionQueriesPerComponent
ASKED, ASKED_LEAST = 256, 6                        # foliage.MinInstancesPerOcclusionQuery, foliage.MinOcclusionQueriesPerComponent
REACH_M = 200                                      # farther changes are not weighed: nobody sees them, and they would pull the near ones too close

FAR_M = 100
EARLY, EARLY_FAR = 0.1, 0.5                        # the share of pieces that may change sooner than on the web
LEAST = 0.25
SIDES = [math.cos(math.radians(45 * i)) for i in range(8)]


def boxes(rows, low, high):
    """Each piece's upright box, from the mesh's own: its middle and half its size."""
    mid, half, out = [(a + b) / 2 for a, b in zip(low, high)], [(b - a) / 2 for a, b in zip(low, high)], []
    for r in rows:
        x, y, z, w = r[3:7]
        turn = ((1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)), (2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)),
                (2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)))
        out.append((tuple(r[i] + sum(turn[i][k] * r[7 + k] * mid[k] for k in range(3)) for i in range(3)), tuple(sum(abs(turn[i][k] * r[7 + k]) * half[k] for k in range(3)) for i in range(3))))
    return out


def split(points, most):
    """FClusterBuilder::Split: halved along the longest side until no part holds more than `most`."""
    done, todo = [], [list(range(len(points)))]
    while todo:
        part = todo.pop()
        if len(part) <= most:
            done.append(part)
            continue
        sides = [max(points[i][k] for i in part) - min(points[i][k] for i in part) for k in range(3)]
        axis = max(range(3), key=lambda k: (sides[k], -k))
        part.sort(key=lambda i: points[i][axis])
        half = len(part) // 2
        if len(part) % 2 and points[part[half]][axis] - points[part[half - 1]][axis] < points[part[half + 1]][axis] - points[part[half]][axis]:
            half += 1
        todo += [part[:half], part[half:]]
    return done


def tree(rows, low, high, corners):
    """FClusterBuilder::BuildTree: its root, each node as (pieces, middle, half width, branches). `corners`: of the finest level."""
    n, own = len(rows), boxes(rows, low, high)
    most = min(LEAF_MAX, max(1, TOGETHER // max(1, corners)))
    if n // most < BRANCHES:
        most = min(LEAF_MAX, max(1, n // BRANCHES))
    asked = min(BRANCHES, n // ASKED)
    asked = asked if asked >= ASKED_LEAST or n // ASKED >= BRANCHES else 0
    points, nodes, each = [r[:3] for r in rows], [([i], m, h, ()) for i, (m, h) in enumerate(own)], most
    first = True
    while first or len(nodes) > 1:
        if each > 2 and asked and len(nodes) // each <= asked:
            each, asked = max(2, (len(nodes) + asked - 1) // asked), 0
        made = []
        for part in split(points, each):
            of = [nodes[i] for i in part]
            lo, hi = ([f(m[k] + s * h[k] for _, m, h, _ in of) for k in range(3)] for f, s in ((min, -1), (max, 1)))
            made.append(([i for p, *_ in of for i in p], tuple((a + b) / 2 for a, b in zip(lo, hi)), tuple((b - a) / 2 for a, b in zip(lo, hi)), () if first else tuple(of)))
        nodes, points, each, first = made, [m for _, m, _, _ in made], BRANCHES, False
    return nodes[0]


def changing(root, corners):
    """The clusters that leave a level of `corners` corners together (Traverse, bShouldGroup): (pieces, middle, half width)."""
    out, todo, whole = [], [root], TOGETHER // corners if corners else 2
    while todo:
        pieces, mid, half, branches = todo.pop()
        if not branches or len(pieces) < whole:
            out.append((pieces, mid, math.hypot(*half)))
        else:
            todo += branches
    return out


def size_of(rows):
    """What the engine takes for the size of every piece of the group."""
    return max((min(s) + max(s)) / 2 for s in ([r[k] for r in rows] for k in (7, 8, 9)))


def scale(rows, low, high, corners, distances):
    """InstanceLODDistanceScale for one group of pieces, `rows` of x, y, z, turn (4) and scale (3), in metres; `low` and `high` the mesh's own box, `corners` of each
    level, `distances` where the web changes to each.

    One number has to serve every change. For each the number is worked out with which nine in ten pieces, seen from all sides, change no sooner than on the web
    (past FAR_M half of them: there a tree that keeps its near leaves is darker than the web's, and nobody sees a shape change). The largest serves."""
    size = size_of(rows)
    if size <= 0:
        return 1.0
    asked, root = [0.0], None
    for k, d in enumerate(distances):
        if 0 < d <= REACH_M:
            root = root or tree(rows, low, high, corners[0])
            later = sorted(half - math.hypot(rows[i][0] - mid[0], rows[i][2] - mid[2]) * side for pieces, mid, half in changing(root, corners[k - 1]) for i in pieces for side in SIDES)
            asked.append(1 - later[int(len(later) * (EARLY_FAR if d >= FAR_M else EARLY))] / d)
    return (max(LEAST, *asked) if root else 1.0) / size
