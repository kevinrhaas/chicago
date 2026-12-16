"""Additional directory readings for surveyed Woodlawn and Hyde Park lots.

The build reads the reviewed CSV only. With the original Newberry PDF as
argument this module prints OCR leads to check against the scan by eye.
"""
import csv
from pathlib import Path
import re

SOURCE = 'lakeside_1892_woodlawn'
CHECKS = Path(__file__).resolve().parents[1] / 'docs/RESEARCH/worlds-fairs/1893/woodlawn_address_checks.csv'


def address_checks():
    """Return an address citation or a recorded absence of confirmation."""
    checks = {}
    with CHECKS.open(encoding='utf-8', newline='') as f:
        for row in csv.DictReader(f):
            key = row['route'], row['number']
            leaf = row['lakeside_leaf']
            if key in checks or (leaf and not key[1].isdigit()):
                raise ValueError(f'Check Woodlawn directory reading for {key}')
            checks[key] = (SOURCE, f'1892 Lakeside directory, PDF leaf {leaf}') if leaf else None
    return checks


def leads(pdf):
    """Locate noisy OCR forms including broken numbers and hyphenated avenues."""
    by_number = {}
    for route, number in address_checks():
        # Check all the doors of shared envelopes, keeping their common key.
        first, _, end = number.partition('-')
        last = first[:-len(end)] + end if end else first
        for door in range(int(first), int(last)+1, 2):
            by_number.setdefault(str(door), []).append((route, number))
    digits = str.maketrans('sgbqoilz', '59690112')
    for leaf in range(48, 845):
        words = pdf[leaf - 1].get_text('words')
        parts = [re.sub('[^a-z0-9]', '', w[4].lower()) for w in words]
        offsets = [i for i, part in enumerate(parts) for _ in part]
        text = ''.join(parts)
        for match in re.finditer('(?=([56gsb][0-9gqboilzs]{3}))', text):
            door = match[1].translate(digits)
            for route, number in by_number.get(door, ()):
                street = route.split('_')[0]
                # Allow a few stray characters from neighboring columns.
                for i in range(match.end(1), match.end(1)+4):
                    fragment = text[i:i+len(street)]
                    prefix = fragment[:3].replace('mat', 'mad').replace('kin', 'kim')
                    if street[:3] == prefix or sum(a == b for a, b in zip(street, fragment)) >= 4:
                        x, y = words[offsets[match.start()]][:2]
                        yield route, number, door, leaf, round(x, 2), round(y, 2)
                        break


if __name__ == '__main__':
    import sys
    import pymupdf  # Optional, used only to repeat the archival search.

    with pymupdf.open(sys.argv[1]) as pdf:
        writer = csv.writer(sys.stdout, lineterminator='\n')
        writer.writerow(('route', 'number', 'door', 'lakeside_leaf', 'x_pt', 'y_pt'))
        writer.writerows(leads(pdf))
