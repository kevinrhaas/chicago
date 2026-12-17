#!/usr/bin/env python3
"""hero_fairs.py HERO.mp4 TAKES_DIR OUT.mp4: the home background with the fairs (the owner, 2026-12-17:
"add at least one 1893 and one 1933" to the loop). The current hero (already seamless: its last frame
is its first) plays whole, then dissolves through two 1893 and two 1933 shots and back into its own
start, so the loop still never jumps (as t3744/hero_montage.py)."""
import os, subprocess, sys
hero, takes, out = sys.argv[1:4]
W, H, FPS, X = 1920, 1080, 24, 1.0
dur = float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', hero]))
S = [(hero, 0.0, dur),
     (os.path.join(takes, '1893-fair-sweep.mp4'), 2.0, 5.5),     # the Court of Honor from the air
     (os.path.join(takes, '1893-ferris.mp4'), 2.0, 5.0),         # round the Ferris Wheel
     (os.path.join(takes, '1933-sky-ride.mp4'), 2.6, 5.5),       # past a Sky Ride tower, rocket car alongside
     (os.path.join(takes, '1933-turns-ride.mp4'), 5.2, 5.0)]     # aboard the Cyclone toward the Midway
args = ['ffmpeg', '-v', 'error', '-y']
for f, ss, ln in S: args += ['-ss', str(ss), '-t', str(ln), '-i', f]
fc = ''.join(f'[{i}:v]scale={W}:{H}:force_original_aspect_ratio=increase:flags=lanczos,crop={W}:{H},fps={FPS},setsar=1,format=yuv420p,tpad=stop_mode=clone:stop_duration={ln},trim=duration={ln},setpts=PTS-STARTPTS[v{i}];' for i, (_, _, ln) in enumerate(S))
fc += '[v0]split[v0a][v0b];'
cur, t = '[v0a]', S[0][2]
for i in range(1, len(S)):
    t -= X; fc += f'{cur}[v{i}]xfade=transition=fade:duration={X}:offset={t:.3f}[x{i}];'; cur = f'[x{i}]'; t += S[i][2]
t -= X; fc += f'{cur}[v0b]xfade=transition=fade:duration={X}:offset={t:.3f},trim=start={X},setpts=PTS-STARTPTS,trim=duration={t:.3f}[o]'
args += ['-filter_complex', fc, '-map', '[o]', '-an', '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-crf', '27', '-preset', 'slow', '-movflags', '+faststart', out]
subprocess.check_call(args)
print(out, subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', out]).decode().strip(), os.path.getsize(out))
