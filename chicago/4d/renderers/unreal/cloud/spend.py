#!/usr/bin/env python3
"""What the build machines have cost, held under the owner's limits (2026-12-27: $10 for the
first Linux builds, $25 for the first Windows builds).

A machine is entered at the most it can cost (its rate for its whole time limit) before it is
made, and corrected to the hours it ran once it is gone, so a lost run can only overcount.

  spend.py reserve LEDGER --platform Linux --model SPOT --name N   exits 1 past the limit
  spend.py close   LEDGER --name N --hours 2.4
  spend.py report  LEDGER
"""
import argparse
import json
from pathlib import Path
import sys

LIMITS = {'Linux': 10.0, 'Win64': 25.0}
MAX_HOURS = {'Linux': 5.5, 'Win64': 8.0}
# Dollars an hour in us-central1, read 2026-12-27: machine, Windows licence, disk and address.
RATES = {
    ('Linux', 'SPOT'): 0.173984 + 300*0.000136986 + 0.0025,
    ('Linux', 'STANDARD'): 0.726384 + 300*0.000136986 + 0.005,
    ('Win64', 'SPOT'): 0.173984 + 16*0.046 + 400*0.000136986 + 0.0025,
    ('Win64', 'STANDARD'): 0.726384 + 16*0.046 + 400*0.000136986 + 0.005,
}


def spent(rows, platform):
    return sum(r['cost'] for r in rows if r['platform'] == platform)


def reserve(rows, platform, model, name):
    """The rows with this machine entered at its most, or None when that could pass the limit."""
    most = RATES[platform, model]*MAX_HOURS[platform]
    if spent(rows, platform) + most > LIMITS[platform]:
        return None
    return rows + [{'name': name, 'platform': platform, 'model': model, 'cost': round(most, 2), 'open': True}]


def close(rows, name, hours):
    out = []
    for r in rows:
        if r['name'] == name and r.get('open'):
            hours = min(max(hours, 0), MAX_HOURS[r['platform']])
            r = {**r, 'hours': round(hours, 2), 'cost': round(RATES[r['platform'], r['model']]*hours, 2), 'open': False}
        out.append(r)
    return out


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('action', choices=('reserve', 'close', 'report'))
    parser.add_argument('ledger', type=Path)
    parser.add_argument('--platform', choices=LIMITS)
    parser.add_argument('--model', choices=('SPOT', 'STANDARD'), default='SPOT')
    parser.add_argument('--name')
    parser.add_argument('--hours', type=float)
    args = parser.parse_args()
    rows = json.loads(args.ledger.read_text()) if args.ledger.exists() else []
    if args.action == 'reserve':
        rows = reserve(rows, args.platform, args.model, args.name)
        if rows is None:
            sys.exit(f'Not started: this build could pass the ${LIMITS[args.platform]:.0f} limit for {args.platform}.')
    elif args.action == 'close':
        rows = close(rows, args.name, args.hours)
    if args.action != 'report':
        args.ledger.write_text(json.dumps(rows, indent=1)+'\n')
    for platform, limit in LIMITS.items():
        print(f'{platform}: ${spent(rows, platform):.2f} of ${limit:.0f}')


if __name__ == '__main__':
    main()
