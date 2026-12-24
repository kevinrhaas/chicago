#!/usr/bin/env python3
"""Trailer recut 2026-12-17: Portage main theme throughout, cuts on the bar. Updated 2026-12-24: the ball game,
the Wild West, fireworks and the fairs at night (8 bars after the Sky Ride).

python3 cut.py [--only N,N] [--draft]   -> /tmp/trl/out/trailer.mp4
"""
import json, os, subprocess, sys

EV = os.environ.get('TRAILER_EV', '/tmp/ev/trailer-1217')  # chicago-evidence trailer-1217/ (sparse clone)
P = EV + '/plates/'
# Kevin 2026-12-17: the locked trailer is drawn in Ultra. The 16 Dec archive plates were not; their Ultra
# reshoots (same jobs, jobs/*.job.json) go in takes-ultra/ under the same names and replace them.
if os.path.isdir(EV + '/takes-ultra'):
    P = EV + '/takes-ultra/'
T = EV + '/takes/'
F = os.environ.get('TRAILER_F', '/tmp/f4176/scratch/films-4176/films/')  # branch films-4176-out scratch/films-4176/films/
TRL = os.environ.get('TRAILER_WORK', '/tmp/trl')  # cards/, words/, photo-plate-pullman.png, theme.mp3, out/
Q = EV + '/takes/'  # round-2 takes (Mac): q-*.mp4 quick shots, 1933-sky-ride, 1904-pullman-match
# 24 Dec update (owner: ball game, Wild West, fireworks, lit night shots): chicago-evidence trailer-1224/takes/
N = os.environ.get('TRAILER_NEW', os.path.join(os.path.dirname(EV), 'trailer-1224', 'takes')) + '/'
C = TRL + '/cards/'
OUT = TRL + '/out'
os.makedirs(OUT + '/seg', exist_ok=True)

BEAT = 60 / 140
BAR = 4 * BEAT
GRADE = 'eq=contrast=1.04:saturation=1.06'


def clip(src, start, dur, speed=1.0):
    return dict(src=src, start=start, dur=dur, speed=speed)


def card(png, tin, tout, fin=0.5, fout=0.4):
    return dict(png=png, tin=tin, tout=tout, fin=fin, fout=fout)


def year(y, dur, fin=0.4, fout=0.3):
    return card(C + 'y-%s.png' % y, 0.15, dur, fin, fout)


# section ends on the trimmed music timeline (bars of 1.714 s)
segs = []


def seg(dur, clips, cards=(), **kw):
    segs.append(dict(dur=dur, clips=list(clips), cards=list(cards), **kw))


b = BAR
SKY_START = 3.0  # Sky Ride take: tower pass with a rocket car, then out over the lagoon
# 1 cold open: moonlit 1835 river
seg(4 * b, [clip(F + 't33-river-moon-1835.mp4', 1.0, 4 * b, 0.875)],
    [card(C + 'c-past.png', 0.9, 3.4), card(C + 'c-never.png', 3.7, 6.4)], fadein=2.0)  # Kevin r2: no year on the first card
# 2 the land
seg(2 * b, [clip(T + '1812-land-low.mp4', 1.0, 2 * b)], [card(C + 'c-land.png', 0.4, 3.2), year(1812, 2 * b)])
# 3 the river
seg(2 * b, [clip(T + '1871-river-sweep.mp4', 0.5, 2 * b)], [card(C + 'c-river.png', 0.3, 3.2), year(1871, 2 * b)])
# 4 the streets, across two years
seg(2 * b, [clip(P + '1835-tremont.mp4', 0.1, b), clip(P + '1871-a_street.mp4', 0.4, b)],
    [card(C + 'c-streets.png', 0.3, 3.2), card(C + 'y-1835.png', 0.15, b - 0.05, 0.3, 0.2),
     card(C + 'y-1871.png', b + 0.05, 2 * b, 0.2, 0.3)])
# 5 the buildings
seg(2 * b, [clip(P + '1893-republic.mp4', 0.2, 2 * b)], [card(C + 'c-buildings.png', 0.3, 3.2), year('1893p', 2 * b)])
# 6 the people
seg(3 * b, [clip(T + '1904-coach-reshoot.mp4', 1.6, 3 * b)], [card(C + 'c-people.png', 0.5, 4.6), year(1904, 3 * b)])
# 7 the businesses: one plate a beat
biz = [('storefront', 0.5), ('goods', 0.5), ('shoppers', 0.5), ('walkEast', 1.0), ('deck', 0.5), ('a_street', 3.0)]
seg(6 * BEAT, [clip(P + '1871-%s.mp4' % n, st, BEAT) for n, st in biz],
    [card(C + 'c-business.png', 0.2, 6 * BEAT - 0.1, 0.35, 0.3), year(1871, 6 * BEAT, 0.3, 0.3)])
# 8 Kevin r2: the names come back with a quick shot of each, accelerating; Ball grounds is one of the list
# 24 Dec: the ball grounds now show the game being played (White Stockings v Boston, 29 Sep 1871)
BALL_STAND, BALL_GAME = 3.8, 2.0  # stand: the field opens beyond the crowd; game: the hit lands mid-shot
WALL = [('Parks', P + '1871-park.mp4', 0.5), ('Hospitals', P + '1871-hospital.mp4', 0.5),
        ('Fire stations', P + '1871-firehouse.mp4', 0.5), ('Museums', Q + 'q-museum.mp4', 0.5),
        ('Churches', Q + 'q-church.mp4', 0.5), ('Railroads', F + 't27-train-side.mp4', 2.0),
        ('Markets', Q + 'q-market.mp4', 0.5), ('Stables', Q + 'q-stable.mp4', 0.5),
        ('Theatres', T + '1871-opera-inside.mp4', 1.0), ('Wharves', P + '1871-pier.mp4', 0.5),
        ('Grain elevators', Q + 'q-elevator.mp4', 0.5), ('Bridges', F + 't29-horse-car-bridge.mp4', 2.0),
        ('Lumber yards', P + '1871-wood.mp4', 0.5), ('Printers', Q + 'q-printer.mp4', 0.5),
        ('Coachmen', P + '1904-coach.mp4', 1.0), ('Hotels', T + '1871-palmer-stairs.mp4', 2.0),
        ('Schools', Q + 'q-school.mp4', 0.5), ('Ball grounds', N + '1871-ball-stand.mp4', BALL_STAND)]
WALL_DUR = 18 * BEAT


def wall_times(n=len(WALL), total=WALL_DUR, first=0.80, last_hold=0.55):
    """Shot lengths shrinking geometrically, the last name held a touch; whole frames."""
    rest = total - last_hold
    lo, hi = 0.5, 1.0
    for _ in range(60):
        r = (lo + hi) / 2
        tot = sum(first * r ** k for k in range(n - 1))
        lo, hi = (r, hi) if tot < rest else (lo, r)
    raw = [first * r ** k for k in range(n - 1)] + [last_hold]
    raw = [x * total / sum(raw) for x in raw]
    out, t = [], 0.0
    for x in raw:
        f0, f1 = round(t * 24), round((t + x) * 24)
        out.append((f1 - f0) / 24)
        t += x
    return out


seg(WALL_DUR, [clip(src, st, d) for (w, src, st), d in zip(WALL, wall_times())],
    [card(C + 'c-shade.png', 0, WALL_DUR, 0.2, 0)], wall=True)
# 9 ball game: The events.
seg(2 * b, [clip(N + '1871-ball-game.mp4', BALL_GAME, 2 * b)], [card(C + 'c-events.png', 0.1, 1.9, 0.3, 0.4), year(1871, 2 * b)])
# 10 garrison column from Fort Dearborn
seg(2 * b, [clip(F + 't31-garrison-column.mp4', 2.5, 2 * b)], [year(1812, 2 * b)])
# 11 the 1893 fair sweep
seg(2 * b, [clip(T + '1893-fair-sweep.mp4', 3.0, 2 * b)], [year('1893p', 2 * b)])
# 12 one Ferris shot
seg(b, [clip(T + '1893-ferris.mp4', 3.0, b)], [year('1893p', b, 0.2, 0.2)])
# 13 Firestone, short
seg(b, [clip(T + '1933-firestone.mp4', 5.0, b)], [year('1933p', b, 0.2, 0.2)])
# 14-16 the Great Fire: barn, afire, city air
# Kevin r2: one fewer fire sweep; the 1933 Sky Ride fly-through over the fair in its place
seg(3.4, [clip(P + '1871-barn.mp4', 0.0, 3.4)], [year(1871, 3.4)])
seg(2.0, [clip(P + '1871-afire.mp4', 0.0, 2.0)], [year(1871, 2.0, 0, 0.2)])
seg(58.29 - 55.71 + 0.6, [clip(Q + '1933-sky-ride.mp4', SKY_START, 58.29 - 55.71 + 0.6)], [year('1933p', 3.18, 0.3, 0.3)])
# 24 Dec: the shows and the fairs after dark, 8 bars (the music's 46.12-59.85 s phrase plays once more under them)
SHOWS = [('1893-wild-west-orbit', 3.0, b, '1893p'), ('1893-wild-west-rail', 0.4, b, '1893p'),
         ('1893-fireworks-court', 0.0, 2 * b, '1893p'), ('1893-court-night', 6.0, b, '1893p'),
         ('1893-ferris-night', 1.0, b, '1893p'), ('1893-fireworks-shore', 0.9, b, '1893p'),
         ('1933-dusk', 4.5, b, '1933p')]
for k, (take, st, d, y) in enumerate(SHOWS):
    cards = [year(y, d, 0.2 if k else 0.3, 0.2)]
    if take == '1893-fireworks-court':
        cards.insert(0, card(C + 'c-dark.png', 0.3, 2 * b - 0.2, 0.4, 0.4))
    seg(d, [clip(N + take + '.mp4', st, d)], cards)
SHOW_BARS = 8
# 17 sources over the lighthouse (music repeat begins)
seg(2 * b, [clip(P + '1835-lighthouse.mp4', 0.3, 2 * b)], [card(C + 'c-sources.png', 0.3, 3.3), year(1835, 2 * b)])
# 18 look closer: photograph -> the same view in the app -> the move (Kevin r2: the Pullman house, LoC c.1890s)
seg(3 * b, [], [card(C + 'c-closer.png', 0.3, 2.1), card(C + 'y-1890s.png', 0.15, 1.9, 0.4, 0.4),
               card(C + 'y-1904.png', 2.4, 3 * b, 0.4, 0.3)], photo=True)
# 19 today: pivot scan with the weather
seg(2 * b, [clip(T + 'today-pivot.mp4', 4.3, 2 * b)], [])
# 20-22 1933 (Kevin r2, 09:38 CT): the Midway, up to the Flying Turns sign, then aboard a coaster
seg(b, [clip(T + '1933-midway-dolly.mp4', 0.5, b, 1.75)], [year('1933p', b, 0.3, 0)])
seg(b, [clip(Q + '1933-turns-approach.mp4', 4.6, b, 1.6)], [year('1933p', b, 0, 0)])
seg(b, [clip(Q + '1933-turns-ride.mp4', 6.4, b, 1.6)], [year('1933p', b, 0, 0.2)])
# 22 cloudburst: your move
seg(2 * b, [clip(P + '1904-cloudburst.mp4', 0.0, 2 * b, 0.875)], [card(C + 'c-explore.png', 0.4, 3.3), year(1904, 2 * b)])  # Kevin r2: not Your move twice
# 23 title
# Kevin r2 (10:55 CT): the music must end before its rise; the title is shorter and stays up to the last frame
TITLE = 4.8
seg(TITLE, [], [card(C + 'c-title.png', 0.3, TITLE, 0.9, 0)], title=True)


def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode:
        sys.stderr.write(r.stderr[-3000:])
        raise SystemExit('ffmpeg failed')


def wall_overlays(fc, base, idx, dur):
    """Kevin r2: each name pops into the grid as its shot cuts in; all fade together at the end. No glide."""
    meta = json.load(open(TRL + '/words/words.json'))
    words, sizes = meta['words'], meta['sizes']
    gap, rowh = 64, 112
    rows = [words[0:5], words[5:10], words[10:14], words[14:18]]
    pos = {}
    for r, row in enumerate(rows):
        width = sum(sizes[w][0] for w in row) + gap * (len(row) - 1)
        x = (1920 - width) // 2
        for w in row:
            pos[w] = (x, int(540 - 46 + (r - 1.5) * rowh))
            x += sizes[w][0] + gap
    starts, t = [], 0.0
    for d in wall_times():
        starts.append(t); t += d
    inputs = []
    cur = base
    for i, w in enumerate(words):
        t0 = starts[i]
        png = TRL + '/words/%02d.png' % i
        inputs += ['-loop', '1', '-t', '%.3f' % dur, '-i', png]
        lbl = 'w%d' % i
        x0, y0 = pos[w]
        fc.append('[%d:v]format=rgba,fade=t=in:st=%.3f:d=0.12:alpha=1,fade=t=out:st=%.3f:d=0.25:alpha=1[%s]'
                  % (idx, t0, dur - 0.3, lbl))
        fc.append("[%s][%s]overlay=x=%d:y=%d:enable='gte(t,%.3f)'[%s_o]" % (cur, lbl, x0, y0, t0, lbl))
        cur = lbl + '_o'
        idx += 1
    return inputs, cur, idx


def render(i, s, draft):
    out = '%s/seg/%02d.mp4' % (OUT, i + 1)
    dur = s['dur']
    inputs, fc, idx = [], [], 0
    labels = []
    if s.get('title'):
        inputs += ['-f', 'lavfi', '-t', '%.3f' % dur, '-i', 'color=0x070d18:s=1920x1080:r=24']
        fc.append('[0:v]format=yuv420p[base]')
        idx = 1
    elif s.get('photo'):
        inputs += ['-loop', '1', '-t', '2.5', '-framerate', '24', '-i', TRL + '/photo-plate-pullman.png']
        inputs += ['-t', '%.3f' % (dur - 1.6 + 0.2), '-i', Q + '1904-pullman-match.mp4']
        fc.append('[0:v]fps=24,format=yuv420p,setsar=1[ph]')
        fc.append('[1:v]fps=24,setpts=PTS-STARTPTS,format=yuv420p,setsar=1[mv]')
        fc.append('[ph][mv]xfade=transition=fade:duration=0.8:offset=1.6,trim=duration=%.3f,%s[base]' % (dur, GRADE))
        idx = 2
    else:
        for c in s['clips']:
            need = c['dur'] * c['speed'] + 0.3
            # Short plates (some are 0.5-1 s): start early enough to fill the shot; tpad below covers the rest.
            src_len = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of',
                                            'csv=p=0', c['src']], capture_output=True, text=True).stdout or 0)
            if src_len and c['start'] + c['dur'] * c['speed'] > src_len - 0.05:
                c = dict(c, start=max(0.0, src_len - 0.05 - c['dur'] * c['speed']))
            inputs += ['-ss', '%.3f' % c['start'], '-t', '%.3f' % need, '-i', c['src']]
            chain = '[%d:v]setpts=PTS-STARTPTS' % idx
            if c['speed'] != 1.0:
                chain += ',setpts=PTS/%.4f' % c['speed']
                chain += (',fps=24' if draft or c['speed'] > 1 else
                          ',minterpolate=fps=24:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1')
            chain += (',fps=24,tpad=stop_mode=clone:stop_duration=3,scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,setsar=1,'
                      'trim=duration=%.4f,setpts=PTS-STARTPTS,format=yuv420p[c%d]' % (c['dur'], idx))
            fc.append(chain)
            labels.append('[c%d]' % idx)
            idx += 1
        if len(labels) > 1:
            fc.append('%sconcat=n=%d:v=1:a=0,%s[base]' % (''.join(labels), len(labels), GRADE))
        else:
            fc.append('%s%s[base]' % (labels[0], GRADE))
    cur = 'base'
    for k, cd in enumerate(s['cards']):
        tin, tout = cd['tin'], min(cd['tout'], dur)
        inputs += ['-loop', '1', '-t', '%.3f' % dur, '-framerate', '24', '-i', cd['png']]
        f = '[%d:v]format=rgba' % idx
        if cd['fin'] > 0:
            f += ',fade=t=in:st=%.3f:d=%.3f:alpha=1' % (tin, cd['fin'])
        if cd['fout'] > 0:
            f += ',fade=t=out:st=%.3f:d=%.3f:alpha=1' % (tout - cd['fout'], cd['fout'])
        fc.append(f + '[k%d]' % k)
        fc.append("[%s][k%d]overlay=enable='between(t,%.3f,%.3f)'[o%d]" % (cur, k, tin, tout, k))
        cur = 'o%d' % k
        idx += 1
    if s.get('wall'):
        more, cur, idx = wall_overlays(fc, cur, idx, dur)
        inputs += more
    tail = []
    if s.get('fadein'):
        tail.append('fade=t=in:st=0:d=%.2f' % s['fadein'])
    if s.get('fadeout'):
        tail.append('fade=t=out:st=%.3f:d=%.2f' % (dur - s['fadeout'], s['fadeout']))
    tail.append('format=yuv420p')
    fc.append('[%s]%s,trim=duration=%.4f[v]' % (cur, ','.join(tail), dur))
    cmd = ['ffmpeg', '-v', 'error', '-y'] + inputs + ['-filter_complex', ';'.join(fc), '-map', '[v]', '-r', '24',
                                                       '-t', '%.4f' % dur, '-c:v', 'libx264', '-preset',
                                                       'veryfast' if draft else 'medium', '-crf', '16', out]
    run(cmd)
    return out


def music():
    out = OUT + '/music.m4a'
    src = TRL + '/theme.mp3'
    # 24 Dec: the 46.12-59.85 s phrase (8 bars) once more under the shows; the fade moves 8 bars later
    extra = SHOW_BARS * BAR
    fc = ('[0:a]atrim=1.55:59.85,asetpts=PTS-STARTPTS[a];[1:a]atrim=46.12:59.85,asetpts=PTS-STARTPTS[x];'
          '[2:a]atrim=46.12:74.24,asetpts=PTS-STARTPTS[b];'
          '[a][x]acrossfade=d=0.02:c1=tri:c2=tri[ax];[ax][b]acrossfade=d=0.02:c1=tri:c2=tri,'
          'loudnorm=I=-14:TP=-1.5:LRA=11,afade=t=out:st=%.3f:d=2.1:curve=qsin,aresample=48000[m]' % (81.5 + extra))
    run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-i', src, '-i', src, '-filter_complex', fc, '-map', '[m]',
         '-c:a', 'aac', '-b:a', '192k', out])
    return out


def manifest(path):
    """Every shot of the cut, for reshooting it exactly: trailer in/out, source take, start, length, speed, cards."""
    t, shots = 0.0, []
    for i, s in enumerate(segs):
        f0, f1 = round(t * 24), round((t + s['dur']) * 24)
        d = (f1 - f0) / 24
        clips, at = [], f0 / 24
        if s.get('photo'):
            clips = [{'take': 'photo-plate-pullman (LoC det 4a08065)', 'in': round(at, 3), 'length': 1.6},
                     {'take': '1904-pullman-match', 'start': 0.0, 'in': round(at + 1.6, 3), 'length': round(d - 1.6, 3), 'speed': 1.0}]
        for c in s['clips']:
            clips.append({'take': os.path.basename(c['src'])[:-4], 'start': round(c['start'], 3), 'in': round(at, 3),
                          'length': round(c['dur'], 3), 'speed': c['speed']})
            at += c['dur']
        cards = [{'card': os.path.basename(c['png'])[:-4], 'from': c['tin'], 'to': round(c['tout'], 3)} for c in s['cards'] if 'png' in c]
        shots.append({'segment': i + 1, 'in': round(f0 / 24, 3), 'out': round(f1 / 24, 3), 'clips': clips, 'cards': cards})
        t += s['dur']
    json.dump({'fps': 24, 'length': round(t, 3), 'shots': shots}, open(path, 'w'), indent=1)


def main():
    if '--manifest' in sys.argv:
        return manifest(sys.argv[sys.argv.index('--manifest') + 1])
    draft = '--draft' in sys.argv
    only = None
    if '--concat' in sys.argv and '--only' not in sys.argv:
        only = set()
    if '--only' in sys.argv:
        only = {int(x) for x in sys.argv[sys.argv.index('--only') + 1].split(',')}
    t = 0
    for s in segs:  # whole frames, boundaries rounded on the cumulative timeline
        f0, f1 = round(t * 24), round((t + s['dur']) * 24)
        t += s['dur']
        s['dur'] = (f1 - f0) / 24
    t = 0
    for i, s in enumerate(segs):
        print('%2d %6.2f-%6.2f' % (i + 1, t, t + s['dur']), flush=True)
        t += s['dur']
        if (only is None and '--concat' not in sys.argv) or (only and (i + 1) in only):
            render(i, s, draft)
    print('total %.2f' % t)
    if only is not None and '--concat' not in sys.argv:
        return
    m = music()
    lst = OUT + '/list.txt'
    open(lst, 'w').write(''.join("file 'seg/%02d.mp4'\n" % (i + 1) for i in range(len(segs))))
    run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', lst, '-i', m, '-map', '0:v', '-map',
         '1:a', '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'copy',
         '-shortest', '-movflags', '+faststart', OUT + '/trailer.mp4'])
    print('wrote', OUT + '/trailer.mp4')


if __name__ == '__main__':
    main()
