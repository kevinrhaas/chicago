#!/usr/bin/env python3
"""cut.py FILMS_DIR CARDS_DIR MUSIC OUT.mp4 — the 4D Chicago trailer (T-3744; T-4104 recut: people
first, the years with 1871 as The Great Fire, the fire street, weather and night, a jaunt, three trains,
a beat of the 1812 battle, then the title).

Each segment is cut to 1920x1080/24 with its card laid over it, faded from and to black where it
says so; the segments are joined and the complete main title theme laid under them."""
import json, os, subprocess, sys
films, cards, music, out = sys.argv[1:5]
W, H, FPS = 1920, 1080, 24
# (source film or None for black, start in source, length, card, card in, card out, fade in, fade out)
T = [
 (None,                    0,   2.6, 'c-open',  0.4, 2.0, 0,   0),
 ('1904-greeting',         1.5, 9.5, 'c-meet',  0.8, 5.2, 0.6, 0.4),   # walk up, the outline, the greeting, the card
 ('1812-fort-fly',         0.4, 4.0, 'y-1812',  0.5, 3.3, 0.5, 0.3),
 ('1835-forks-fly',        0.5, 4.0, 'y-1835',  0.4, 3.3, 0.3, 0.3),
 ('1904-prairie-walk',     3.0, 4.0, 'y-1904',  0.4, 3.3, 0.3, 0.3),
 ('1871-dearborn-madison', 1.0, 4.0, 'y-1871',  0.4, 3.6, 0.3, 0),
 ('1871-fire-firemen',     1.5, 5.0, None,      0,   0,   0,   0.3),
 ('1904-rain',             1.0, 3.0, None,      0,   0,   0.3, 0),
 ('1904-snowfall',         6.0, 4.0, None,      0,   0,   0,   0),
 ('1904-night-people',     2.0, 3.5, None,      0,   0,   0,   0),
 ('1835-moon',             6.0, 3.5, None,      0,   0,   0,   0.3),
 ('1871-jaunt-flyin',      2.5, 4.5, None,      0,   0,   0.3, 0.3),
 ('1871-lakefront-train',  8.0, 3.5, None,      0,   0,   0.3, 0),    # the Illinois Central on the lake-front trestle
 ('1871-train-ride',       3.0, 3.5, None,      0,   0,   0,   0),
 ('1871-engine-cab',       4.0, 3.0, None,      0,   0,   0,   0.3),
 ('1812-battle',           4.5, 3.5, None,      0,   0,   0.3, 0.5),
]
total = sum(t[2] for t in T)
# The theme swells again in its last four seconds as if to begin over (Kevin, 2026-11-24): the trailer
# ends before that, faded out over the held title card.
DUR = min(float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',music])), 70.2)
TITLE = DUR - total
T.append((None, 0, TITLE, 'c-title', 0.4, TITLE - 1.6, 0, 1.4))
os.makedirs('seg', exist_ok=True)
segs = []
for i, (src, ss, ln, card, cin, cout, fin, fout) in enumerate(T):
    seg = f'seg/{i:02d}.mp4'
    args = ['ffmpeg', '-v', 'error', '-y']
    if src:
        f = os.path.join(films, src + '.mp4')
        d = float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',f]))
        start = ss if ss >= 0 else d + ss
        args += ['-ss', f'{start:.3f}', '-t', f'{ln:.3f}', '-i', f]
        v = f'[0:v]scale={W}:{H}:force_original_aspect_ratio=increase:flags=lanczos,crop={W}:{H},fps={FPS},setsar=1,tpad=stop_mode=clone:stop_duration={ln:.3f},trim=duration={ln:.3f}'
    else:
        args += ['-f', 'lavfi', '-t', f'{ln:.3f}', '-i', f'color=c=0x070d18:s={W}x{H}:r={FPS}']
        v = '[0:v]setsar=1'
    if fin: v += f',fade=t=in:st=0:d={fin}'
    if fout: v += f',fade=t=out:st={ln - fout:.3f}:d={fout}'
    v += '[base]'
    if card:
        args += ['-loop', '1', '-t', f'{ln:.3f}', '-i', os.path.join(cards, card + '.png')]
        fc = f'{v};[1:v]format=rgba,fade=t=in:st={cin}:d=0.6:alpha=1,fade=t=out:st={cout}:d=0.5:alpha=1[c];[base][c]overlay=0:0:shortest=1,format=yuv420p[o]'
    else:
        fc = f'{v};[base]format=yuv420p[o]'
    args += ['-filter_complex', fc, '-map', '[o]', '-t', f'{ln:.3f}', '-r', str(FPS), '-c:v', 'libx264', '-crf', '16', '-preset', 'fast', seg]
    subprocess.check_call(args); segs.append(seg)
open('seg/list.txt', 'w').write(''.join(f"file '{os.path.basename(s)}'\n" for s in segs))
subprocess.check_call(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', 'seg/list.txt', '-i', music,
    '-filter_complex', f'[1:a]atrim=0:{DUR:.2f},afade=t=out:st={DUR - 2.4:.2f}:d=2.4[a]', '-map', '0:v', '-map', '[a]',
    '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-crf', '22', '-preset', 'slow',
    '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', '-shortest', out])
print(out, total + TITLE, os.path.getsize(out))
