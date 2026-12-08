#!/bin/bash
# sheet.sh CTL NAME "e,n,alt,yaw,pitch" ... — stills then a 2-col contact sheet at CTL/out/NAME-sheet.jpg
ctl=$1; name=$2; shift 2; i=0; ins=(); fc=""; lay=""
for p in "$@"; do IFS=, read e n a y pi <<< "$p"; /Users/khaas/Chicago4D/f4104/q.py $ctl "{\"type\":\"still\",\"pose\":{\"e\":$e,\"n\":$n,\"alt\":$a,\"yaw\":$y,\"pitch\":$pi},\"out\":\"$name-$i.jpg\"}" >/dev/null; ins+=(-i $ctl/out/$name-$i.jpg); fc+="[$i]scale=800:450[v$i];"; i=$((i+1)); done
cols=2; L=""; for ((k=0;k<i;k++)); do x=$((k%cols)); y=$((k/cols)); L+="$((x*800))_$((y*450))|"; done
s=""; for ((k=0;k<i;k++)); do s+="[v$k]"; done
if [ $i -eq 1 ]; then ffmpeg -v error -y "${ins[@]}" -vf scale=800:450 $ctl/out/$name-sheet.jpg; else ffmpeg -v error -y "${ins[@]}" -filter_complex "$fc${s}xstack=inputs=$i:layout=${L%|}:fill=black" $ctl/out/$name-sheet.jpg; fi
echo $ctl/out/$name-sheet.jpg
