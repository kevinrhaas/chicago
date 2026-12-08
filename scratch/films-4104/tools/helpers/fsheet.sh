#!/bin/bash
# fsheet.sh FILM.mp4 [N=8] — contact sheet of N evenly spaced frames beside the film
f=$1; n=${2:-8}; d=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$f")
ffmpeg -v error -y -i "$f" -vf "fps=$n/$d,scale=480:270,tile=4x$(( (n+3)/4 ))" -frames:v 1 "${f%.mp4}.sheet.jpg"; echo "${f%.mp4}.sheet.jpg $d"
