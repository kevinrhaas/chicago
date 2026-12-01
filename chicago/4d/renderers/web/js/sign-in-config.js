/**
 * T-3576: the sign-in gate's switch and its Firebase project.
 *
 * The gate stays OFF until `enabled` is true AND the four Firebase values below are
 * filled in. With it off the app is exactly as before: no panel, and not one Firebase
 * byte is fetched (js/sign-in.js imports the SDK only when the gate is on).
 *
 * These values come from the Firebase console (Project settings → Your apps → Web app
 * → SDK setup and configuration → Config). A Firebase web config is public by design:
 * it names the project, it does not unlock it. What protects the visitor list is the
 * Firestore security rules in docs/SIGN-IN.md, which only the owner's Google account
 * can read through.
 *
 * `hosts` is where the gate runs: the site and its dev preview (served from
 * dev.chicago.polecat.live since 2026-11-13). Anywhere else (a local serve, the smoke, a
 * tool's Playwright page) it stays off, so the gate never blocks a test or a film. Each
 * host must also be on Firebase's Authentication → Settings → Authorized domains.
 */
export const SIGN_IN = {
  enabled: true,
  hosts: ['chicago.polecat.live', 'dev.chicago.polecat.live'],
  // The ways in, each switched on in the Firebase console too (Authentication → Sign-in
  // method): 'google' and 'microsoft' are the big buttons; 'password' (email and password)
  // and 'email' (the email alone, Firebase's Anonymous provider) wait behind the grey link.
  providers: ['google', 'microsoft', 'password', 'email'],
  // T-3776: the one switch for Stage 1's cloud features (cloud save, classes, shared routes,
  // follow the teacher; T-3777..T-3780). Every one checks cloudFeaturesOn() in
  // js/student-data.js before it writes. The owner switched it on, 2026-11-27 ("Turn on the
  // cloud features"); docs/STUDENT-DATA.md says what each feature keeps, and a school gets the
  // agreement (docs/STUDENT-DATA-AGREEMENT.md) before its classes use them.
  cloudFeatures: true,
  // T-3794: the cloud play starter (tools/stream/setup.sh prints its address). Empty: the
  // launch page's cloud button says cloud play is opening soon and starts nothing.
  streamStarter: 'https://chicago-stream-starter-1018543092614.us-central1.run.app',
  // T-3850: email (docs/SIGN-IN.md § Email). The mail function (chicago/4d/firebase/functions)
  // sends the contact page's messages, bug reports, waitlist asks and cloud play invitations
  // with Resend from noreply@mail.chicago.polecat.live, the way the family albums and Tracker
  // do, in place of FormSubmit. On since 2026-11-28: the function is deployed (us-central1,
  // codebase `chicago`), its secret set, and a live test was delivered. Off would send the
  // contact page and bug reports back through FormSubmit, and hide the Admin sheet's invitation. site/js/contact.js carries the same switch
  // (MAIL_FUNCTION), held equal to this one by tools/test_mail.mjs.
  mail: { function: true },
  // T-3956: the Mac and PC preview's download function (firebase/functions/preview.js), which
  // hands someone with the preview an hour-long link to a build in the private bucket. Empty:
  // the launch page's Download says downloads are not switched on.
  preview: { function: 'https://us-central1-chicago-61643.cloudfunctions.net/chicagoDownload' },
  firebase: {
    apiKey: 'AIzaSyBxCJiD-E2s72C5WV8J101WtjCqDxGztDw',
    authDomain: 'chicago-61643.firebaseapp.com',
    projectId: 'chicago-61643',
    appId: '1:317737441172:web:8c54d8aaa876cdd424e181',
    // Optional: Google Analytics for the usage numbers. Empty skips Analytics.
    measurementId: 'G-L7XSC6H69J',
    // T-3780: the Realtime Database that carries classmates' places in town (docs/SIGN-IN.md §
    // Classmates in town), created 2026-12-01. Empty, the teacher's card says the town is not
    // switched on yet, and nothing is sent.
    databaseURL: 'https://chicago-61643-default-rtdb.firebaseio.com',
  },
  // T-3913: sign-in served from the site's own address. On these hosts Google's
  // account chooser says "continue to chicago.polecat.live" instead of the
  // firebaseapp.com project address, and Google and Microsoft come back to the same
  // site, which Safari and iPhones need. deploy.yml copies Firebase's helper pages to
  // site/__/auth/ at every deploy (the family album's step, kevinrhaas/custom);
  // js/sign-in.js uses them only once they answer, else keeps `authDomain` above.
  // dev.chicago.polecat.live is deployed elsewhere, so it keeps firebaseapp.com.
  sameSiteAuth: ['chicago.polecat.live'],
};
