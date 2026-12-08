#!/usr/bin/env python3
"""hero.py FILMS_DIR OUT.mp4 — the home page's background: a silent montage, dissolve to dissolve,
whose last shot dissolves back into its first so the loop never jumps (T-3744).
T-4104: people first, a train, and the year shots made for it; a shot filmed with the interface
on (1904-greeting) is cropped to its middle so the background carries no chrome."""
import os, subprocess, sys
films, out = sys.argv[1:3]
W, H, FPS, X = 1920, 1080, 24, 1.0
# (film, start, length, crop) - crop is "w:h:x:y" of the 1920x1080 source, or None
S = [('1904-greeting', 1.0, 7.0, '1440:810:240:135'), ('1871-dearborn-madison', 1.0, 6.5, None),
     ('1871-fire-firemen', 2.0, 6.5, None), ('1871-lakefront-train', 5.5, 6.0, None),
     ('1835-moon', 3.0, 6.5, None), ('1812-fort-fly', 1.0, 6.0, None), ('1904-snowfall', 3.0, 7.0, None)]
args = ['ffmpeg', '-v', 'error', '-y']
for f, ss, ln, _ in S: args += ['-ss', str(ss), '-t', str(ln), '-i', os.path.join(films, f + '.mp4')]
fc = ''.join(f'[{i}:v]' + (f'crop={c},' if c else '') + f'scale={W}:{H}:force_original_aspect_ratio=increase:flags=lanczos,crop={W}:{H},fps={FPS},setsar=1,format=yuv420p,tpad=stop_mode=clone:stop_duration={ln},trim=duration={ln},setpts=PTS-STARTPTS[v{i}];' for i, (_, _, ln, c) in enumerate(S))
# the first shot again, to dissolve the end into the start
fc += f'[v0]split[v0a][v0b];'
cur, t = '[v0a]', S[0][2]
for i in range(1, len(S)):
    t -= X; fc += f'{cur}[v{i}]xfade=transition=fade:duration={X}:offset={t:.3f}[x{i}];'; cur = f'[x{i}]'; t += S[i][2]
# loop seam: the montage's tail dissolves into the head of shot 0; the film then starts X in
t -= X; fc += f'{cur}[v0b]xfade=transition=fade:duration={X}:offset={t:.3f},trim=start={X},setpts=PTS-STARTPTS,trim=duration={t - X + X:.3f}[o]'
args += ['-filter_complex', fc, '-map', '[o]', '-an', '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-crf', '25', '-preset', 'slow', '-movflags', '+faststart', out]
subprocess.check_call(args)
print(out, subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',out]).decode().strip(), os.path.getsize(out))
