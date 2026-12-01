# Cloud play (Stage 2: T-3793, T-3794, T-3795)

A player with cloud play (the launch page's rights by email, T-3797) presses **Play from the
cloud**; a Google Cloud machine with an NVIDIA L4 opens the town at their year in Chromium and
streams it to their browser, so a weak computer or a phone plays at full detail.

```
launch page ──POST /start (Firebase ID token, year)──▶ chicago-stream-starter (Cloud Run)
     ▲                                                   │ rights: Firestore rules, read AS the player
     │ link https://<name>.play.chicago.polecat.live/?k=…│ caps: 1 machine, the month's hours, the budget
     └──────────── GET /status until ready ◀─────────────┤ starts a Spot g2-standard-4 from family chicago-stream
                                                         ▼
                         machine: Caddy (HTTPS + per-session cookie) → Selkies Chromium (GPU)
                         ends itself after 10 idle minutes; Google ends it after 2 hours
```

| File | What it is |
| --- | --- |
| `setup.sh` | One-time (and repeatable) project setup: accounts, ledger bucket, firewall, the starter on Cloud Run, the budget's Pub/Sub stop. Prints the starter's address. |
| `build-image.sh` | Builds the machine image (family `chicago-stream`) with `machine/provision.sh`. |
| `machine/provision.sh` | Docker, the NVIDIA container toolkit, Caddy, the Selkies Chromium image, the session service. |
| `machine/session.sh` | One session at boot: the gate, the town at the year, each start-up stage and the ready flag, idle end. |
| `starter/` | The Cloud Run service (`server.mjs`, logic in `lib.mjs`, tested by `tools/test_stream_starter.mjs`). |

## The wait (T-3853)

Pressing **Play from the cloud** opens a start-up screen (`renderers/web/portal/cloud-boot.js`): a
phosphor terminal with a progress meter and a line per step, over a tunnel whose walls change
pattern. Every line is reported, not guessed: the sign-in, the starter's answer, Google's status
for the machine (PROVISIONING, STAGING, RUNNING), then the stage `machine/session.sh` writes to its
guest attribute `chicago/stage` (boot, gate, gpu, streamer, cert, browser, stream; `STAGES` in
`starter/lib.mjs`), which `GET /status` passes on. The machine says ready only once the streamer's
own connection (`/websocket`) answers through the gate and the town's browser runs, since the
container's web server answers first and a player sent in then saw a black "Connecting" screen; if
the encoder has not answered 90 seconds after HTTPS, it says ready anyway, as before. A starter or
image from before stages still works: the screen folds the machine's steps into one booting line.
`node tools/test_cloud_boot.mjs [--shots DIR]` drives the screen in a browser against a fake starter.

## What a player gets (measured 2026-11-27, Spot L4, us-central1, from a home connection)

* The town at Full detail (its own device check scores the L4 79, Good), drawn on the GPU and the
  stream encoded on it (NVENC H.264, about 4 ms from capture to sent).
* Walking a jaunt: 23 to 48 frames a second; standing still the town draws fewer, as on any
  computer. About 40 ms from the machine to the screen.
* 2 to 7 Mbit/s while moving, peaks of 13: roughly 1 to 2 GB an hour, which Google bills as
  internet traffic (about 12 cents a GB).
* The driver Google ships is compute-only; `machine/provision.sh` adds its OpenGL and video-encoder
  parts. Without them the town drew in software and the CPU encoded the stream.

## Money

* A Spot L4 hour with its streamed bytes is about **$0.71**; on demand about $1.00.
* The starter keeps its own count of the month's machine-hours and their cost ($0.75 an hour on Spot,
  $1.05 on demand, rounded up) and starts no machine that could take it past **$90** (90 % of the $100
  budget). Budget alerts lag by hours, so this count is the hard cap.
* L4s are often all taken on demand, but Spot ones much less: from 2026-11-27 to 11-29 the hourly
  probe found a Spot L4 in us-central1-a on all 35 of its tries with no session running. The starter
  tries a Spot L4 in every zone of the US and Canada that offers one, nearest Chicago first (Iowa,
  Toronto, Virginia, Montreal, South Carolina, Las Vegas, Oregon: 10 to 55 ms); if none is free a
  player hears so plainly, and an admin falls back to on demand. Mexico has no L4 or T4, and Europe
  is too far for play. The older T4 (n1-standard-4) can stand in when no L4 is free, but only
  with `GPUS=l4,t4` at setup: it is off until it is measured, so nobody is handed a weaker machine
  untested. The launch page names the machine before the stream opens.
* Each region's quota is one L4 and one T4, Spot or on demand, and `GPUS_ALL_REGIONS` is one: one
  machine at a time for the whole project. A second player at once needs that raised.
* The image build tries a Spot L4 in the same zones, then a Spot T4, and with neither free builds on
  a plain machine; the GPU is then first checked by the first session.
* For a week from setup, Cloud Scheduler calls the starter's `/probe` hourly: it asks for a Spot
  machine as the starter would (and on demand only if none), in the same zones, deletes it at
  once, and logs what was free. At most one machine-minute an hour, about $1 for the week. The
  tally is at `<starter>/probe`.
* Every five minutes Cloud Scheduler calls `/sweep`: a session whose machine is gone before its
  two hours (Spot took it back, or it died) is closed and filed as `bugs/machine-<name>` in
  Firestore, written as the Firebase admin account through the sign-in pass's own grant. It shows
  in the console's inbox as "Cloud machine lost", counts as a crash, and the `chicagoBug` function
  emails the owner (the automatic cap: 3 a person a day).
* The $100 budget's 100 % alert reaches `/budget`, which deletes every machine and stops the starter
  until next month or until an admin calls `/resume`.
* The starter reads rights in the Firebase project (chicago-61643) with the player's own token, as
  the launch page does. Its one grant there (the owner's yes, 2026-11-27) is Token Creator on the
  Firebase admin account: it has IAM sign a one-hour sign-in pass for the player who pressed the
  button, so the cloud browser opens signed in as them (one sign-in, not two). It holds no key.
* **Watching it (T-3795):** the owner's visitors page (`/4d/walk/visitors.html`) has a Cloud play
  section, read from the starter's `GET /sessions` (admins only): live now (with End it), the
  month's sessions, people, machine time and estimated cost against the cap, and each session with
  who, year, start, wait until ready, length, minutes connected, how it ended and the machine. The
  ledger keeps the player's account id; the page names it from the visitor list. A machine that
  ends itself after ten idle minutes first tells the starter (`POST /ended`, proven by its session
  token); one that Google takes at two hours, or that Spot reclaims, is closed by the starter's
  next sweep.
* **The console's Cost and keys page (phase 3, 2026-11-30):** `starter/admin.mjs` adds, admins
  only, `GET /admin/machines` (every live machine on every cloud: cloud, year, GPU, region, stage,
  Spot, whose session, age), `POST /admin/stop-all`, `GET /admin/ledgers?months=6` (each month's
  sessions, hours, dollars, stopped) and `GET|POST /admin/settings`. The settings live in the
  ledger bucket as `settings.json` and are read at most once a minute: machines at once (1 to 4),
  GPUs (`l4` or `l4,t4`), the monthly cap ($10 to $500; past 95 % of the $100 budget only with an
  explicit yes), the longest session (one to two hours, Google's own run limit) and the idle
  minutes (5 to 30, passed as `idle-seconds` metadata; an image built before this ends at ten).
  Without the object the environment (`MAX_MACHINES`, `GPUS`) and the defaults stand.
* **Clean addresses (the owner, 2026-11-28):** a session lands at
  `<year>-<four letters>.play.chicago.polecat.live`. `play.chicago.polecat.live` is a Cloud DNS
  zone in chicago-stream (`play-chicago`), delegated from polecat.live's GoDaddy DNS by four NS
  records named `play.chicago`. The starter writes one A record per machine (a minute's TTL) as
  soon as it has an address, and deletes it when the session ends (its sweep deletes any left
  over). The machine asks the zone's own name servers for its name, serves it once it is out, and
  says which name answered (guest attribute `chicago/host`); with no record within a minute, or
  no certificate for it within two, it serves `<ip with dashes>.sslip.io` as before. Let's
  Encrypt issues 50 certificates a week for polecat.live, one per session.

## The second cloud: AWS (the owner, 2026-11-29)

Google refused the project a second GPU (2026-11-29, a new project with little use to show), so
when Google has no GPU free near Chicago, or its one GPU already holds a session, the starter asks
AWS for one in Ohio (us-east-2, about as near Chicago as Iowa). Two sessions can then run at once.

* The machine is a **g6.xlarge**: one NVIDIA L4, as on Google, from the newest image tagged
  `app=chicago-stream` (`aws/build-ami.sh`, on Amazon's Deep Learning base image for Ubuntu 22.04,
  which comes with the NVIDIA driver). Spot in each Ohio zone, then on demand: for an admin always, and for players while `AWS_DEMAND=1`
  (on in `aws/starter.env`: Amazon granted the on-demand GPU room on 2026-11-30, the Spot room is
  still asked for, and the account's organization policy denies Spot launches anyway: a Spot try
  refused that way moves on to on demand). An admin can try Amazon alone with `POST /start {"year":…, "cloud":"aws"}`.
* When no Ohio zone has an L4, a **g4dn.xlarge** (one NVIDIA T4) stands in, with `AWS_GPUS=l4,t4`
  in `aws/starter.env` (the owner, 2026-11-30: the account is held to Ohio, and Ohio's L4s ran out).
  The L4 is always tried first, the launch page names a T4 plainly, and Google stays L4 only (`GPUS`).
* The same `machine/session.sh` runs on both clouds. On AWS the session is JSON in the user-data,
  the steps go in the machine's own tags (`chicago:stage`, `chicago:ready`, `chicago:host`), and it
  ends itself by powering off: at ten idle minutes, or at two hours (`shutdown -P +120`; the starter
  ends any that run five minutes past).
* No AWS key exists. The starter asks Google for an identity token for its own account and trades it
  at AWS STS for an hour's credentials on `chicago-stream-starter`, a role that trusts only that
  account and may only start g6/g4dn machines tagged `app=chicago-stream`, list them, and end them.
* One ledger and one cap: AWS hours count at the same rates against the same $90 a month. AWS's own
  `chicago-stream-monthly` budget ($50) only emails.
* The address, certificate and start-up screen are the same; the screen names the Ohio zone.

To switch it on (once):
1. AWS account; in Service Quotas (Ohio) ask for 4 on **Running On-Demand G and VT instances**
   (L-DB2E81BA) and **All G and VT Spot Instance Requests** (L-3819A6DF).
2. In AWS CloudShell (Ohio): `curl -fsSL https://raw.githubusercontent.com/kevinrhaas/chicago/dev/chicago/4d/tools/stream/aws/setup-aws.sh | bash -s -- <starter's Google account id> <alert email>`
   (the id is printed at the end of `setup.sh`).
3. Also in CloudShell: `curl -fsSL https://raw.githubusercontent.com/kevinrhaas/chicago/dev/chicago/4d/tools/stream/aws/build-ami.sh | bash` (~20 minutes).
4. Put the two values step 2 printed in `aws/starter.env` (this account's are there), then where
   gcloud is signed in: `bash chicago/4d/tools/stream/setup.sh`. A value on the command line wins.

## Running it

From Cloud Shell in chicago-stream, signed in as the owner:

```
git clone https://github.com/kevinrhaas/chicago && cd chicago
bash chicago/4d/tools/stream/build-image.sh     # ~15 minutes, under $1
bash chicago/4d/tools/stream/setup.sh           # prints the starter's address
```
