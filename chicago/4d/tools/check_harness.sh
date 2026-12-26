# The gate's step harness — sourced by tools/check.sh.
#
# It is a file of its own for one reason: tools/test_check_harness.sh can source it
# and exercise it, which nothing could do while it lived inline in a 2,500-line gate.
#
# T-0763. A SELF-TEST IS NOT A FAILURE, AND THE OUTPUT USED TO SAY OTHERWISE.
# Around a hundred steps here deliberately break a derivation and REQUIRE its
# assertions to fire. A fired assertion prints the same `FAIL <sentence>` a real one
# does — one of them prints `2 check(s) FAILED` — so on a GREEN tree (`check.sh` exit
# 0) the output carried fourteen lines that read exactly like a broken gate. That cost
# three tickets: T-0745 wrote three of its four acceptance clauses on six such lines
# and sent the next run at terrain and street geometry that were fine, and T-0522,
# T-0612 and T-0683 each reported a red dev that was not one.
#
# Two changes, and neither silences anything:
#
#   1. `selftest` replaces `step` for those steps. It marks the heading and prefixes
#      EVERY line of the transcript with CHECK_SELFTEST_TAG, so a fired assertion is
#      legible as one at the line level — which is the level `grep -i fail` reads at,
#      and the level a run's log gets skimmed at.
#   2. `check_summary` names the failing steps ONCE at the end. The roll-up existed
#      only inline, next to the step that failed, a thousand lines up.
#
# tools/test_check_harness.sh holds both to that, and scans check.sh for a self-test
# that went back through `step`.

# Every line of a self-test's transcript starts with this. Deliberately plain ASCII
# and no colour: its whole job is to survive a grep and a log file.
CHECK_SELFTEST_MARK='self-test |'
CHECK_SELFTEST_TAG="   ${CHECK_SELFTEST_MARK} "

# T-1289. WHERE THE GATE'S TIME GOES, recorded rather than guessed. Set
# CHECK_TIMINGS to a path and every step appends
# "<seconds>\t<kind>\t<command>\t<label>" to it. Off by default: no file, no cost
# beyond two clock reads a step. The gate's duration is the window in which `dev`
# can move under an open pull request, so it is the number that decides how much a
# merge round costs — and nothing here measured it.
CHECK_TIMINGS="${CHECK_TIMINGS:-}"

# T-1578. THE INSTRUMENT MAY NOT TOUCH THE TRANSCRIPT IT MEASURES, and for three
# months it did. This was one `awk` per step, handed its values with `-v`:
#
#     awk -v c="$5" 'BEGIN { printf "%.3f\t…", e - s, k, c, l }'
#
# `-v` PROCESSES ESCAPE SEQUENCES in the value. The command string reaching `$5`
# on the pooled path is %q-quoted by _check_enqueue, so `sh -c echo\ one` made awk
# print `warning: escape sequence `\ ' treated as plain ` '` — on STDERR, which in
# a backgrounded _check_worker is the GATE'S OWN STDERR, from up to CHECK_JOBS awks
# at once. Measured 2026-09-25: six such lines, two of them spliced mid-word by
# concurrent writers (`awk: awk: warning:`), landing in the transcript that
# test_check_harness.sh holds byte-comparable against the serial path. So the one
# thing you had to set to find out why the gate was slow was also the thing that
# turned it red — 21 of 22 assertions, and the ticket's own second measurement ran
# that way. It ate the backslashes out of the recorded command, too, so the column
# this exists to write was lossy as well.
#
# The remedy is to stop shelling out at all. `date +%s%N` is an integer count of
# nanoseconds (19 digits, an order of magnitude inside bash's signed 64-bit range
# until the year 2262), so the subtraction and the three-decimal format are plain
# shell arithmetic: no subprocess, no escape processing, no stderr to leak, and the
# header's claim of "no cost beyond two clock reads a step" becomes true.
_check_now() { date +%s%N; }

_check_time() {
  [ -n "$CHECK_TIMINGS" ] || return 0
  local ns=$(( $2 - $1 ))
  printf '%d.%03d\t%s\t%s\t%s\n' \
    "$(( ns / 1000000000 ))" "$(( (ns % 1000000000) / 1000000 ))" \
    "$3" "$5" "$4" >> "$CHECK_TIMINGS"
}

# ---------------------------------------------------------------------------
# T-1289. THE GATE RUNS ITS STEPS IN PARALLEL, AND PRINTS THEM IN ORDER.
#
# WHY THIS IS THE FIX AND NOT A MERGE-ORDERING ONE. Every merge into `dev` makes
# every other open pull request `dirty`, and the window in which that can happen to
# a PR is exactly how long its gate takes. T-1289 proposed three ways to reorder
# MERGES; none of them shortens the gate, and on 2026-09-18 three pull requests cost
# nine dev merges between them, four of those on one PR that was overtaken three
# times while its gate ran. Shortening the window attacks the cause.
#
# MEASURED, because the ticket says an unmeasured change here is not this ticket.
# 499 steps, 773 s serial. 380 of them (76 %) finish in under a second and together
# account for under a tenth of the time; the slowest twenty are half of it, and one
# self-test alone is 79 s. That shape decided the design:
#
#     4 jobs, ordered batches (each batch costs its slowest member):  559 s, 1.4x
#     4 jobs, work-stealing  (a free worker takes the next step):     240 s, 3.2x
#
# Batching was the simpler code and it is worth 1.4x, because the heavy tail lands
# one long step in a batch and the other three wait on it. So this is a real pool.
#
# ORDER IS PRESERVED IN THE OUTPUT, WHICH IS THE PART THAT MATTERS. The transcript
# is read by people and by agents, and T-0763 is the record of what happens when it
# reads wrong — three tickets filed against self-test lines that were never failures.
# So a step's output is captured whole and replayed at its declared position, never
# interleaved. A parallel run's log is byte-comparable with a serial one.
#
# CHECK_JOBS=1 keeps the old path exactly: run, print, move on. Nothing is queued and
# no temporary file is made. That is the escape hatch for any step that turns out to
# share state with another, and the control in the before/after measurement.
#
# T-1578. THE DEFAULT IS THE MACHINE'S CORES, because the sandbox that most needed
# the pool was the one place it was never on. T-1289 built this and left the default
# at 1, then switched it on in ONE caller — chicago-4d-check.yml, with `nproc`. So CI
# took the gate in about 250 s and every agent sandbox still took it serially, which
# by 2026-09-25 meant it could not take it AT ALL: measured twice in a steward run,
# whose single foreground command is capped at 600 s, the gate reached 322 and 326 of
# its step headings and was killed. Not a red verdict and not a green one — no verdict,
# on the only gate that covers a prose or docs diff. Same tree, four cores, this
# default: 453 s and `CHECK PASS`, 624 steps, no step red in the pool and green alone.
#
# The number is read from the machine rather than written down, for the reason CI gives
# for using `nproc` there: the runner decides. It is floored at 1 for a box that will
# not say, and capped at 8 because the pool's win is bounded by the heavy tail — the
# slowest twenty steps are half the clock and no count of workers makes the longest
# one shorter — while every worker is a python process holding a raster.
#
# AND THE ESCAPE HATCH IS NOW THE THING TO REACH FOR, not the status quo: a red step
# worth reproducing quietly is CHECK_JOBS=1, which is what check_summary's race report
# tells you to do, and what tools/measure_step_isolation.mjs already sets.
_check_default_jobs() {
  local n
  n="$(nproc 2>/dev/null || getconf _NPROCESSORS_ONLN 2>/dev/null || echo 1)"
  case "$n" in ''|*[!0-9]*) n=1 ;; esac
  [ "$n" -lt 1 ] && n=1
  [ "$n" -gt 8 ] && n=8
  printf '%s' "$n"
}
CHECK_JOBS="${CHECK_JOBS:-$(_check_default_jobs)}"

# ---------------------------------------------------------------------------
# T-3299. THE GATE IN PARTS, BECAUSE NO POOL MAKES IT FIT ONE CALL ANY MORE.
#
# Measured 2026-11-01 on a four-core steward runner, with CHECK_TIMINGS: 1,111 steps,
# 4,593 CPU-seconds, so about 1,150 s of pool before the publish is counted. That is
# nearly twice the 600 s a run's single foreground command gets, and no longer a heavy
# tail to trim: the slowest twenty steps are a third of it, and the rest is spread
# over hundreds of tools. CI's own `Run the gate` took 25.5 minutes on dev that day.
# A run that called the gate whole got no verdict at all: rc 124 at 585 s, just after
# the publish, with 354 of the steps behind it.
#
# So the gate can be asked for in parts, the way tools/smoke_budget.mjs already prices
# the smoke. `CHECK_PART=k/N` (check.sh's `--part k/N`) runs every N-th step,
# beginning at the k-th, counted in DECLARED order. That makes the N parts a partition
# of the same steps: run all N and every step ran exactly once, so the N verdicts
# together are the gate's verdict. One part's PASS is not a gate PASS, and the summary
# says so in words.
#
# WHY IT IS SAFE TO CUT THE QUEUE AT ALL. Everything after the publish barrier
# already runs in a pool, where any step may run beside any other or before the one
# declared above it. So no step there may depend on another having run, and splitting
# that queue across calls asks nothing of it that the pool did not already ask.
# What a step CAN depend on is the prerequisites before the barrier (the merge
# drivers, the tickets clone, the published mirror), so those are declared through
# `every_part` and run in every part. Each part pays for its own publish, and that is
# deliberate: a part gates the mirror its own tree produced, never one left over from
# an earlier call.
#
# WHY ROUND-ROBIN AND NOT A COST TABLE. A committed table of step costs goes stale with
# the next step added, and a stale table quietly unbalances the parts. Dealing steps
# out in turn needs no table. A heavy `--check` and its `--self-test` sit next to each
# other in the file, so they land in different parts, and the measured spread is small
# (see check.sh's header).
#
# The variable is read once, here, and then unset. Nothing the gate starts can see it,
# so a step that sources this file again (tools/test_check_harness.sh does, for its
# fixtures) gets a whole harness rather than an accidental part of its own fixture.
_CHECK_PART_K=0
_CHECK_PART_N=0
_CHECK_ORDINAL=0
CHECK_PART_ELSEWHERE=0

check_set_part() { # "k/N" (or empty) -> sets the part; 2 on a malformed spec
  local spec="${1:-}"
  if [ -z "$spec" ]; then _CHECK_PART_K=0; _CHECK_PART_N=0; return 0; fi
  if [[ "$spec" =~ ^([0-9]{1,2})/([0-9]{1,2})$ ]]; then
    local k=$((10#${BASH_REMATCH[1]})) n=$((10#${BASH_REMATCH[2]}))
    if [ "$n" -ge 1 ] && [ "$n" -le 32 ] && [ "$k" -ge 1 ] && [ "$k" -le "$n" ]; then
      _CHECK_PART_K=$k; _CHECK_PART_N=$n
      return 0
    fi
  fi
  printf 'check: a part is k/N with 1 <= k <= N <= 32, as in --part 2/4; got "%s"\n' "$spec" >&2
  return 2
}

# Declared through this, a step runs in every part: the prerequisites a step after the
# publish barrier may rely on. `local` is dynamically scoped in bash, so the step the
# wrapper calls sees the flag and nothing after it does.
every_part() { local _CHECK_EVERY_PART=1; "$@"; }

# Declared through this, a step is STARTED first when the pool runs, ahead of every step
# declared before it. Nothing else changes: its ordinal (so its part), its verdict and its
# place in the transcript are what they were, because the pool still prints in declared
# order. It is for the one step that is longer than the rest of its part's pool put
# together: queued in declared order it starts minutes late and alone sets the part's
# wall time (2026-12-19: the 1871 town re-derive, about 9-11 minutes on one core, started
# 5 minutes into part 1/8's pool and took the part past CI's 900 s on dev itself).
# Started first, it runs beside the rest of the pool instead of after most of it.
starts_first() { local _CHECK_STARTS_FIRST=1; "$@"; }

# Declared through this, a step does not hold up a barrier. It starts first in the pool it
# is declared in, keeps one of the CHECK_JOBS places for as long as it runs, and is waited
# for, printed and judged in the last pool, ahead of that pool's own steps. It is for a
# step longer than everything that follows the publish in its part, and ONLY for one that
# neither reads what a later barrier waits for nor writes anything a step reads: at the
# publish barrier that means it opens nothing under site/, and the publish writes nothing
# it opens. (2026-12-26: a part paid for its first pool, then the publish, then the 1871
# town re-derive, one after another, and passed 1200 s with nothing red.) With CHECK_JOBS=1
# it runs where it is declared, like any other step.
spans_barriers() { local _CHECK_SPANS=1; "$@"; }

# Called once for every step and self-test DECLARED, whichever part runs it, so the
# ordinals (and therefore the partition) do not depend on which part is asking.
_check_in_part() {
  _CHECK_ORDINAL=$((_CHECK_ORDINAL + 1))
  [ "$_CHECK_PART_N" -le 1 ] && return 0
  [ -n "${_CHECK_EVERY_PART:-}" ] && return 0
  [ $(( (_CHECK_ORDINAL - 1) % _CHECK_PART_N + 1 )) -eq "$_CHECK_PART_K" ] && return 0
  CHECK_PART_ELSEWHERE=$((CHECK_PART_ELSEWHERE + 1))
  return 1
}

if [ -n "${CHECK_PART:-}" ]; then
  check_set_part "$CHECK_PART" || exit 2
fi
unset CHECK_PART

_CHECK_Q_KIND=()
_CHECK_Q_LABEL=()
_CHECK_Q_CMD=()
_CHECK_Q_FIRST=()
_CHECK_Q_SPANS=()
_CHECK_Q_BASE=()   # where a started step's files are, as "<dir>/<n>"; empty until it starts
_CHECK_Q_PID=()
_CHECK_Q_DONE=()   # printed and judged

# A queued step is stored as a %q-quoted string and re-run with `eval`. The quoting is
# produced here rather than parsed from anywhere, so it round-trips whatever a caller
# passed — including the labels with em-dashes and quotes that this gate is full of.
_check_enqueue() {
  local kind="$1" label="$2"; shift 2
  _CHECK_Q_KIND+=("$kind")
  _CHECK_Q_LABEL+=("$label")
  _CHECK_Q_CMD+=("$(printf '%q ' "$@")")
  _CHECK_Q_FIRST+=("${_CHECK_STARTS_FIRST:-0}")
  _CHECK_Q_SPANS+=("${_CHECK_SPANS:-0}")
  _CHECK_Q_BASE+=(""); _CHECK_Q_PID+=(""); _CHECK_Q_DONE+=(0)
}

# One queued step, in its own process: everything it prints goes to its own file, and
# its status to another. A self-test's transcript is tagged here, exactly as the
# serial path tags it, so the two produce the same bytes.
_check_worker() {
  local i="$1" base="$2"
  local kind="${_CHECK_Q_KIND[$i]}" cmd="${_CHECK_Q_CMD[$i]}"
  local t0; t0=$(_check_now)
  printf '%s' "$t0" > "$base.start"
  if [ "$kind" = selftest ]; then
    eval "$cmd" > "$base.raw" 2>&1
    local rc=$?
    sed "s@^@${CHECK_SELFTEST_TAG}@" < "$base.raw" > "$base.out"
    rm -f "$base.raw"
  else
    eval "$cmd" > "$base.out" 2>&1
    local rc=$?
  fi
  local t1; t1=$(_check_now)
  printf '%s\n' "$(( (t1 - t0) / 1000000000 ))" > "$base.sec"
  printf '%s' "$rc" > "$base.rc"
  _check_time "$t0" "$t1" "$kind" "${_CHECK_Q_LABEL[$i]}" "$cmd"
}

# Run everything queued, then print it in declaration order. Called at a barrier and
# by check_summary; queueing nothing makes it a no-op, so the serial path never
# reaches the pool at all. Only check_summary's call is `last`: at any other, a step
# declared through `spans_barriers` is started and then carried, still running, to the
# head of the next pool.
check_flush() { # [last]
  local n="${#_CHECK_Q_LABEL[@]}" last="${1:-}"
  [ "$n" -eq 0 ] && return 0
  [ -n "$_CHECK_DIR" ] || _CHECK_DIR="$(mktemp -d)"
  local i base first live order=() pids=()
  for ((i = 0; i < n; i++)); do
    # One with a PID was carried here, running, and needs no second start.
    [ -z "${_CHECK_Q_PID[$i]}" ] && [ "${_CHECK_Q_SPANS[$i]}" = 1 ] && order+=("$i")
  done
  # `starts_first` steps are launched ahead of the rest; the print loop below still
  # walks 0..n-1, so the transcript is in declared order whatever the launch order.
  for first in 1 0; do
    for ((i = 0; i < n; i++)); do
      [ "${_CHECK_Q_SPANS[$i]}" = 1 ] || [ "${_CHECK_Q_FIRST[$i]}" != "$first" ] || order+=("$i")
    done
  done
  for i in "${order[@]}"; do
    _CHECK_SERIAL=$((_CHECK_SERIAL + 1))
    _CHECK_Q_BASE[$i]="$_CHECK_DIR/$_CHECK_SERIAL"
    _check_worker "$i" "${_CHECK_Q_BASE[$i]}" &
    _CHECK_Q_PID[$i]=$!
    [ "${_CHECK_Q_SPANS[$i]}" = 1 ] || pids+=("$!")
    # The places in use are COUNTED each time, never kept as a tally. `wait -n` passes over
    # a step that ended before it was called, so when two ended together a tally went one
    # too high for good, and the pool ran on with a place short (seen 2026-12-26 on a busy
    # machine: two steps meant to run side by side ran one after the other).
    while live=($(jobs -rp)); [ "${#live[@]}" -ge "$CHECK_JOBS" ]; do
      wait -n 2>/dev/null || wait "${live[0]}" 2>/dev/null
    done
  done
  if [ "$last" = last ]; then wait
  elif [ "${#pids[@]}" -gt 0 ]; then wait "${pids[@]}" 2>/dev/null; fi
  local carry=()
  for ((i = 0; i < n; i++)); do
    if [ "$last" != last ] && [ "${_CHECK_Q_SPANS[$i]}" = 1 ]; then carry+=("$i"); continue; fi
    local label="${_CHECK_Q_LABEL[$i]}" kind="${_CHECK_Q_KIND[$i]}"
    base="${_CHECK_Q_BASE[$i]}"
    CHECK_STEPS=$((CHECK_STEPS + 1))
    if [ "$kind" = selftest ]; then
      CHECK_SELFTESTS=$((CHECK_SELFTESTS + 1))
      printf '\n\033[1m== %s\033[0m \033[2m(self-test: the assertions below are meant to fire)\033[0m\n' "$label"
    else
      printf '\n\033[1m== %s\033[0m\n' "$label"
    fi
    local sec=0; read -r sec 2>/dev/null < "$base.sec" || sec=0
    [ "$sec" -ge "$CHECK_SLOW_S" ] && CHECK_SLOW+=("$sec	$label")
    if [ "$(cat "$base.rc" 2>/dev/null || echo 1)" -ne 0 ]; then
      # A POOLED FAILURE IS NOT YET A FAILURE. T-1336: some steps mutate the working
      # tree and put it back — a self-test that breaks a live file to prove a check
      # fires is the whole pattern, and read_census_1830.py's is the one that caught
      # us — so a step that ran BESIDE one of those may have read a tree that was
      # briefly wrong. The pool is drained by now, so re-running it alone answers the
      # only question that matters: is it red on a quiet tree?
      #
      # This does NOT make a red gate green. A real failure fails both times and is
      # recorded exactly as before. What it removes is the false red, which on this
      # queue costs a push, a CI run and a reviewer's trust.
      #
      # AND IT DOES NOT HIDE THE RACE EITHER, which is the part worth insisting on.
      # A step that fails in the pool and passes alone is NAMED, counted, and printed
      # again in the summary under its own heading. A quiet retry would turn a race
      # into folklore about a flaky gate; this makes it a line of output with the
      # step's name in it, so the offender can be found and marked.
      local _rr_out _rr_rc
      # Run as the pool runs it, in a process of its own that this shell waits on: a
      # TERM is then answered at once, and into the log rather than this step's file.
      _rr_out="$base.retry"
      _check_now > "$base.again"
      if [ "$kind" = selftest ]; then
        eval "${_CHECK_Q_CMD[$i]}" > "$_rr_out.raw" 2>&1 &
        wait $!; _rr_rc=$?
        sed "s@^@${CHECK_SELFTEST_TAG}@" < "$_rr_out.raw" > "$_rr_out"
        rm -f "$_rr_out.raw"
      else
        eval "${_CHECK_Q_CMD[$i]}" > "$_rr_out" 2>&1 &
        wait $!; _rr_rc=$?
      fi
      if [ "$_rr_rc" -eq 0 ]; then
        CHECK_RACED_LABELS+=("$label")
        [ -s "$_rr_out" ] && cat "$_rr_out"
        printf '\033[33m   ~ %s failed in the pool and PASSED ALONE — T-1336, a step beside it moved the tree\033[0m\n' "$label"
      else
        [ -s "$_rr_out" ] && cat "$_rr_out"
        _check_record_failure "$label"
      fi
      rm -f "$_rr_out"
    else
      [ -s "$base.out" ] && cat "$base.out"
    fi
    _CHECK_Q_DONE[$i]=1
  done
  # What is left is the carried steps, in the order they were declared.
  local kinds=() labels=() cmds=() firsts=() spans=() bases=() procs=() dones=()
  for i in "${carry[@]}"; do
    kinds+=("${_CHECK_Q_KIND[$i]}"); labels+=("${_CHECK_Q_LABEL[$i]}"); cmds+=("${_CHECK_Q_CMD[$i]}")
    firsts+=(0); spans+=(1); bases+=("${_CHECK_Q_BASE[$i]}"); procs+=("${_CHECK_Q_PID[$i]}"); dones+=(0)
  done
  _CHECK_Q_KIND=("${kinds[@]}"); _CHECK_Q_LABEL=("${labels[@]}"); _CHECK_Q_CMD=("${cmds[@]}")
  _CHECK_Q_FIRST=("${firsts[@]}"); _CHECK_Q_SPANS=("${spans[@]}")
  _CHECK_Q_BASE=("${bases[@]}"); _CHECK_Q_PID=("${procs[@]}"); _CHECK_Q_DONE=("${dones[@]}")
  if [ "${#carry[@]}" -eq 0 ]; then rm -rf "$_CHECK_DIR"; _CHECK_DIR=""; fi
  return 0
}

# ---------------------------------------------------------------------------
# A STOPPED GATE SAYS WHAT IT WAS DOING. The pool prints in declared order, after every
# step in it has finished, so a gate stopped by its time limit printed nothing at all
# about the pool it was stopped in: on 2026-12-25 two batches' parts ended on exit 124
# after fifteen silent minutes. One of them was a stale 1871 input, already red, whose
# slow check was being run a second time alone (T-1336, above) when the limit came. It
# read as a slow runner and cost hours.
#
# So `timeout`'s TERM (and a Ctrl-C) prints, from the files the workers leave behind:
# what had already failed, with the end of what it said; what was still running and for
# how long; and how many steps had not started. It is never a pass: the exit is 143, and
# `timeout` reports its own 124 as before. It must be quick, because a KILL follows five
# seconds after the TERM in CI, so it only reads those files.
_CHECK_DIR=""
_CHECK_SERIAL=0

_check_stopped() {
  # Ignored, not reset: `timeout` signals its child and then the whole group, so a second
  # TERM is on its way, and it must not end this report or the commands it reads with.
  trap '' TERM INT
  local now; now=$(_check_now)
  local part=""; [ "$_CHECK_PART_N" -gt 1 ] && part="part $_CHECK_PART_K/$_CHECK_PART_N: "
  local label i rc base waiting=0 red=() running=()
  for ((i = 0; i < ${#_CHECK_Q_LABEL[@]}; i++)); do
    [ "${_CHECK_Q_DONE[$i]}" = 1 ] && continue
    base="${_CHECK_Q_BASE[$i]}"
    if [ -z "$base" ] || [ ! -e "$base.start" ]; then waiting=$((waiting + 1)); continue; fi
    rc="$(cat "$base.rc" 2>/dev/null)"
    # A step the same signal killed is one that was running, not one that failed.
    case "$rc" in ''|130|143) running+=("$i") ;; 0) ;; *) red+=("$i") ;; esac
  done
  printf '\n\033[31mCHECK STOPPED\033[0m — %sstopped before its verdict, by a time limit or by hand.\n' "$part"
  if [ "$((${#CHECK_FAILED_LABELS[@]} + ${#red[@]}))" -gt 0 ]; then
    printf '  ALREADY RED, so this is a failure to fix and not only a slow run:\n'
    for label in "${CHECK_FAILED_LABELS[@]}"; do printf '  \033[31m*\033[0m %s\n' "$label"; done
    for i in "${red[@]}"; do
      base="${_CHECK_Q_BASE[$i]}"
      if [ -e "$base.again" ]; then
        printf '  \033[31m*\033[0m %s\n      (failed in the pool; %d s into its second run, alone)\n' \
          "${_CHECK_Q_LABEL[$i]}" "$(( (now - $(cat "$base.again")) / 1000000000 ))"
      else
        printf '  \033[31m*\033[0m %s\n      (failed in the pool; not yet run again alone)\n' "${_CHECK_Q_LABEL[$i]}"
      fi
      tail -n 12 "$base.out" 2>/dev/null | cut -c1-400 | sed 's@^@        @'
    done
  fi
  if [ "${#running[@]}" -gt 0 ]; then
    printf '  STILL RUNNING:\n'
    for i in "${running[@]}"; do
      printf '  \033[33m~\033[0m %s\n      (for %d s: %s)\n' "${_CHECK_Q_LABEL[$i]}" \
        "$(( (now - $(cat "${_CHECK_Q_BASE[$i]}.start")) / 1000000000 ))" "${_CHECK_Q_CMD[$i]}"
    done
  elif [ "$CHECK_JOBS" -le 1 ]; then
    printf '  The step named last above was running.\n'
  fi
  printf '  %d more step(s) of this pool had not started. Nothing here is a pass.\n' "$waiting"
  [ -n "$_CHECK_DIR" ] && rm -rf "$_CHECK_DIR"
  exit 143
}
trap _check_stopped TERM INT

CHECK_FAILED=0
CHECK_STEPS=0
CHECK_SELFTESTS=0
CHECK_FAILED_LABELS=()
# Steps that went red in the pool and green alone (T-1336). Not failures, and not
# nothing: each one is a step that shares state with a neighbour.
CHECK_RACED_LABELS=()

# The pooled steps that took CHECK_SLOW_S seconds or more, as "<seconds><tab><label>". A
# part's wall time is set by its few longest steps far more than by how many it has, so
# the summary names them, on a pass too: the next one to outgrow the limit is then read
# off any log instead of measured again.
CHECK_SLOW_S="${CHECK_SLOW_S:-60}"
CHECK_SLOW=()

_check_report_slow() {
  [ "${#CHECK_SLOW[@]}" -eq 0 ] && return 0
  printf 'Slowest steps (%s s or more, run beside others):\n' "$CHECK_SLOW_S"
  printf '%s\n' "${CHECK_SLOW[@]}" | sort -rn | sed -n '1,10p' | awk -F'\t' '{ printf "  %5d s  %s\n", $1, $2 }'
  printf '\n'
}

step() {
  local label="$1"; shift
  _check_in_part || return 0
  if [ "$CHECK_JOBS" -gt 1 ]; then _check_enqueue step "$label" "$@"; return 0; fi
  CHECK_STEPS=$((CHECK_STEPS + 1))
  printf '\n\033[1m== %s\033[0m\n' "$label"
  local _t0 _cmd; _t0=$(_check_now); _cmd="$*"
  if "$@"; then
    _check_time "$_t0" "$(_check_now)" step "$label" "$_cmd"
    return 0
  else
    _check_time "$_t0" "$(_check_now)" step "$label" "$_cmd"
    _check_record_failure "$label"
    return 1
  fi
}

# Same contract as `step`, for a step that PROVES a gate by breaking it. The exit
# status still decides — a self-test that stops firing fails the gate exactly as
# before — but the transcript is tagged, because the transcript is the part a human
# reads wrong.
selftest() {
  local label="$1"; shift
  _check_in_part || return 0
  if [ "$CHECK_JOBS" -gt 1 ]; then _check_enqueue selftest "$label" "$@"; return 0; fi
  CHECK_STEPS=$((CHECK_STEPS + 1))
  CHECK_SELFTESTS=$((CHECK_SELFTESTS + 1))
  printf '\n\033[1m== %s\033[0m \033[2m(self-test: the assertions below are meant to fire)\033[0m\n' "$label"
  # stderr is folded in because that is where most of these assertions print, and an
  # untagged stderr line is the one line that would still read as a failure. The
  # status is read from PIPESTATUS rather than relied on from `pipefail`, so sourcing
  # this file cannot be made wrong by the caller's shell options.
  local _t0 _cmd; _t0=$(_check_now); _cmd="$*"
  "$@" 2>&1 | sed "s@^@${CHECK_SELFTEST_TAG}@"
  local rc=${PIPESTATUS[0]}
  _check_time "$_t0" "$(_check_now)" selftest "$label" "$_cmd"
  if [ "$rc" -eq 0 ]; then
    return 0
  else
    _check_record_failure "$label"
    return 1
  fi
}

_check_record_failure() {
  CHECK_FAILED=1
  CHECK_FAILED_LABELS+=("$1")
  printf '\033[31m   ^ %s failed\033[0m\n' "$1"
}

# T-1336. Printed on a PASS as loudly as on a failure, because this is the only
# place the race is visible. A step that failed in the pool and passed alone shares
# state with something running beside it — almost always a self-test that breaks a
# live file to prove a check fires and restores it in a `finally`. The gate's verdict
# is correct either way; this is the list of steps that should not be in the pool.
_check_report_races() {
  [ "${#CHECK_RACED_LABELS[@]}" -eq 0 ] && return 0
  printf '\n\033[33m%d step(s) failed in the pool and passed alone (T-1336):\033[0m\n' \
    "${#CHECK_RACED_LABELS[@]}"
  local label
  for label in "${CHECK_RACED_LABELS[@]}"; do
    printf '  \033[33m~\033[0m %s\n' "$label"
  done
  printf '  Each one read a working tree a neighbour was briefly holding wrong. The\n'
  printf '  verdict above is from the quiet re-run and is correct; these steps still\n'
  printf '  need to be taken out of the pool. CHECK_JOBS=1 reproduces without the race.\n'
}

# The last thing the gate prints. On a pass it says, in words, why FAIL lines are
# still above it; on a failure it lists the steps that failed and nothing else, so
# the answer to "what is red?" is at the bottom of the log where the reader already is.
check_summary() {
  check_flush last
  printf '\n'
  _check_report_races
  _check_report_slow
  if [ "$CHECK_FAILED" -eq 0 ]; then
    if [ "$_CHECK_PART_N" -gt 1 ]; then
      printf '\033[32mCHECK PASS\033[0m — part %d/%d: %d steps, none red.\n' \
        "$_CHECK_PART_K" "$_CHECK_PART_N" "$CHECK_STEPS"
    else
      printf '\033[32mCHECK PASS\033[0m — %d steps, none red.\n' "$CHECK_STEPS"
    fi
    printf '  %d of them are self-tests that prove a gate by breaking it; their\n' "$CHECK_SELFTESTS"
    printf "  assertions fire on purpose and every line of it is prefixed '%s'.\n" "$CHECK_SELFTEST_MARK"
    _check_part_note
  else
    if [ "$_CHECK_PART_N" -gt 1 ]; then
      printf '\033[31mCHECK FAIL\033[0m — part %d/%d: %d of %d steps failed:\n' \
        "$_CHECK_PART_K" "$_CHECK_PART_N" "${#CHECK_FAILED_LABELS[@]}" "$CHECK_STEPS"
    else
      printf '\033[31mCHECK FAIL\033[0m — %d of %d steps failed:\n' \
        "${#CHECK_FAILED_LABELS[@]}" "$CHECK_STEPS"
    fi
    local label
    for label in "${CHECK_FAILED_LABELS[@]}"; do
      printf '  \033[31m*\033[0m %s\n' "$label"
    done
    printf '\nFix those before committing. Anything else above that looks red is a\n'
    printf "self-test firing — those lines are prefixed '%s'.\n" "$CHECK_SELFTEST_MARK"
    _check_part_note
  fi
  return "$CHECK_FAILED"
}

# T-3299. A part's verdict covers its own steps and no others, so it says how many it
# left to the other parts. The gate's verdict is all N of them, and this is where a
# reader who ran one part learns that.
_check_part_note() {
  [ "$_CHECK_PART_N" -gt 1 ] || return 0
  printf '  This is part %d of %d; the other %d steps are in the other parts. The gate is\n' \
    "$_CHECK_PART_K" "$_CHECK_PART_N" "$CHECK_PART_ELSEWHERE"
  printf '  green only when every part is: tools/check.sh --part 1/%d through --part %d/%d.\n' \
    "$_CHECK_PART_N" "$_CHECK_PART_N" "$_CHECK_PART_N"
}
