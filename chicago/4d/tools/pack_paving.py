"""Lossless paving encoding shared by the 1933 compiler and the 1893 publisher."""
from base64 import b64encode


def pack_deltas(values, stride):
    """Zigzag and unsigned LEB128. East and north have independent previous values."""
    output = bytearray()
    previous = [0]*stride
    for index, value in enumerate(values):
        lane = index % stride
        delta = value - previous[lane]
        previous[lane] = value
        n = delta*2 if delta >= 0 else -delta*2-1
        while n > 127:
            output.append((n & 127) | 128)
            n >>= 7
        output.append(n)
    return b64encode(output).decode('ascii')


def pack_walk(walk):
    """Encode one text layer without re-meshing or changing any other fields."""
    packed = walk.copy()
    packed['delta_cm'] = pack_deltas(map(int, packed.pop('en_cm').split()), 2)
    packed['delta_triangles'] = pack_deltas(map(int, packed.pop('triangles').split()), 1)
    return packed
