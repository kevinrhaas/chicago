"""The "Look closer" photograph plate: the Library of Congress Detroit Publishing print of the Pullman
residence (det 4a08065, between 1890 and 1901, no known restrictions; data/sources/assets/
pullman_1729_photo_t1880/), laid over 1904-pullman-match's first frame so the dissolve lines up.
Scale 1.30 and offset (324, -4) were found by edge correlation against that frame (2026-12-17).
A reshoot of 1904-pullman-match from its job keeps the camera, so the plate stays valid; check the
blend (--check) after any change to the take.

    python3 make_plate.py OUT.png [--check FRAME0.png BLEND.jpg]
"""
import sys
from pathlib import Path
from PIL import Image

HERE = Path(__file__).resolve().parent
PHOTO = HERE.parents[2] / 'data/sources/assets/pullman_1729_photo_t1880/loc_det_4a08065_pullman_residence.jpg'
SCALE, DX, DY = 1.30, 324, -4

photo = Image.open(PHOTO).convert('RGB')
photo = photo.resize((round(photo.width * SCALE), round(photo.height * SCALE)), Image.LANCZOS)
plate = Image.new('RGB', (1920, 1080), (7, 13, 24))
plate.paste(photo, (DX, DY))
plate.save(sys.argv[1])
if '--check' in sys.argv:
    i = sys.argv.index('--check')
    frame = Image.open(sys.argv[i + 1]).convert('RGB').resize((1920, 1080))
    Image.blend(frame, plate, 0.5).save(sys.argv[i + 2])
