#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
# T-4836. Run "bash tools/setup_encounter_voice.sh" with Python 3.12.
# Apple silicon (macOS 13.3+) or x86_64 Linux. The source checkout also
# needs Node. A standalone lab with tools/cast.json does not.
# llama.cpp is MIT, Qwen3-0.6B is Apache-2.0 (Unsloth Q4_K_M), Piper
# is GPL-3.0. See encounter_audio.py for the LibriTTS attribution.
set -euo pipefail
umask 077
tools=$(cd "$(dirname "$0")" && pwd -P)
home=${ENCOUNTER_HOME:-${XDG_CACHE_HOME:-$HOME/.cache}/chicago-4d/encounters}
python=${PYTHON:-python3.12}

fail() { echo "$*" >&2; exit 1; }
prepare=yes
if [[ $# == 1 && $1 == --no-library ]]; then
    prepare=no
elif [[ $# == 1 && $1 == --all-deliveries ]]; then
    prepare=all
elif [[ $# != 0 ]]; then
    fail 'Usage: bash tools/setup_encounter_voice.sh [--no-library | --all-deliveries]'
fi
case "$(uname -s)-$(uname -m)" in
    Darwin-arm64)
        target=macos-arm64
        digest=00d8e5e170b6a7a8eee03b3ba10d630a93c9a533906bff896550b654cf65c1e8 ;;
    Linux-x86_64)
        target=ubuntu-x64
        digest=c6d9e1fc078b2e0de8321f014c93356b2495ccc4522482e255e5f45b161c4fe5 ;;
    *) fail 'Use Apple silicon macOS 13.3+ in a native terminal, or x86_64 Linux.' ;;
esac
for program in curl tar shasum "$python"; do
    command -v "$program" >/dev/null || fail "Install $program first. Set PYTHON to a Python 3.12 executable if needed."
done
"$python" -c 'import sys; sys.exit(sys.version_info[:2] != (3, 12))' || fail 'Set PYTHON to a Python 3.12 executable.'
if [[ ! -f "$tools/cast.json" ]]; then
    command -v node >/dev/null || fail 'Install Node for the source checkout, or use a standalone lab with tools/cast.json.'
    node "$tools/encounter_cast.mjs" >/dev/null
fi

# Resolve symlinks and refuse to download weights into the site, standalone
# lab, or a repository even with an explicit ENCOUNTER_HOME override.
home=$("$python" - "$home" "$tools" <<'PY'
from pathlib import Path
import sys
home = Path(sys.argv[1]).expanduser().resolve()
if home.is_relative_to(Path(sys.argv[2]).parent) or any((p / '.git').exists() for p in (home, *home.parents)):
    sys.exit('Choose an ENCOUNTER_HOME outside the lab and source tree.')
print(home)
PY
)
mkdir -p "$home/voices"
tmp=$(mktemp -d "$home/.setup.XXXXXXXX")
trap 'rm -rf "$tmp"' EXIT

# Use an existing copy only when the exact pinned content is present.
matches() { [[ -f "$1" && $(shasum -a 256 "$1" | cut -c1-64) == "$2" ]]; }
fetch() {
    local url=$1 file=$2 sha=$3
    if matches "$file" "$sha"; then return; fi
    echo "Downloading ${file##*/}"
    curl --fail --location --show-error --silent --proto '=https' --retry 3 "$url" -o "$tmp/download"
    matches "$tmp/download" "$sha" || fail "SHA-256 mismatch for $file"
    mv "$tmp/download" "$file"
}

echo "Setting up local inference in $home"
venv="$home/speech-venv"
if [[ ! -x "$venv/bin/python3" ]]; then "$python" -m venv "$venv"; fi
py="$venv/bin/python3"
"$py" -m pip install --disable-pip-version-check --no-cache-dir --no-compile --only-binary=:all: \
    piper-tts==1.4.2 onnxruntime==1.23.2 numpy==2.3.5

model="$home/Qwen3-0.6B-Q4_K_M.gguf"
voice="$home/voices/en_US-libritts-high.onnx"
piper=https://huggingface.co/rhasspy/piper-voices/resolve/8d2c956a41f53fda9e69322732b123196795ab29/en/en_US/libritts/high
fetch "$piper/${voice##*/}" "$voice" 9127a559e11603f10b366d1a20ac7426826081dbc521de4c2420c57728d73f0f
fetch "$piper/${voice##*/}.json" "$voice.json" 2efdc6d7f954588b8180132cbd9b8001933fdd00932c92bc92fd0d2028a9eb3d
fetch "https://huggingface.co/unsloth/Qwen3-0.6B-GGUF/resolve/50968a4468ef4233ed78cd7c3de230dd1d61a56b/${model##*/}" \
    "$model" ac2d97712095a558e31573f62f466a3f9d93990898b0ec79d7c974c1780d524a
fetch "https://github.com/ggml-org/llama.cpp/releases/download/b13876/llama-b13876-bin-$target.tar.gz" \
    "$home/runner.tgz" "$digest"
runner="$home/llama-b13876/llama-server"
if [[ ! -x "$runner" ]]; then tar -xzf "$home/runner.tgz" -C "$home"; fi
"$runner" --version

# Exercise the real phonemizer and ONNX session before printing the commands.
"$py" -B - "$tools" "$voice" <<'PY'
import sys
sys.path.insert(0, sys.argv[1])
from encounter_audio import EncounterAudio
audio = EncounterAudio(sys.argv[2])
wav = audio.synthesize('Good day.', '1893:fair1893-ferris-south')
if not wav.startswith(b'RIFF') or len(wav) < 4096:
    sys.exit('Piper speech check failed.')
print(f'Piper ready, {audio.num_speakers} speakers at {audio.sample_rate} Hz.')
PY

server=("$py" -B "$tools/encounter_server.py" --voice "$voice")
if [[ -f "$tools/cast.json" ]]; then server+=(--cast "$tools/cast.json"); fi
if [[ "$prepare" != no ]]; then
    server+=(--library "$home/reviewed-speech.bank")
    echo 'Preparing local voices. Only the reviewed lines are saved. Later runs reuse unchanged audio.'
    if [[ "$prepare" == all ]]; then
        "${server[@]}" --prepare --all-deliveries
    else
        "${server[@]}" --prepare
    fi
fi

echo 'In one terminal, start the local language model and wait for it to load.'
printf '%q ' "$runner" -m "$model" -c 2048 -t 2 --poll 0 --poll-batch 0 -np 1 --host 127.0.0.1 --port 8311 --reasoning off --no-webui --log-disable
printf '\n\nIn another terminal, start the lab.\n'
printf '%q ' "${server[@]}"
printf '\n\nOpen http://127.0.0.1:8312/ on this machine. Use Ctrl-C in both terminals when finished.\n'
