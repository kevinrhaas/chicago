#!/bin/bash
# restart.sh YEAR [--site] — quit any film server and boot YEAR's (one browser at a time)
Y=$1; shift; C=/Users/khaas/Chicago4D/f4104/c$Y${SUF}; mkdir -p $C
for d in /Users/khaas/Chicago4D/f4104/c*/; do [ -f $d/ready ] && /Users/khaas/Chicago4D/f4104/q.py ${d%/} '{"type":"quit"}' >/dev/null 2>&1 & done; sleep 4; pkill -f "t4104/site_films.mjs" 2>/dev/null; rm -f /Users/khaas/Chicago4D/f4104/c*/ready; rm -f $C/queue/*
cd /Users/khaas/Chicago4D/chicago-films/chicago/4d && (PW_CHANNEL=chrome node tools/site_films/t4104/site_films.mjs --year $Y --ctl $C --gpu --view ${VIEW:-1920x1080} "$@" >> $C/server.log 2>&1 &)
for i in $(seq 200); do [ -f $C/ready ] && break; sleep 3; done; tail -2 $C/server.log
