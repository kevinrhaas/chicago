# Student data (T-3776)

The owner, 2026-11-26, approving Stage 1 of the server plan ("Server, cloud GPU and engine
plan"): class codes, cloud save, shared routes and follow-the-teacher put student work on a
server for the first time. This page comes first. It says, field by field, what 4D Chicago
keeps, where, who can read it, how long, and how it is deleted. It is written for a teacher
and a parent; the visitor's own page is `renderers/web/privacy.html` (published at
`/4d/walk/privacy.html`), and the school agreement is `docs/STUDENT-DATA-AGREEMENT.md`.

## The switch

`cloudFeatures` in `renderers/web/js/sign-in-config.js` is **on**: the owner switched it on on
27 November 2026 ("Turn on the cloud features"). Every Stage 1 feature that writes student work
(T-3777 cloud save, T-3778 classes, T-3779 shared routes and hand-ins, T-3780 follow the teacher
and classmates) checks `cloudFeaturesOn()` in `js/student-data.js` first and writes nothing while
it is off, so setting it back to `false` stops them all at once. Each feature adds its rows to
the table below before it ships. A school gets the agreement before its classes use them.

## What is kept today

Everything below lives in Google Cloud Firestore, project `chicago-61643`, location `nam5`
(United States). Each record is written over HTTPS with the visitor's own Firebase sign-in, and
the rules in `docs/SIGN-IN.md` decide who reads it.

| Record | Fields | Why | Who can read it |
| --- | --- | --- | --- |
| `visitors/<uid>` | email, name from Google or Microsoft when available, sign-in method, first and last seen, sites visited, last device class, years entered and entry count | The People list, including people who sign in on the launch page | The visitor, the owner and console staff |
| `visits/<id>` | uid, email, sign-in method, public destination ID and surface (4D Years or Places), year when applicable, device class (computer, tablet, phone), site (live, dev or local; since 2026-11-30), time | Usage by public destination, device and day | The visitor, the owner and console staff |
| `readers/<uid>` | reading ages, time | The same reading level on every device | The visitor |
| `people/<uid>` | the visitor's own person (look and dress), time | The same person on every device | The visitor |
| `bugs/<id>` | uid, email, the report, build, device, graphics chip, place in the town, recent errors, an optional screenshot | Fixing what broke | The visitor (to delete), the owner |
| `users/<uid>/notebook/<id>`, `users/<uid>/metfound/<year>-<kind>`, `users/<uid>/settings/prefs` | Cloud save (T-3777), while `cloudFeatures` is on. The field notebook (one document per entry: notes, places, people, citations, a small photo copy), people met and places found (ids and the day first recorded, per year), and the Settings that are the person's (not the device's graphics); each `{ v, deleted, at }` | The same work on every device the student signs in to | The visitor |
| `classes/<id>` | Classes (T-3778): the teacher's uid and name (from their Google or Microsoft account), the class's name and year group, its current join code, when it was made | The teacher's class | The teacher; a student in it (its name and teacher only) |
| `classes/<id>/members/<uid>` | The name the student gave their teacher, the code they joined with, when they joined and were last in | The teacher's roster | The teacher, that student |
| `classes/<id>/handins/<uid>_<entry>` | One notebook entry the student chose to hand in (a copy of it, with its kind and whether it is a reflection), and when | The teacher reads the work handed in | The teacher, that student |
| `classes/<id>/routes/<id>` | A route the teacher assigned to the class (T-3779): its title, year and stops with the teacher's own notes and questions (the same bounded object as its share link), the teacher's name, when assigned | The route at the top of each member's Jaunts | The teacher, the class's students |
| `classes/<id>/live/lead` | Where the teacher is leading the class (T-3780): on or off, the year, and the stop they stood at when they pressed Bring the class here (a spot on the ground, which way they faced, the place's name), when | A student with Go with my teacher on is taken there | The teacher, the class's students |
| Realtime Database `rooms/<teacher>/<class>` | Classmates in town (T-3780): whether the teacher opened the town to the class, and the class list as first names (the teacher by their name) | Only the class's own students may join, under their first name | The teacher, the students it lists |
| Realtime Database `town/<teacher>/<class>/<year>/<uid>` | A student's place in town while Walk with my class is on (T-3780): their first name, a spot on the ground, which way they face, when; sent about every 2 seconds, removed when they turn it off or leave, and all of it when the teacher closes the town | Classmates in the same year see each other walking | The teacher, the class's students while the town is open |
| `codes/<code>` | Which class the code admits to, its name and teacher's name, the teacher's uid, until when (30 days) | A student finds the class by its code | Anyone signed in who types the code (it cannot be listed) |
| `users/<uid>/classes/<id>` | The class a student is in, and the name they gave | The same class on every device | The visitor |
| `users/<uid>/routes/<id>` | A route a teacher saved to their account (T-3779): its title, year, stops, notes and questions, when made | The teacher's routes on any device, to assign again | The visitor |
| `visitorIdentityLinks/<dev uid>` | Isolated Places preview only. The verified canonical project and account ID | Join the same person’s visits across the two projects | The account and authorized staff. The account can erase its own link. |
| `access/<email>` | Launch access (T-3797): the sign-in address the owner gave rights to, the rights (cloud play, admin, support, viewer, teacher), his note, who added it and when | Who may start a cloud machine and who may manage people | That person (their own), the owner and admins |
| `teaching/<email>` | A request to teach (T-3934): the sign-in address and name, the school they named, their note to the owner, when | The owner or an admin approves teachers before they can make a class | That person (their own), the owner and admins |
| `waitlist/<email>` | The cloud play waitlist (T-3797): the address and name of a player who asked for cloud play, the year they had chosen, the system check's verdict, when | The owner lets people in, those who need it most first | That person, the owner and admins |
| `placesImportWaitlist/<email>`, `placesImportAccess/<email>` | Verified email and request or approval time | Separate private import invitation | That person, the owner and admins |
| `previewlist/<email>` | The Mac and PC preview waitlist (T-3956): the address and name of a player who asked for the preview, which one (Mac, PC or both), the kind of computer they asked from (operating system and browser), which site, when | The owner lets people in to download the preview | That person, the owner and admins |
| `builds/<id>` | A published preview build (T-3956): platform, version, the source commit, the file's name in the private bucket, size, checksum, whether it is signed, notes, when; no person's data | What people with the preview can download | People with the preview, the owner and staff |
| `downloads/<id>` | One download link handed out (T-3956): the address and account id of the person, which build, when | Downloads per build in the console; a link expires after an hour | The owner and staff; deleted with that person's data |
| `invites/<id>` | An invitation email (T-3850): the address an admin gave rights to and emailed, the admin's address, which site (live or dev), when, and whether the mail function sent it | The Admin sheet says whether the email went; at most 3 to one person in 10 minutes | The owner and admins; removed with that person's `access/<email>` row |
| `launch/cloud` | Whether cloud play is open yet, a note, who changed it and when | The launch page's cloud button | Anyone signed in |
| `backups/<date>` | Console phase 4: one row a night about the night's backup, the number of documents in each collection, the file's size, kind (nightly or monthly) and the GitHub run; no person's data | The console's Archive lists the backups | The owner and admins |
| `imports/<id>` | Console phase 4: an admin's import of people with rights, by that admin's address, how many it added, changed and left alone, and when | A record of each import | The owner and admins |
| `blocks/<email>` | A block (console phase 2): the blocked address, the reason staff gave, when it ends (or none), whether the sign-in account is disabled too, who blocked and when | The sign-in gate and the cloud starter refuse that address | That person (their own), the owner, admins and support; kept when their data is deleted, so the block still stands |
| `erasures/<id>` | The owner's request to delete one person's data everywhere: their address and account id, whether their sign-in goes too, who asked and when, and what the server deleted | The console says when it is done | The owner and admins |
| `audit/<id>` | One line per change made in the console: who made it, what it was, the address or machine it was about, a short detail, when | Every grant, block, delete, stop and resume can be traced | The owner and admins; nobody can change or delete a line |
| `archived/<list>-<hash>` | That a row of a console list (a report, a message, a person, a cloud session, a preview ask) was archived: which list, who archived it, when. The id is a one-way hash of the row's id, never an address | Reviewed and resolved rows leave the console's lists without being deleted | The owner and staff read; the owner, admins and support archive and unarchive |
| `settings/retention` | How many days bug reports and visits are kept (0 keeps them), who set it and when; `settings/retentionRun`, what the nightly sweep last deleted | Old reports and visits go by themselves | The owner and staff (admins, support, viewers) |
| `register/<id>` | The console's key and tool register (phase 3): a key or account's name, kind, where it lives, who can rotate it, when it was last rotated and expires, a note, the admin who saved it and when. Never a key's value, and no visitor's data | Renewing keys before they expire | The owner and admins |
| `costs/<YYYY-MM>` | A month's bills for the paid tools (music, voices, mail, hosting, other) in dollars, a note, the admin who saved it and when. No visitor's data | One page shows the month's total | The owner and admins |

Classes (T-3778, `js/classes.js`) never run for a sign-in with the email alone; the rules refuse
it too. A student is in one class at a time. A hand-in is the student's choice, one entry at a
time from the field notebook; they can take it back, and leaving the class takes every hand-in
back. Only the class's teacher reads its roster and hand-ins; a student reads only their own,
never a classmate's. Nothing is graded, scored or ranked.

Not kept on a server: teacher routes and the field log (and, if `cloudFeatures` is set back to
off, the field notebook, people met and places found, and Settings). They stay in the browser until a ticket
moves them, with this page updated in the same change.

Cloud save (T-3777, `js/cloud-save.js`) never runs for a sign-in with the email alone (no
password; the rules refuse it too). A delete on one device is kept on the account as an empty
record marked `deleted`, so the student's other devices learn of it; Delete my saved data removes
those as well.

Email (T-3850, docs/SIGN-IN.md § Email): the mail function sends the contact page's messages,
bug reports, waitlist asks and invitations from 4D Chicago's own address through Resend, which
keeps the email (the recipient, subject and words) in its log for its own short retention; it
marks the Firestore row it sent from (`mail`, `mailNote`, `mailAt`), and adds nothing else.

Launch access (T-3797, `js/launch-rights.js`) is the owner's own record, made by him in the
launch page's Admin sheet before or after the person signs in; nothing in it comes from playing.
A hosted Places importer would also store a private CPU-side library keyed by UID. It holds the model and textures, title, source credit and license, source checksum, scan inventory, review flags, job status and request, preview and save times. The owner removes a model through My imports. The worker clears the raw archive after conversion and on restart. Firebase erasure alone cannot clear that store. Before a hosted trial, provide account erasure for the private service, including when access has been revoked.

Delete my saved data removes the person's own rights and waitlist rows (their cloud play goes
with them), and the owner removes any on request. Letting someone in from the waitlist removes
their waitlist row.

Cloud play sessions (T-3795) are kept by the cloud starter, not in Firestore: one file a month
in the `chicago-stream` project's private storage bucket. Each session records the player's
account id (no address or name), the year, when it started, was ready and ended, how it ended,
how many minutes someone was connected, the machine and its zone. That is what the starter
counts the month's spending against, and the owner's visitors page names each account from the
visitor list. A deleted account shows as "a deleted account".

The nightly backup (console phase 4, `tools/firestore_backup.mjs`) copies every record above
into one file a night, locked with the owner's backup passphrase, and keeps it as an artifact of
the backup run on GitHub: each nightly copy 30 days, the copy from the first of each month 90
days (the most GitHub keeps a public repository's artifacts). So a record deleted today is gone from
the database at once and from the backups when the last copy holding it expires. A restore only
adds back what the owner names and never overwrites, and the owner does not restore a deleted
person's records.

Firebase's own sign-in service holds the account itself (email, and the Google or Microsoft
link). Firebase Analytics counts page views and the `login` and `enter_year` events with no
email. Neither is sold, shared or used for advertising, and no third party reads any of it.

## How long

Until the visitor deletes it, or until the owner removes a record on request. The owner can also
set bug reports and visits to go after a number of days (console phase 2, Control › Keep for;
off by default), deleted each night. A class's records
(T-3778) are deleted when its teacher closes the class: the class, its roster, everything handed
in (route answers too, T-3779), the routes assigned to it and its code go together, after the page offers the teacher a CSV and a printed copy. A
student who leaves, or whom the teacher removes, takes their row and hand-ins with them. The
agreement also promises deletion at the end of the school year. That does not run by itself yet
(it needs a scheduled job with access to the database); until it does, the teacher's page asks
teachers to close each class when its school year ends.

## Deleting it

Settings › About › **Delete my saved data** (`js/student-data.js` `deleteMyData`): a student's
rows and hand-ins in their class, every class the visitor teaches with all it holds, then the
visitor's `visitors`, `readers` and `people` documents and every `visits` and `bugs` row carrying
their uid, the `users/<uid>` tree and their `access/<email>` and `waitlist/<email>` rows (T-3797), at once, then a sign-out (so the next entry does not write the visitor row straight back).
Signing in again starts a new record. The account itself in Firebase sign-in is removed by the
owner on request (the contact page), because deleting it from the page needs a fresh sign-in.
The owner does that, and deletes everything else kept on a person, from the console's Control ›
Delete data (console phase 2, `firebase/functions/control.js`): the same records as Delete my saved
data, found by their address and every account that used it, plus their contact messages and
invitations, and their sign-in account when he ticks it. A block on them and the audit log's lines
stay.

A collection that holds a visitor's data is added to `ACCOUNT_DOCS` or `ACCOUNT_ROWS` in
`js/student-data.js` and to the rules in the same change; `tools/test_sign_in.mjs` holds the
code, the rules, this table and the visitor's page to the same list.

## What later Stage 1 tickets add

Each adds its rows to the table above before it ships, and only behind the switch:

- T-3779: the teacher's routes and route answers handed in to a class.
- T-3780 (added above): the teacher's current stop; a classmate's position in the town, kept only
  while Walk with my class is on and the teacher keeps the town open.

Never kept: grades, scores, rankings, chat between students, location from the device (On-site
mode reads the position in the browser and sends it nowhere), or anything for advertising.
