# Sign-in before a year (T-3576)

The owner, 2026-11-13: Google sign-in "when you hit one of the time zone years before
hitting the download", or an email for anyone without a Google account, unverified for
now, with no server; one sign-in for every year; and a list of everyone who has come in,
with some usage numbers.

## How it works

- **Where.** `boot()` in `renderers/web/js/main.js` awaits `signInGate()`
  (`js/sign-in.js`) before the scene is fetched. Every way into a year runs `boot()` —
  the Observatory's cards, the `/1812/` `/1835/` `/1904/` doors and `?year=` links — so
  the one gate stands in front of all of them. The panel takes the arrival device's
  place (`css/signin.css`), in every Appearance, at phone and desktop widths.
- **The ways in** (T-3580; `providers` in `js/sign-in-config.js`, each also switched on
  in the console): **Continue with Google** first, then **Continue with Microsoft**, both
  Firebase popups (a blocked popup falls back to a redirect). Behind a small grey link,
  "No Google or Microsoft account? Sign in with email" (the owner: Google is the way in),
  sits an **email and password** form (sign in, create an account, forgot password) and
  **Just enter with my email**: Firebase anonymous sign-in plus the typed address, not
  verified. The upgrade to verified email-only is Firebase's email-link sign-in.
- **Once.** Firebase keeps the sign-in in the browser for the whole site, so the next
  year and the next visit pass straight through. An email visitor's address is kept in
  `localStorage` (`chicago4d.signin.email`) beside it.
- **The list.** A signed-in arrival at the launch page or a year updates `visitors/<uid>`
  over Firestore REST (`js/visitor-store.js`). The profile records the sign-in method, first
  and last seen, and sites visited. Each year entry also writes one `visits/<id>` row and
  increments the profile's year-entry count in the same commit. People shows visitors with
  zero entries as soon as they have signed in on the launch page. Cloud play has its own
  access grants. Older profiles use available year entries to identify the site.
- **The console (2026-11-30).** `visitors.html` is the management console, phase 1: one
  admin app on the vendored Polecat Shell (`js/console.js`, data in `js/visitors.js`) with
  Overview, Health, People (visitors merged with `access` rights and the `waitlist`), Inbox
  (messages and bugs), Cloud play (the starter's `/sessions`, `/stop`, `/resume`, and
  `launch/cloud`), Export (CSV/JSON made in the browser) and Settings. The owner and staff
  can read the visitor list under the rules below. The console keeps the unfiltered Firestore
  results available to all three site views as the other services load.
- **Archive and reports (phase 4, 2026-11-30).** `js/console-archive.js` (numbers in
  `js/console-report.js`). **Backups:** every night at 08:30 UTC the workflow
  `.github/workflows/chicago-4d-firestore-backup.yml` runs `tools/firestore_backup.mjs` as the
  `FIREBASE_SERVICE_ACCOUNT`: every collection (and the `users/<uid>` and `classes/<id>`
  subcollections) into one file, `firestore-<date>.json.gz.enc`, gzipped and locked with the
  `FIREBASE_BACKUP_KEY` passphrase (AES-256-GCM), because the repository is public and its
  artifacts can be downloaded by anyone signed in to GitHub. It is kept as the run's artifact
  30 days, and the first of each month's copy 90 days (GitHub's most for a public repository); then `backups/<date>` (counts, size,
  run; no data) is written for the console's Archive, which warns on the Overview when no backup
  is 48 hours old. `--decrypt <file>` unlocks a copy on the owner's computer. A restore is the
  owner's: Run workflow with `restore_run` (a backup's run id) and the collections; it adds the
  documents that backup holds and the database lacks, never overwrites or deletes, and only
  counts unless "write" is ticked. **Import:** an admin chooses a CSV (email, rights, note) or a
  JSON list (or an unlocked backup's `access` rows); the browser shows a dry run (added, changed,
  unchanged, refused: not an email, an unknown right, admin from anyone but the owner), and on
  confirm grants each row in turn with `launch-rights.js` `grant`, adding rights and never taking
  one away; then one `imports/<id>` row records it. **Reports:** the week's numbers (the same as
  the email), returning visitors by first-seen week, the path from sign-in to a cloud machine,
  entries by weekday and hour (Central), and devices and system check verdicts. **The weekly
  email:** `firebase/functions/report.js`, scheduled in `index.js` as `chicagoWeeklyReport`,
  Mondays 08:00 Central, to the project's inbox through Resend; its cloud line reads the starter's
  ledger (`gs://chicago-stream-ledger/hours/<month>.json`) only if the functions' service account
  may read that bucket (grant it Storage Object Viewer there), and otherwise points at the
  console. Deployed with the other functions (`firebase deploy --only functions:chicago`).
- **Control (phase 2, 2026-11-30).** The console's Control section (`js/console-control.js`,
  data in `js/control-store.js`) blocks an address (`blocks/<email>`: a reason, an end date or
  none, and "also disable the account"), deletes one person's data everywhere (`erasures/<id>`,
  the owner only, the address typed again), sets how long bug reports and visits are kept
  (`settings/retention`, the owner only, 0 by default) and shows the audit log (`audit/<id>`, one
  add-only row per change made in the console; `js/console-audit.js`). After a sign-in the gate
  reads the visitor's own block (`js/blocks.js`) and, while it stands, says "This account cannot
  enter 4D Chicago" and does not enter (it fails open, like the gate; only a verified address can
  read its own row). The cloud starter's `/start` answers 403 `blocked`. Nobody can block the
  owner or themself, and only the owner blocks an admin. Two roles join cloud play and admin:
  `support` reads people and reports and can block, `viewer` reads the console and changes
  nothing; admins grant them, and staff READ visitors, visits, messages and bugs (writes are
  unchanged). Disabling the account, deleting a person's data and the nightly retention sweep
  are Firebase functions (`firebase/functions/control.js`, deployed with the mail functions:
  `firebase deploy --only functions:chicago`).
- **Console phase 3, Cost and keys (2026-11-30).** `js/console-costs.js` (data in
  `js/costs-data.js`) lists every cloud machine from the starter's admin calls
  (`tools/stream/starter/admin.mjs`: machines, stop all, the month ledgers, the starter's
  settings) with a stop for one or all; spend by month, the starter's cloud play beside the
  paid tools' monthly lines typed in by an admin (`costs/<YYYY-MM>`); the key and tool
  register (`register/<id>`: name, kind, where it lives, who rotates it, last rotated, expiry,
  note), which holds names and dates only, and whose rules refuse any other field and any
  text that looks like a key; and Sign-in (the ways in, the authorized domains, people by
  sign-in method). A key expiring within 60 days turns the Overview's Keys tile amber, an
  expired one red. Both collections are admins only. Until the starter is redeployed
  (`tools/stream/setup.sh`) the page says it is older and shows the live sessions instead.
- **Usage.** With `measurementId` set, Firebase Analytics (Google Analytics 4) logs a
  `login` event and an `enter_year` event (year, method, device) beside its own page
  views, sessions, engagement time, countries and devices. No email goes to Analytics.
- **Never a lockout.** Off unless `js/sign-in-config.js` has `enabled: true`, all four
  Firebase values, and the page's host in `hosts` (`chicago.polecat.live` and the dev
  preview's `dev.chicago.polecat.live`); off under automation
  (`navigator.webdriver`: the smoke, photo-match, films); and if Firebase cannot load
  or answer, the visitor goes in. It is a front door, not a lock: the town's files are
  public on a static host, and the panel says why the email is asked for.
- **Sign out.** Settings → You shows "Signed in as …" with a **Sign out** button
  (T-3603, `showAccount` in `js/sign-in.js`). It ends the Firebase session, forgets the
  typed email and reloads the same year at its sign-in screen. If sign-out fails, the button
  offers another try in place. The visitors page has its own.
- **Crash reports and Report a bug** (T-3743, `js/bug-report.js`). A small bug key at the
  upper right (Settings › Show › On screen turns it off) opens a sheet: a picture of the
  town, the visitor's words, and the device, graphics, memory, year, settings, place and
  recent errors, saved as `bugs/<id>` under their uid. A page the device killed is filed by
  the next load from its black box (`crash`), a display reset at once (`context`), an
  uncaught error once per message (`error`). Bugs, crashes and resets are also emailed to
  the owner (automatic ones at most three a device a day; see **Email**). Each row says
  `live`, `dev` or `local`: one Firebase project serves both sites (the owner, 2026-11-24).
  Nothing is sent from any other host or under automation. The owner reads them on
  `visitors.html`, and an email's link opens its report there (`?bug=<id>`).
- **Confirmed addresses and invitation links** (T-3850). A new email-and-password account
  is sent Firebase's confirmation email; the year opens at once, and cloud play and the
  Admin sheet wait for the confirmed address. An invitation's sign-in link (see **Email**)
  is finished by whichever page it opens (`?invited=<email>` names the address, so it works
  on another device), and the link's fields are then taken out of the address bar.
- **Preview.** `?signin=preview` shows the panel with no Firebase at all;
  `visitors.html?demo` draws the visitors page from invented example.com rows.

## Setting up the Firebase project (the owner, once)

1. <https://console.firebase.google.com> → **Create a project** (e.g. `chicago-4d`).
   Leave Google Analytics **on** and pick or create an Analytics account.
2. **Build → Authentication → Get started → Sign-in method**: enable **Google** (pick
   the support email), **Email/Password** with its **Email link (passwordless sign-in)**
   (the invitations use it, T-3850), **Anonymous**, and **Microsoft** (below). Under
   **Settings → Public-facing name** put `4D Chicago`: Firebase's own emails use it.
3. **Authentication → Settings → Authorized domains → Add domain**:
   `chicago.polecat.live` and `dev.chicago.polecat.live` (the dev preview).
4. **Build → Firestore Database → Create database**: production mode, location
   `nam5 (us-central)`. Then the **Rules** tab: paste the rules below, put the owner's
   Google address where it says `OWNER_EMAIL`, and **Publish**. Since T-3776 a change to
   the rules below is published by the workflow `chicago-4d-firestore-rules.yml` when it
   reaches dev (`tools/publish_firestore_rules.mjs`, with the repository secret
   `FIREBASE_SERVICE_ACCOUNT`); it carries the live owner address across, so the console
   paste is only needed for a brand-new project.
5. **Project settings (gear) → General → Your apps → Web (`</>`)**: register an app
   (nickname `4D Chicago`, no Hosting). Copy `apiKey`, `authDomain`, `projectId`,
   `appId` and `measurementId` from the config it shows into
   `renderers/web/js/sign-in-config.js` and set `enabled: true`. The web config is
   public by design; the rules are what protect the list.

The sign-in and the lists fit Firebase's free allowance. The mail function (below) needs the
Blaze plan, which the project is on since T-3743 (2026-11-24); it runs only when a mail is sent.

## The Mac and PC preview (T-3956)

The owner, 2026-12-01: "add a preview for Mac and pc". The Unreal app (renderers/unreal) is
handed out to people let in from a waitlist, never from the public site.

- **Ask.** The launch page's **Early access** strip under the years (the public site's home
  page links to it as `/4d/#early-access`) holds both waitlists in the same words: **Join the
  cloud waitlist** and **Join the preview waitlist**. A signed-in visitor without the preview
  presses the second, which writes their own `previewlist/<email>` row (which
  preview, from this computer's kind, or both; the device in plain words; the site). The
  `chicagoPreviewAsk` function emails the project's inbox.
- **Let in.** The console's **Downloads** page lists the preview waitlist; **Let in** grants the
  `preview` right ("Mac and PC preview", beside their others) and removes the ask in one
  commit, emails them an invitation, and writes the audit log. People can also be given it by
  hand on the People page.
- **Download.** With the right (or as an admin), the strip shows **Download for Mac** and
  **Download for PC** for each platform with a published build. The page asks the
  `chicagoDownload` function (`js/sign-in-config.js` `preview.function`), which verifies the ID
  token, the right and any block, and answers with a V4 signed link to the build's zip in the
  private bucket `chicago-4d-preview` that works for one hour (at most ten links a person a
  day), writing one `downloads/<id>` row. The page never holds a file's address.
- **Builds.** `tools/publish_preview.mjs` zips a packaged app (`ditto` for a Mac .app), takes its
  SHA-256, uploads it to `gs://chicago-4d-preview/<platform>/<version>/` and lists it as
  `builds/<platform>-<version>`, run as the owner's own gcloud account; `--withdraw <id>` hides
  one. Signing a Mac build is T-3957 (the owner's Apple Developer ID); PC builds are T-3958.
- **One-time setup (owner's gcloud, project chicago-61643):** the bucket, private with uniform
  access (`gcloud storage buckets create gs://chicago-4d-preview --location=us-central1
  --uniform-bucket-level-access --public-access-prevention`); the functions' service account
  may read it (`roles/storage.objectViewer` on the bucket) and sign links as itself
  (`roles/iam.serviceAccountTokenCreator` on itself); then
  `firebase deploy --only functions:chicago` and set the `OWNER_EMAIL` parameter when asked.

## Email (T-3850)

Every email 4D Chicago sends comes from **4D Chicago <noreply@mail.chicago.polecat.live>**,
the same way the family albums (kevinrhaas/custom, `memories/FIREBASE.md` § Album mail) and
Tracker (kevinrhaas/tracker.polecat.live, `docs/FIREBASE.md` § Email) send theirs: no
FormSubmit, no mail app, and nothing a stranger can use to write to anyone.

- **Sent by a Cloud Function** (2nd gen, `us-central1`, codebase `chicago`) in
  `firebase/functions/`, through [Resend](https://resend.com). The page writes the Firestore
  document it already writes; a trigger reads it, sends, and marks it (`mail: sent | failed |
  skipped`, `mailNote`, `mailAt`; an invitation `status`, `error`, `doneAt`). The words are in
  `firebase/functions/mail.js`, and `node tools/test_mail.mjs` checks them.

  | Trigger | On a new | Goes to |
  |---|---|---|
  | `chicagoMessage` | `messages/<id>` (the contact page) | the project's inbox, reply-to the writer |
  | `chicagoBug` | `bugs/<id>` of kind bug, crash, context or machine (the cloud starter's `machine-<name>` row when a machine goes early; the player named from `visitors/<uid>`) | the project's inbox, with a link to the report; at most 3 automatic and 10 bug emails a person (or device) a day; errors are not mailed |
  | `chicagoWaitlist` | `waitlist/<email>` (Join the cloud waitlist) | the project's inbox, reply-to the player |
  | `chicagoInvite` | `invites/<id>` (the Admin sheet) | the person given rights: "<admin> gave you cloud play" with a sign-in link to the launch page; at most 3 to one person in 10 minutes |

  The project's inbox is the address the contact page has always named. The owner's sign-in
  address stays out of the repository.
- **Invitations.** On the launch page's Admin sheet, **Email them an invitation** (on by
  default for a new person) and **Let in** from the waitlist write `invites/<id>` in the same
  commit as the grant. Only an admin may, as themself, for an address that has rights once the
  commit lands (the rule below); the function checks the rights again, makes a sign-in link
  with the Admin SDK (`?invited=<email>`, the live or dev launch page by the row's `site`) and
  sends it. The sheet reads the row back and says whether it went. An expired link still opens
  the launch page, where they sign in with Google, Microsoft or that address.
- **Password reset and the confirmation email** stay with Firebase Authentication's own
  templates, sent from the same domain once it is the templates' custom domain (step 2 below).
  The default `noreply@chicago-61643.firebaseapp.com` sender is the one Yahoo and AOL hold or drop.
- **The switch.** `mail: { function: false }` in `js/sign-in-config.js`, and `MAIL_FUNCTION`
  in `site/js/contact.js` (held equal by `tools/test_mail.mjs`). Off, the contact page and the
  bug reports keep emailing through FormSubmit as before and the Admin sheet offers no
  invitation. On, nothing goes through FormSubmit. **Both are on** since 2026-11-28, when the
  steps below were done on the owner's Mac and a live test was delivered.

`mail.chicago.polecat.live` is a sending name only, never a web page. Setting it up, once:

1. **Resend** (the account the family albums and Tracker use): Domains → Add domain →
   `mail.chicago.polecat.live`, and add the records it lists (a DKIM TXT
   `resend._domainkey.mail.chicago` and the `send.mail.chicago` return-path records) at
   GoDaddy under polecat.live. Then API Keys → create one with **Sending access** for that
   domain only. (Check the plan's domain count: the albums and Tracker already have one each.)
2. **Firebase → Authentication → Templates → (any template) → Customise domain** →
   `mail.chicago.polecat.live`, add the TXT and CNAME records it lists at GoDaddy, and Verify.
   Set each template's sender name to `4D Chicago`. Switch on **Email link (passwordless
   sign-in)** under Sign-in method → Email/Password, so an invitation signs its person in.
3. From `chicago/4d/firebase/`, with the Firebase CLI signed in as the project owner:

       (cd functions && npm install)
       firebase functions:secrets:set RESEND_API_KEY     # paste the key; once
       firebase deploy --only functions:chicago

   The rules are not deployed from there: the `invites` block below publishes with the rest
   when this reaches dev (`chicago-4d-firestore-rules.yml`).
4. Set `mail: { function: true }` in `js/sign-in-config.js` and `MAIL_FUNCTION = true` in
   `site/js/contact.js`, and ship it through dev.

Cost: the functions run only when a mail is sent, well inside the Blaze plan's free tier;
Resend's free plan covers the volume (3,000 emails a month, 100 a day).

### Microsoft

1. Firebase → Authentication → Sign-in method → Add new provider → **Microsoft**; copy the
   callback URL it shows (`https://<project>.firebaseapp.com/__/auth/handler`).
2. **portal.azure.com** (any Microsoft account; a free Azure account if asked) → **App
   registrations → New registration**: name `4D Chicago`; supported account types
   **any organizational directory and personal Microsoft accounts**; redirect URI
   **Web** = the callback URL → Register.
3. Copy the **Application (client) ID** from Overview.
4. **Certificates & secrets → New client secret** (24 months) → copy its **Value**.
5. Paste both into Firebase's Microsoft dialog, enable, Save. The secret expires in 24
   months; renew it before then or Microsoft sign-in stops. A school's IT may block its
   students from consenting to an unverified app; personal accounts always work.

## Sign-in on the site's own address (T-3913)

Google's account chooser says "to continue to <address>", the `authDomain` the page
signs in through; left at the default it reads `chicago-61643.firebaseapp.com`. The
site uses Firebase's "self-host the helper code" option instead, as the family album
in kevinrhaas/custom does:

- `.github/workflows/deploy.yml` copies the helper pages from
  `chicago-61643.firebaseapp.com/__/auth/…` into `site/__/auth/` at each deploy
  (`handler.html`, `iframe.html`, their scripts). Not committed. The step never fails
  the deploy: on any error it removes the copy and warns.
- On the hosts in `SIGN_IN.sameSiteAuth` (`chicago.polecat.live`), `js/sign-in.js`
  signs in through the page's own address once `/__/auth/handler.js` answers; otherwise,
  and on dev.chicago.polecat.live (deployed by kevinrhaas/chicago-dev), it keeps
  firebaseapp.com.
- **One-time console steps, before the promotion that ships this:**
  1. console.cloud.google.com → project `chicago-61643` → APIs & Services → Credentials
     → "Web client (auto created by Google Service)" → Authorized redirect URIs → add
     `https://chicago.polecat.live/__/auth/handler`; Authorized JavaScript origins → add
     `https://chicago.polecat.live`. Keep the firebaseapp.com entries. Save.
  2. portal.azure.com → App registrations → the 4D Chicago app → Authentication → Web →
     Redirect URIs → add `https://chicago.polecat.live/__/auth/handler`. Keep the old one.

For the chooser to show a **name** ("Polecat") rather than an address, the project's
Google Auth Platform branding needs that app name, a logo, `polecat.live` as an
authorised domain and a completed brand verification.

## Firestore rules

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function isOwner() {
      return request.auth != null
        && request.auth.token.email == 'OWNER_EMAIL'
        && request.auth.token.email_verified == true;
    }
    function visitorFields() {
      let d = request.resource.data;
      return d.keys().hasOnly(['email', 'name', 'method', 'firstSeen', 'firstYear', 'lastSeen', 'lastYear', 'lastDevice', 'visits', 'years', 'sites'])
        && d.email is string && d.email.size() <= 254
        && d.name is string && d.name.size() <= 200
        && (!('sites' in d) || (d.sites is list && d.sites.size() <= 3 && d.sites.hasOnly(['live', 'dev', 'local'])));
    }
    function bugFields(d) {
      return d.keys().hasOnly(['uid', 'email', 'kind', 'comment', 'year', 'site', 'build', 'device', 'gpu', 'place', 'link', 'page', 'env', 'errors', 'steps', 'shot', 'at'])
        && ((request.auth == null && d.uid == '') || (request.auth != null && d.uid == request.auth.uid))
        && d.kind in ['bug', 'crash', 'context', 'error']
        && d.uid is string && d.uid.size() <= 128
        && d.email is string && d.email.size() <= 254
        && d.kind is string && d.kind.size() <= 10
        && d.comment is string && d.comment.size() <= 4000
        && d.year is string && d.year.size() <= 10
        && d.site is string && d.site.size() <= 10
        && d.build is string && d.build.size() <= 80
        && d.device is string && d.device.size() <= 160
        && d.gpu is string && d.gpu.size() <= 200
        && d.place is string && d.place.size() <= 200
        && d.link is string && d.link.size() <= 600
        && d.page is string && d.page.size() <= 300
        && d.env is string && d.env.size() <= 20000
        && d.errors is string && d.errors.size() <= 8000
        && d.steps is string && d.steps.size() <= 20000
        && d.shot is string && d.shot.size() <= 900000
        && d.at is timestamp;
    }
    // T-3776: the visitor reads and deletes their own row too (Settings › About › Delete my
    // saved data, js/student-data.js); every collection that holds a visitor's data lets them.
    function isSelf(uid) {
      return request.auth != null && request.auth.uid == uid;
    }
    // Console phase 2 (Control, owner 2026-11-30): roles beside cloud play and admin, read from the
    // person's own access/<email> row. `support` reads people and reports and may block; `viewer`
    // reads the console and changes nothing. Self-contained (it reads the token itself), so the
    // reads below may use it. Staff READ visitors, visits, messages and bugs; writes are unchanged.
    function hasRight(r) {
      return request.auth != null && request.auth.token.firebase.sign_in_provider != 'anonymous'
        && request.auth.token.email is string && request.auth.token.email_verified == true
        && exists(/databases/$(database)/documents/access/$(request.auth.token.email.lower()))
        && r in get(/databases/$(database)/documents/access/$(request.auth.token.email.lower())).data.rights;
    }
    function isSupport() {
      return hasRight('support');
    }
    function isStaff() {
      return isOwner() || hasRight('admin') || hasRight('support') || hasRight('viewer');
    }
    // T-3934 (owner, 2026-12-01, "Teachers you approve"): only a teacher the owner or an admin
    // approved (the `teacher` right), an admin, or the owner makes a class.
    function isTeacher() {
      return isOwner() || hasRight('teacher') || hasRight('admin');
    }
    match /visitors/{uid} {
      allow read, delete: if isOwner() || isSelf(uid);
      allow read: if isStaff();
      allow create, update: if request.auth != null && request.auth.uid == uid && visitorFields();
    }
    // T-3645: the reader's ages (Settings › Display › Reading age), read and written by
    // the reader alone, so another device opens at the same age.
    match /readers/{uid} {
      allow read, delete: if request.auth != null && request.auth.uid == uid;
      allow create, update: if request.auth != null && request.auth.uid == uid
        && request.resource.data.keys().hasOnly(['ages', 'at'])
        && request.resource.data.ages is list && request.resource.data.ages.size() <= 5;
    }
    match /visits/{id} {
      allow read, delete: if isOwner() || isSelf(resource.data.uid);
      allow read: if isStaff();
      allow create: if request.auth != null
        && request.resource.data.uid == request.auth.uid
        && request.resource.data.keys().hasOnly(['uid', 'email', 'method', 'year', 'surface', 'destination', 'device', 'site', 'at'])
        && ((request.resource.data.get('surface', 'years') == 'years'
             && 'year' in request.resource.data && request.resource.data.year is string && request.resource.data.year.matches('[0-9]{4}')
             && request.resource.data.get('destination', request.resource.data.year) == request.resource.data.year)
          || (request.resource.data.get('surface', '') == 'places'
             && !('year' in request.resource.data)
             && request.resource.data.destination in ['aon-lobby', 'wine-store']))
        && request.resource.data.email is string && request.resource.data.email.size() <= 254
        && (!('site' in request.resource.data) || request.resource.data.site in ['live', 'dev', 'local']);
    }
    // T-3741: the public site's contact page (site/js/contact.js). Anyone may leave a
    // message, signed in or not; only the owner reads or deletes them (visitors.html).
    match /messages/{id} {
      allow read, delete: if isOwner();
      allow read: if isStaff();
      allow create: if request.resource.data.keys().hasOnly(['name', 'email', 'topic', 'message', 'page', 'at'])
        && request.resource.data.name is string && request.resource.data.name.size() > 0 && request.resource.data.name.size() <= 120
        && request.resource.data.email is string && request.resource.data.email.size() <= 200
        && request.resource.data.topic is string && request.resource.data.topic.size() <= 60
        && request.resource.data.message is string && request.resource.data.message.size() > 0 && request.resource.data.message.size() <= 5000
        && request.resource.data.page is string && request.resource.data.page.size() <= 200
        && request.resource.data.at is timestamp;
    }
    // T-3743: crash reports and Report a bug (renderers/web/js/bug-report.js). Anyone in the
    // app may file one under their own uid, or with none when sign-in let them in without
    // one; only the owner reads them all (visitors.html), and a visitor their own (T-3776).
    match /bugs/{id} {
      allow read, delete: if isOwner() || (resource.data.uid != '' && isSelf(resource.data.uid));
      allow read: if isStaff();
      allow create: if bugFields(request.resource.data);
    }
    // T-3644: the visitor's own person (renderers/web/js/visitor-person.js), theirs alone.
    match /people/{uid} {
      allow read, delete: if request.auth != null && request.auth.uid == uid;
      allow create, update: if request.auth != null && request.auth.uid == uid
        && request.resource.data.keys().hasOnly(['person', 'at'])
        && request.resource.data.person is string && request.resource.data.person.size() <= 4000;
    }
    // T-3777: cloud save (renderers/web/js/cloud-save.js): the field notebook, people met and
    // places found, and Settings, under the account's own uid and nobody else's, never from
    // a sign-in with the email alone. `at` is the server's own time.
    // T-3778 adds `classes`: the student's own note of the class they are in.
    // T-3779 adds `routes`: the routes a teacher keeps on their account.
    match /users/{uid}/{part}/{id} {
      allow read, delete: if isSelf(uid) && part in ['notebook', 'metfound', 'settings', 'classes', 'routes'];
      allow create, update: if isSelf(uid) && part in ['notebook', 'metfound', 'settings', 'classes', 'routes']
        && request.auth.token.firebase.sign_in_provider != 'anonymous'
        && request.resource.data.keys().hasOnly(['v', 'deleted', 'at'])
        && request.resource.data.v is string && request.resource.data.v.size() <= 800000
        && request.resource.data.deleted is bool
        && request.resource.data.at == request.time;
    }
    // T-3778: classes (renderers/web/js/classes.js). A teacher makes a class; its join code
    // is a document of its own that a signed-in student reads by name, never by listing.
    // Joining writes the student's own member row, checked against a live code for that
    // class. Only the class's teacher reads its roster and hand-ins; a student reads only
    // their own. Never from a sign-in with the email alone.
    function realSignIn() {
      return request.auth != null && request.auth.token.firebase.sign_in_provider != 'anonymous';
    }
    function classOf(classId) {
      return get(/databases/$(database)/documents/classes/$(classId)).data;
    }
    function teaches(classId) {
      return request.auth != null && classOf(classId).teacher == request.auth.uid;
    }
    function inClass(classId) {
      return request.auth != null
        && exists(/databases/$(database)/documents/classes/$(classId)/members/$(request.auth.uid));
    }
    function words(v, max) {
      return v is string && v.size() <= max;
    }
    function classFields(d) {
      return d.keys().hasOnly(['teacher', 'teacherName', 'name', 'group', 'code', 'open', 'createdAt'])
        && d.teacher == request.auth.uid
        && words(d.name, 80) && d.name.size() > 0
        && words(d.group, 40) && words(d.teacherName, 80) && words(d.code, 12)
        && d.open is bool && d.createdAt is timestamp;
    }
    match /classes/{classId} {
      allow list: if realSignIn() && resource.data.teacher == request.auth.uid;
      allow get: if request.auth != null && (resource.data.teacher == request.auth.uid || inClass(classId));
      allow create: if realSignIn() && isTeacher() && classFields(request.resource.data)
        && request.resource.data.open == true && request.resource.data.createdAt == request.time
        && getAfter(/databases/$(database)/documents/codes/$(request.resource.data.code)).data.classId == classId;
      allow update: if realSignIn() && resource.data.teacher == request.auth.uid
        && classFields(request.resource.data)
        && request.resource.data.createdAt == resource.data.createdAt
        && (request.resource.data.code == ''
          || getAfter(/databases/$(database)/documents/codes/$(request.resource.data.code)).data.classId == classId);
      allow delete: if request.auth != null && resource.data.teacher == request.auth.uid;

      match /members/{uid} {
        function memberFields(d) {
          return d.keys().hasOnly(['uid', 'name', 'code', 'joinedAt', 'lastIn'])
            && d.uid == uid && words(d.name, 60) && d.name.size() > 0 && words(d.code, 12)
            && d.joinedAt is timestamp && d.lastIn == request.time;
        }
        allow read: if isSelf(uid) || teaches(classId);
        allow create: if isSelf(uid) && realSignIn() && memberFields(request.resource.data)
          && request.resource.data.joinedAt == request.time
          && get(/databases/$(database)/documents/codes/$(request.resource.data.code)).data.classId == classId
          && get(/databases/$(database)/documents/codes/$(request.resource.data.code)).data.expires > request.time
          && classOf(classId).open == true;
        allow update: if isSelf(uid) && realSignIn() && memberFields(request.resource.data)
          && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['lastIn', 'name']);
        allow delete: if isSelf(uid) || teaches(classId);
      }
      // T-3779: a route the teacher assigned to the class. The teacher writes it; the class's
      // members read it (Jaunts › From your teacher). The packed route is the link's own object.
      match /routes/{id} {
        allow get, list: if teaches(classId) || inClass(classId);
        allow create, update: if realSignIn() && teaches(classId)
          && request.resource.data.keys().hasOnly(['title', 'year', 'v', 'teacherName', 'at'])
          && words(request.resource.data.title, 80) && request.resource.data.year in ['1812', '1835', '1871', '1904']
          && words(request.resource.data.v, 8000) && words(request.resource.data.teacherName, 80)
          && request.resource.data.at == request.time;
        allow delete: if request.auth != null && teaches(classId);
      }
      // T-3780: Lead the class. One document, `lead`: where the teacher is leading the class
      // (on, the year, the stop as text). The teacher writes it; the class's members read it.
      match /live/{doc} {
        allow get: if doc == 'lead' && (teaches(classId) || inClass(classId));
        allow create, update: if realSignIn() && doc == 'lead' && teaches(classId)
          && request.resource.data.keys().hasOnly(['on', 'year', 'v', 'at'])
          && request.resource.data.on is bool
          && request.resource.data.year in ['', '1812', '1835', '1871', '1904']
          && words(request.resource.data.v, 400) && request.resource.data.at == request.time;
        allow delete: if request.auth != null && teaches(classId);
      }
      match /handins/{id} {
        function handinFields(d) {
          return d.keys().hasOnly(['uid', 'name', 'entryId', 'kind', 'topic', 'title', 'v', 'at'])
            && d.uid == request.auth.uid && id == request.auth.uid + '_' + d.entryId
            && words(d.entryId, 100) && d.entryId.size() > 0
            && d.kind in ['note', 'person', 'photo'] && d.topic in ['', 'reflection', 'case', 'route']
            && words(d.name, 60) && words(d.title, 200) && words(d.v, 400000)
            && d.at == request.time;
        }
        allow read: if (request.auth != null && resource.data.uid == request.auth.uid) || teaches(classId);
        allow create, update: if realSignIn() && handinFields(request.resource.data)
          && inClass(classId) && classOf(classId).open == true;
        allow delete: if (request.auth != null && resource.data.uid == request.auth.uid) || teaches(classId);
      }
    }
    match /codes/{code} {
      allow get: if realSignIn();
      allow create: if realSignIn()
        && request.resource.data.keys().hasOnly(['classId', 'teacher', 'className', 'teacherName', 'expires', 'at'])
        && request.resource.data.teacher == request.auth.uid
        && words(request.resource.data.classId, 40) && words(request.resource.data.className, 80)
        && words(request.resource.data.teacherName, 80)
        && request.resource.data.at == request.time
        && request.resource.data.expires is timestamp
        && request.resource.data.expires <= request.time + duration.value(31, 'd')
        && code.size() == 6
        && getAfter(/databases/$(database)/documents/classes/$(request.resource.data.classId)).data.teacher == request.auth.uid;
      allow delete: if request.auth != null && resource.data.teacher == request.auth.uid;
    }
    // T-3797: launch access (js/launch-rights.js). Rights by sign-in address, so the owner
    // pre-assigns them before a person ever signs in (owner's choice 2026-11-27: rights by
    // email only, no access keys). The owner is an admin by his sign-in; only he grants or
    // takes away admin. A player reads only their own rights and may delete them.
    function myEmail() {
      return request.auth.token.email.lower();
    }
    function verified() {
      return realSignIn() && request.auth.token.email is string && request.auth.token.email_verified == true;
    }
    function isAdmin() {
      return verified() && (isOwner()
        || (exists(/databases/$(database)/documents/access/$(myEmail()))
          && 'admin' in get(/databases/$(database)/documents/access/$(myEmail())).data.rights));
    }
    function accessFields(d, email) {
      return d.keys().hasOnly(['email', 'rights', 'note', 'by', 'at'])
        && d.email == email && d.rights is list && d.rights.size() <= 6
        && d.rights.hasOnly(['cloud', 'admin', 'support', 'viewer', 'preview', 'teacher'])
        && words(d.note, 200) && words(d.by, 254)
        && d.at == request.time;
    }
    match /access/{email} {
      allow get: if (verified() && myEmail() == email) || isAdmin();
      allow list: if isAdmin();
      allow create: if isAdmin() && accessFields(request.resource.data, email)
        && (isOwner() || !('admin' in request.resource.data.rights));
      allow update: if isAdmin() && accessFields(request.resource.data, email)
        && (isOwner() || (!('admin' in request.resource.data.rights) && !('admin' in resource.data.rights)));
      allow delete: if (verified() && myEmail() == email)
        || (isAdmin() && (isOwner() || !('admin' in resource.data.rights)));
    }
    // Console phase 4 (owner, 2026-11-30): the nightly backup's list. The backup workflow
    // (tools/firestore_backup.mjs) writes one row a night as the service account, which these
    // rules do not bind: its date, kind, counts, size and run. Admins read it; nobody writes it.
    match /backups/{id} {
      allow get, list: if isAdmin();
    }
    // An admin's import of people with rights (the console's Archive): how many rows it added,
    // changed and left alone, by whom, written after its grants. Never changed or deleted.
    match /imports/{id} {
      allow get, list: if isAdmin();
      allow create: if isAdmin()
        && request.resource.data.keys().hasOnly(['by', 'kind', 'added', 'changed', 'unchanged', 'at'])
        && request.resource.data.by == myEmail()
        && request.resource.data.kind in ['csv', 'json', 'backup']
        && request.resource.data.added is int && request.resource.data.added >= 0
        && request.resource.data.changed is int && request.resource.data.changed >= 0
        && request.resource.data.unchanged is int && request.resource.data.unchanged >= 0
        && request.resource.data.at == request.time;
    }
    // T-3934: a request to teach, by one's own verified address (the school and a note for the
    // owner); admins list it. Approving is an admin's grant of `teacher` above, which removes the
    // request in the same commit; turning it down deletes it.
    match /teaching/{email} {
      allow get, delete: if (verified() && myEmail() == email) || isAdmin();
      allow list: if isAdmin();
      allow create: if verified() && myEmail() == email
        && request.resource.data.keys().hasOnly(['email', 'name', 'school', 'note', 'at'])
        && request.resource.data.email == email
        && words(request.resource.data.name, 80) && words(request.resource.data.school, 120)
        && request.resource.data.school.size() > 0
        && words(request.resource.data.note, 400) && request.resource.data.at == request.time;
    }
    // The cloud play waitlist (owner, 2026-11-27): a signed-in player without cloud play adds
    // themself, by their own verified address; only admins list it. Letting someone in is an
    // admin's grant above, and removes their waitlist row in the same commit.
    match /waitlist/{email} {
      allow get, delete: if (verified() && myEmail() == email) || isAdmin();
      allow list: if isAdmin();
      allow create: if verified() && myEmail() == email
        && request.resource.data.keys().hasOnly(['email', 'name', 'year', 'check', 'at'])
        && request.resource.data.email == email
        && words(request.resource.data.name, 80) && words(request.resource.data.year, 4)
        && words(request.resource.data.check, 80) && request.resource.data.at == request.time;
    }
    // Places invitations are independent of Cloud Play and app downloads.
    match /placesImportWaitlist/{email} {
      allow get, delete: if (verified() && myEmail() == email) || isAdmin();
      allow list: if isAdmin();
      allow create: if verified() && myEmail() == email
        && !exists(/databases/$(database)/documents/placesImportAccess/$(email))
        && request.resource.data.keys().hasOnly(['email', 'at'])
        && request.resource.data.email == email && request.resource.data.at == request.time;
    }
    match /placesImportAccess/{email} {
      allow get, delete: if (verified() && myEmail() == email) || isAdmin();
      allow list: if isAdmin();
      allow create: if isAdmin()
        && exists(/databases/$(database)/documents/placesImportWaitlist/$(email))
        && !existsAfter(/databases/$(database)/documents/placesImportWaitlist/$(email))
        && request.resource.data.keys().hasOnly(['email', 'at'])
        && request.resource.data.email == email && request.resource.data.at == request.time;
    }
    // T-3956 (owner, 2026-12-01): the Mac and PC preview. A signed-in player without the
    // `preview` right asks for it by their own verified address, saying which build (mac, pc
    // or both) and the device they asked from; only admins list it. Letting someone in is an
    // admin's grant of `preview` above, and removes their row in the same commit.
    match /previewlist/{email} {
      allow get, delete: if (verified() && myEmail() == email) || isAdmin();
      allow list: if isAdmin();
      allow create: if verified() && myEmail() == email
        && request.resource.data.keys().hasOnly(['email', 'name', 'platform', 'device', 'site', 'at'])
        && request.resource.data.email == email
        && request.resource.data.platform in ['mac', 'pc', 'both']
        && words(request.resource.data.name, 80) && words(request.resource.data.device, 120)
        && request.resource.data.site in ['live', 'dev']
        && request.resource.data.at == request.time;
    }
    // The published preview builds, one row each, written by tools/publish_preview.mjs as the
    // owner's Google account (IAM, which these rules do not bind). People with the preview read
    // them to see what they can download; staff read them in the console. No page writes one.
    // The files are in a private bucket, reached only through chicagoDownload's hour-long link.
    match /builds/{id} {
      allow get, list: if hasRight('preview') || isStaff();
    }
    // One row per download link handed out, written by chicagoDownload. Staff read them.
    match /downloads/{id} {
      allow get, list: if isStaff();
    }
    // Console phase 3 (owner, 2026-11-30): the key and tool register and the month's
    // hand-entered bills (js/costs-data.js), admins only. A register row is names, places and
    // dates, never a secret: any field not in its list is refused, each is short, and text with
    // a long unbroken run of letters and digits or a private key's header is refused, so a key's
    // value cannot be stored by accident.
    function plainWords(v, max) {
      return words(v, max) && !v.matches('(?s).*([A-Za-z0-9+=_]{32,}|-----BEGIN|AIza[0-9A-Za-z_-]{20}).*');
    }
    function day(v) {
      return v is string && v.matches('([0-9]{4}-[0-9]{2}(-[0-9]{2})?)?');
    }
    match /register/{id} {
      allow get, list, delete: if isAdmin();
      allow create, update: if isAdmin()
        && request.resource.data.keys().hasOnly(['name', 'kind', 'where', 'rotatedBy', 'lastRotated', 'expires', 'note', 'by', 'at'])
        && plainWords(request.resource.data.name, 80) && request.resource.data.name.size() > 0
        && plainWords(request.resource.data.kind, 40) && plainWords(request.resource.data.where, 160)
        && plainWords(request.resource.data.rotatedBy, 120) && plainWords(request.resource.data.note, 200)
        && day(request.resource.data.lastRotated) && day(request.resource.data.expires)
        && request.resource.data.by == myEmail() && request.resource.data.at == request.time;
    }
    function dollarsOk(v) {
      return v is number && v >= 0 && v <= 10000;
    }
    match /costs/{month} {
      allow get, list: if isAdmin();
      allow create, update: if isAdmin() && month.matches('[0-9]{4}-[0-9]{2}')
        && request.resource.data.keys().hasOnly(['fal', 'elevenlabs', 'resend', 'hosting', 'other', 'note', 'by', 'at'])
        && dollarsOk(request.resource.data.fal) && dollarsOk(request.resource.data.elevenlabs)
        && dollarsOk(request.resource.data.resend) && dollarsOk(request.resource.data.hosting)
        && dollarsOk(request.resource.data.other) && plainWords(request.resource.data.note, 200)
        && request.resource.data.by == myEmail() && request.resource.data.at == request.time;
    }
    // T-3850: an admin ticked "Email them an invitation", or let someone in from the waitlist
    // (portal/launch-access.js). Written in the same commit as the grant, as the admin
    // themself, for an address that has rights once that commit lands; the mail function
    // (firebase/functions) sends it and marks the row, and the admin reads it back.
    match /invites/{id} {
      allow get: if isAdmin();
      allow create: if isAdmin()
        && request.resource.data.keys().hasOnly(['email', 'by', 'site', 'at'])
        && request.resource.data.by == myEmail()
        && words(request.resource.data.email, 254)
        && request.resource.data.site in ['live', 'dev']
        && request.resource.data.at == request.time
        && existsAfter(/databases/$(database)/documents/access/$(request.resource.data.email))
        && getAfter(/databases/$(database)/documents/access/$(request.resource.data.email)).data.rights.size() > 0;
    }
    // Console phase 2 (Control, owner 2026-11-30; js/control-store.js, firebase/functions/control.js).
    // blocks/<email>: the sign-in gate and the cloud starter refuse a standing block, read by the
    // person's own verified address; admins and support list and write them. Nobody blocks the
    // owner or themself; only the owner blocks, or lifts a block on, an admin.
    function heldAdmin(email) {
      return exists(/databases/$(database)/documents/access/$(email))
        && 'admin' in get(/databases/$(database)/documents/access/$(email)).data.rights;
    }
    function blockable(email) {
      return email != 'OWNER_EMAIL' && email != myEmail() && (!heldAdmin(email) || isOwner());
    }
    function blockFields(d, email) {
      return d.keys().hasOnly(['email', 'reason', 'until', 'disable', 'by', 'at'])
        && d.email == email && words(d.reason, 300) && d.disable is bool
        && (!('until' in d) || d.until is timestamp)
        && d.by == myEmail() && d.at == request.time;
    }
    match /blocks/{email} {
      allow get: if (verified() && myEmail() == email) || isAdmin() || isSupport();
      allow list: if isAdmin() || isSupport();
      allow create, update: if (isAdmin() || isSupport()) && blockable(email) && blockFields(request.resource.data, email);
      allow delete: if (isAdmin() || isSupport()) && blockable(email);
    }
    // erasures/<id>: the owner asks for one person's data to go everywhere; the function deletes
    // it and marks the row done or failed. Admins read them. Nobody changes or deletes one.
    match /erasures/{id} {
      allow get, list: if isAdmin();
      allow create: if isOwner()
        && request.resource.data.keys().hasOnly(['email', 'uid', 'account', 'by', 'at'])
        && words(request.resource.data.email, 254) && request.resource.data.email.size() > 0
        && words(request.resource.data.uid, 128) && request.resource.data.account is bool
        && request.resource.data.by == myEmail() && request.resource.data.at == request.time;
    }
    // settings/retention: how many days bug reports and visits are kept (0 keeps them), set by the
    // owner; the nightly function deletes older rows and writes settings/retentionRun. Staff read.
    function days(v) {
      return v is int && (v == 0 || (v >= 30 && v <= 3650));
    }
    match /settings/{doc} {
      allow get: if isStaff();
      allow create, update: if isOwner() && doc == 'retention'
        && request.resource.data.keys().hasOnly(['bugsDays', 'visitsDays', 'by', 'at'])
        && days(request.resource.data.bugsDays) && days(request.resource.data.visitsDays)
        && request.resource.data.by == myEmail() && request.resource.data.at == request.time;
    }
    // audit/<id>: one row for every change made in the console (who, what, to whom, when).
    // Admins and support add their own; admins read; nobody changes or deletes one.
    match /audit/{id} {
      allow get, list: if isAdmin();
      allow create: if (isAdmin() || isSupport())
        && request.resource.data.keys().hasOnly(['by', 'action', 'target', 'detail', 'at'])
        && request.resource.data.by == myEmail()
        && request.resource.data.action in ['grant', 'let-in', 'waitlist-remove', 'cloud-open', 'cloud-close', 'stop', 'resume', 'block', 'unblock', 'erase', 'retention', 'starter-settings', 'register', 'bill', 'import']
        && words(request.resource.data.target, 254) && words(request.resource.data.detail, 500)
        && request.resource.data.at == request.time;
    }
    match /launch/{doc} {
      allow get: if request.auth != null;
      allow write: if isAdmin() && doc == 'cloud'
        && request.resource.data.keys().hasOnly(['ready', 'note', 'by', 'at'])
        && request.resource.data.ready is bool && words(request.resource.data.note, 200)
        && words(request.resource.data.by, 254) && request.resource.data.at == request.time;
    }
  }
}
```

`tools/test_bug_report.mjs` holds the fields and lengths `bug-report.js` writes to the
`bugFields` rule above (T-3743). Until that rule is pasted, reports are refused and only the
email copy reaches the owner.

`tools/test_sign_in.mjs` holds the fields `visitor-store.js` writes to the two
`hasOnly` lists above, so a new field cannot ship without its rule; `tools/test_reading_level.mjs`
holds `readers/{uid}` to the fields `reading-level.js` writes (T-3645). Until the
`readers/{uid}` rule is pasted, a reader's ages stay on their device and the console says so once.

**Contact messages (T-3741)** are kept at `messages/<auto id>`: the public site's contact
form writes one per message, unauthenticated; with the mail function on (T-3850) that row is
what gets emailed, and until then the form also asks FormSubmit, so a message survives
FormSubmit failing. The owner reads them on the visitors page, newest
first. Until the rule above is pasted the write is refused, the page says the messages are
not readable yet, and the form still sends through FormSubmit (or offers the mailto).
`tools/test_sign_in.mjs` holds `site/js/contact.js`'s write to the `hasOnly` list.

**The visitor's own person (T-3644)** is kept at `people/<uid>`: the choice made on the
Settings card's You tab, as one JSON string, readable and writable by that visitor only.
Until the rule above is pasted into the console the writes are refused and the choice
stays on the device it was made on (the console says so once); nothing else changes.
`tools/test_visitor_person.mjs` holds `visitor-person.js`'s write to the `hasOnly` list.

**Lead the class (T-3780)** is one document per class, `classes/<id>/live/lead`: on or
off, the year, and the stop the teacher stood at when they pressed "Bring the class here"
(e, n, which way they faced, the place's name) as text of at most 400 letters. The teacher
writes it; the class's members read it, every 10 seconds while they have "Go with my
teacher" on. Closing the class deletes it with the rest. `tools/test_classes.mjs` holds
`classes.js`'s `leadWrite` to the `hasOnly` list.

**Teachers you approve (T-3934).** The owner chose, 2026-12-01, that only teachers he (or an
admin) approves make classes. `access/<email>` takes a fifth right, `teacher`, and the classes rule
creates a class only for `isTeacher()`: the owner, an approved teacher, or an admin. Anyone else
sees **Ask to teach** in Guide › For teachers › Your classes, which writes `teaching/<email>` (their
verified address, name, the school they name and a note, at most 120 and 400 letters). The
launch page's Admin sheet lists them under *Teachers asking*: **Approve** grants `teacher` (kept
with any rights they had) and deletes the request in one commit; **Turn down** deletes it. A
class made before this stays its teacher's. No email is sent on approval (the mail function's
invitation speaks of cloud play and admin), and none to the owner when someone asks: the Admin
sheet is where requests are seen. `tools/test_launch_rights.mjs` holds the write and the flow;
`tools/test_launch_rights_emulator.mjs` and `tools/test_classes_emulator.mjs` run the rules.

## Classmates in town: the Realtime Database (T-3780)

Seeing classmates in town needs positions every 2 seconds, which Firestore would bill per
write. It uses Firebase's **Realtime Database** instead, through REST and its event stream
(no SDK). Until the database exists the page never offers it: the teacher's card says
"Not switched on yet" and nothing is sent.

To switch it on (the owner, once; done 2026-12-01, the database created in the console and the
rules published with `firebase deploy --only database`):

1. Firebase console, project chicago-61643, **Build > Realtime Database > Create
   Database**. Pick **United States (us-central1)** and **Start in locked mode**.
2. **Rules** tab: paste `chicago/4d/firebase/database.rules.json` (generated from
   `class-together.js` `DATABASE_RULES`; `tools/test_class_together.mjs` fails when they
   drift) and **Publish**.
3. Copy the database's address (`https://chicago-61643-default-rtdb.firebaseio.com`) into
   `renderers/web/js/sign-in-config.js` as `firebase.databaseURL`.

What the rules allow:

- `rooms/<teacherUid>/<classId>`: the switch and the class list (uid: first name), written
  only by that teacher, read by them and by the uids the list names.
- `town/<teacherUid>/<classId>/<year>/<uid>`: one person's place (first name, e, n, facing,
  server time), written only by that person, only while the room is open and lists them,
  under the name the room lists; read only by the room. The teacher may clear it all.
- Nothing else is readable or writable. No chat or messages: a place holds no text but
  the name the teacher's list gave.

Cost: the free plan allows 100 connections at once and 10 GB a month downloaded. A class
of 30 for an hour is about 200 MB at worst (`tools/test_class_together.mjs` prints the
estimate), so a few classes a week fit the free plan.

## Not done (yet)

- **A ping per sign-in.** Firestore cannot send mail by itself; a message per new
  visitor needs a Cloud Function (the Blaze plan) or a scheduled job holding a service
  account key. The visitors page and Analytics' realtime view answer "who came in".
- **Verified email-only**: "Just enter with my email" stays Firebase's anonymous sign-in plus
  the typed address, unverified, as the owner chose (2026-11-13). The invitations already use
  Firebase's email-link sign-in (T-3850), so the same link could replace it if he wants.
