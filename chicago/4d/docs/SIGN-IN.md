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
- **The list.** Each entry into a year writes, over Firestore REST
  (`js/visitor-store.js`), `visitors/<uid>` (email, name, method, first and last seen,
  years entered, a count) and one `visits/<id>` row (who, year, device, time). The
  owner reads them at **`/4d/walk/visitors.html`** (sign in with his Google account),
  which also counts entries by year, device and day, and downloads a CSV.
- **Usage.** With `measurementId` set, Firebase Analytics (Google Analytics 4) logs a
  `login` event and an `enter_year` event (year, method, device) beside its own page
  views, sessions, engagement time, countries and devices. No email goes to Analytics.
- **Never a lockout.** Off unless `js/sign-in-config.js` has `enabled: true`, all four
  Firebase values, and the page's host in `hosts` (`chicago.polecat.live` and the dev
  preview's `dev.chicago.polecat.live`); off under automation
  (`navigator.webdriver`: the smoke, photo-match, films); and if Firebase cannot load
  or answer, the visitor goes in. It is a front door, not a lock: the town's files are
  public on a static host, and the panel says why the email is asked for.
- **Sign out.** Settings → About shows "Signed in as …" with a **Sign out** button
  (T-3603, `showAccount` in `js/sign-in.js`). It ends the Firebase session, forgets the
  typed email and reloads, so the gate asks again. The visitors page has its own.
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
  | `chicagoBug` | `bugs/<id>` of kind bug, crash or context | the project's inbox, with a link to the report; at most 3 automatic and 10 bug emails a person (or device) a day; errors are not mailed |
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
      return request.resource.data.keys().hasOnly(['email', 'name', 'method', 'firstSeen', 'firstYear', 'lastSeen', 'lastYear', 'lastDevice', 'visits', 'years'])
        && request.resource.data.email is string && request.resource.data.email.size() <= 254
        && request.resource.data.name is string && request.resource.data.name.size() <= 200;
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
    match /visitors/{uid} {
      allow read, delete: if isOwner() || isSelf(uid);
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
      allow create: if request.auth != null
        && request.resource.data.uid == request.auth.uid
        && request.resource.data.keys().hasOnly(['uid', 'email', 'method', 'year', 'device', 'at'])
        && request.resource.data.email is string && request.resource.data.email.size() <= 254;
    }
    // T-3741: the public site's contact page (site/js/contact.js). Anyone may leave a
    // message, signed in or not; only the owner reads or deletes them (visitors.html).
    match /messages/{id} {
      allow read, delete: if isOwner();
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
    match /users/{uid}/{part}/{id} {
      allow read, delete: if isSelf(uid) && part in ['notebook', 'metfound', 'settings', 'classes'];
      allow create, update: if isSelf(uid) && part in ['notebook', 'metfound', 'settings', 'classes']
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
      allow create: if realSignIn() && classFields(request.resource.data)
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
        && d.email == email && d.rights is list && d.rights.size() <= 2
        && d.rights.hasOnly(['cloud', 'admin'])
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

## Not done (yet)

- **A ping per sign-in.** Firestore cannot send mail by itself; a message per new
  visitor needs a Cloud Function (the Blaze plan) or a scheduled job holding a service
  account key. The visitors page and Analytics' realtime view answer "who came in".
- **Verified email-only**: "Just enter with my email" stays Firebase's anonymous sign-in plus
  the typed address, unverified, as the owner chose (2026-11-13). The invitations already use
  Firebase's email-link sign-in (T-3850), so the same link could replace it if he wants.
