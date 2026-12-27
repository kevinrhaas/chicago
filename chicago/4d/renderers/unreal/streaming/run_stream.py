#!/usr/bin/env python3
"""Stream an Unreal project or packaged app to a browser on this Mac (T-1359).

Starts Epic's signalling server on 127.0.0.1 only, then the game, and stops both on
Ctrl-C (or after --seconds). No STUN or TURN server is configured, and only a browser on
this Mac can reach the page. The game still opens two kinds of socket of its own that stock
Unreal cannot keep local: the encrypted video (UDP, on the Mac's network addresses) and,
in Development builds, Unreal's trace control port 1985.

By default a frame is encoded only after the GPU has finished copying it (--fence on).
Without that, plugin 1 sends half-copied frames on a Mac: black bars, speckles and tears.

  python3 run_stream.py --server <…/SignallingWebServer> --project <X.uproject> --map /Game/…
  python3 run_stream.py --server <…/SignallingWebServer> --app <X.app>

Then open the printed address. See docs/unreal/README.md § Streaming on this Mac.
"""
import argparse, json, os, signal, socket, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
ENGINE = Path('/Users/Shared/Epic Games/UE_5.8')
# An unattended crash otherwise uploads its log to Epic, and the reporter can hold a core for half an hour.
NO_CRASH_UPLOAD = '-ini:EditorSettings:[/Script/UnrealEd.CrashReportsPrivacySettings]:bSendUnattendedBugReports=False'

# A Mac game takes the real pointer of whoever sits there, off screen too. This stops it. A game that
# only turns the view while it holds the mouse then ignores the browser's mouse too (see --take-mouse).
_INPUT = '[/Script/Engine.InputSettings]:'
LEAVE_MOUSE = (f'-ini:Input:{_INPUT}DefaultViewportMouseCaptureMode=NoCapture,'
               f'{_INPUT}DefaultViewportMouseLockMode=DoNotLock,{_INPUT}bCaptureMouseOnLaunch=False')


def parse():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('--server', required=True, type=Path, help='built SignallingWebServer folder')
    what = p.add_mutually_exclusive_group(required=True)
    what.add_argument('--project', type=Path)
    what.add_argument('--app', type=Path)
    p.add_argument('--map', default='')
    p.add_argument('--engine', type=Path, default=ENGINE)
    p.add_argument('--plugin', type=int, choices=(1, 2), default=1,
                   help='1 = PixelStreaming, 2 = PixelStreaming2; must match the plugin the project enables')
    p.add_argument('--fence', choices=('on', 'off', 'default'), default='on',
                   help='wait for the GPU copy before encoding a frame. "off" shows the T-1359 corruption')
    p.add_argument('--codec', default='H264')
    p.add_argument('--res', default='1920x1080')
    p.add_argument('--fps', type=int, default=60, help='engine frame cap and WebRTC target; 0 = uncapped')
    p.add_argument('--max-bitrate', type=int, default=0, help='bits per second; 0 = plugin default')
    p.add_argument('--window', action='store_true', help='draw in a window instead of off screen')
    p.add_argument('--take-mouse', action='store_true',
                   help="let an off-screen game take this Mac's mouse; only for apps that cannot look around from the page without it")
    p.add_argument('--player-port', type=int, default=8931)
    p.add_argument('--streamer-port', type=int, default=8932)
    p.add_argument('--sfu-port', type=int, default=8933)
    p.add_argument('--log-dir', type=Path, default=Path.cwd() / 'stream-logs')
    p.add_argument('--seconds', type=float, default=0, help='stop by itself after this long')
    p.add_argument('--allow-console', action='store_true', help='let the page send console commands (measuring only)')
    p.add_argument('--exec', default='', help='extra console commands, comma separated')
    p.add_argument('extra', nargs='*', help='extra Unreal arguments after --')
    return p.parse_args()


def game_command(a):
    if a.app:
        macos = a.app / 'Contents/MacOS'
        cmd = [str(next(f for f in macos.iterdir() if f.is_file() and os.access(f, os.X_OK)))]
        if a.map:
            cmd.append(a.map)
    else:
        cmd = [str(a.engine / 'Engine/Binaries/Mac/UnrealEditor.app/Contents/MacOS/UnrealEditor'), str(a.project)]
        if a.map:
            cmd.append(a.map)
        cmd.append('-game')
    w, h = a.res.lower().split('x')
    # Both plugins read these switches as they start, before the first frame is captured.
    switches = [f'-PixelStreamingWebRTCFps={a.fps or 60}', f'-PixelStreamingEncoderCodec={a.codec}']
    if a.fence == 'on':
        switches.append('-PixelStreamingCaptureUseFence' + ('' if a.plugin == 1 else '=true'))
    elif a.fence == 'off' and a.plugin == 2:
        switches.append('-PixelStreamingCaptureUseFence=false')  # plugin 1 is unfenced unless asked
    if a.max_bitrate:
        switches.append(f'-PixelStreamingWebRTCMaxBitrate={a.max_bitrate}')
    if a.fps:
        switches.append(f'-dpcvars=t.MaxFPS={a.fps}')
    url = f'ws://127.0.0.1:{a.streamer_port}'
    cmd += [f'-PixelStreamingURL={url}' if a.plugin == 1 else f'-PixelStreamingConnectionURL={url}',
            f'-ResX={w}', f'-ResY={h}', '-ForceRes', '-unattended', '-nosplash', '-nosound', NO_CRASH_UPLOAD,
            f'-abslog={a.log_dir / "unreal.log"}'] + switches
    cmd += ['-windowed'] if a.window else ['-RenderOffScreen']
    if not (a.window or a.take_mouse):
        cmd.append(LEAVE_MOUSE)
    if a.exec:
        cmd.append(f'-ExecCmds={a.exec}')
    if a.allow_console:
        cmd.append('-AllowPixelStreamingCommands')
    return cmd + a.extra


def listening(port):
    with socket.socket() as s:
        s.settimeout(0.5)
        return s.connect_ex(('127.0.0.1', port)) == 0


def main():
    a = parse()
    a.server, a.log_dir = a.server.resolve(), a.log_dir.resolve()
    a.log_dir.mkdir(parents=True, exist_ok=True)
    for port in (a.player_port, a.streamer_port):
        if listening(port):
            sys.exit(f'port {port} is already in use; another stream may be running')
    server_cmd = ['node', '--require', str(HERE / 'loopback_only.cjs'), 'dist/index.js', '--no_config', '--serve',
                  '--http_root', str(a.server / 'www'), '--homepage', 'player.html',
                  '--player_port', str(a.player_port), '--streamer_port', str(a.streamer_port),
                  '--sfu_port', str(a.sfu_port), '--log_folder', str(a.log_dir / 'server')]
    game_cmd = game_command(a)
    (a.log_dir / 'commands.json').write_text(json.dumps({'server': server_cmd, 'game': game_cmd}, indent=1))
    procs = []

    def stop(*_):
        raise KeyboardInterrupt
    signal.signal(signal.SIGTERM, stop)
    try:
        with open(a.log_dir / 'server.out', 'w') as out:
            procs.append(subprocess.Popen(server_cmd, cwd=a.server, stdout=out, stderr=subprocess.STDOUT))
        for _ in range(60):
            if listening(a.player_port) and listening(a.streamer_port):
                break
            if procs[0].poll() is not None:
                sys.exit(f'the signalling server stopped; see {a.log_dir / "server.out"}')
            time.sleep(0.25)
        else:
            sys.exit('the signalling server did not open its ports')
        with open(a.log_dir / 'unreal.out', 'w') as out:
            procs.append(subprocess.Popen(game_cmd, stdout=out, stderr=subprocess.STDOUT))
        print(f'open http://127.0.0.1:{a.player_port}/ once the game has started (Ctrl-C stops both)', flush=True)
        if a.window or a.take_mouse:
            print("this game can take this Mac's mouse while it runs", flush=True)
        end = time.time() + a.seconds if a.seconds else None
        while procs[1].poll() is None and (end is None or time.time() < end):
            time.sleep(0.5)
        print('the game stopped by itself' if procs[1].poll() is not None else 'time is up', flush=True)
    except KeyboardInterrupt:
        print('stopping', flush=True)
    finally:
        for p in reversed(procs):
            if p.poll() is None:
                p.terminate()
                try:
                    p.wait(20)
                except subprocess.TimeoutExpired:
                    p.kill()


if __name__ == '__main__':
    main()
