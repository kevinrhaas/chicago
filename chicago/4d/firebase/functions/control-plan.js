// -----------------------------------------------------------------------
// control-plan.js — console phase 2 (Control): the decisions control.js acts on, kept pure so
// the gate can read every one of them (chicago/4d/tools/test_console_control.mjs).
//
//   accountMove(before, after, now)   a block row changed: disable the account, enable it, or none
//   cutoffs(settings, now)            settings/retention → the oldest bug and visit time kept
//   ERASE                             every collection one person's data sits in, and how it is found
// -----------------------------------------------------------------------

export const EMAIL_RE = /^[^\s@/]+@[^\s@/]+\.[^\s@/]{2,}$/;
export const emailId = (e) => String(e ?? '').trim().toLowerCase();
const DAY = 86_400_000;

/** A Firestore Timestamp, ISO text, Date or millis, as millis (0 when absent). */
export const millisOf = (v) => {
  if (v == null || v === '') return 0;
  if (typeof v === 'number') return v;
  if (v instanceof Date) return v.getTime();
  if (typeof v?.toMillis === 'function') return v.toMillis();
  return Date.parse(String(v)) || 0;
};
/** A block stands while it has no `until`, or its `until` is still ahead. */
export const blockActive = (b, now = Date.now()) => !!b && (!millisOf(b.until) || millisOf(b.until) > now);

/**
 * What the account should become after blocks/<email> went from `before` to `after` (either may be
 * null). A standing block that says `disable` disables it; a block that said `disable` and is gone,
 * ended or no longer says so enables it again. Anything else leaves the account alone, so an
 * account disabled for some other reason is never switched back on by a block it never had.
 */
export function accountMove(before, after, now = Date.now()) {
  if (after && after.disable === true && blockActive(after, now)) return 'disable';
  if (before && before.disable === true) return 'enable';
  return 'none';
}

/** Retention days the rules accept: 0 (keep forever), or 30 to 3650. Anything else keeps forever. */
export const cleanDays = (v) => (Number.isInteger(v) && v >= 30 && v <= 3650 ? v : 0);
/** settings/retention → { bugs, visits }: rows older than these millis go; 0 keeps them all. */
export function cutoffs(settings = {}, now = Date.now()) {
  const b = cleanDays(settings?.bugsDays);
  const v = cleanDays(settings?.visitsDays);
  return { bugs: b ? now - b * DAY : 0, visits: v ? now - v * DAY : 0 };
}

/**
 * One person's data, everywhere (the same collections as Settings › Delete my saved data,
 * renderers/web/js/student-data.js, plus what an admin's lists hold under their address).
 * Kept on purpose: their block (so it still stands), the audit log and the erasure row itself.
 */
export const ERASE = Object.freeze({
  uidDocs: Object.freeze(['visitors', 'readers', 'people']),          // <collection>/<uid>
  uidRows: Object.freeze(['visits', 'bugs']),                          // rows whose uid is theirs
  trees: Object.freeze(['users']),                                     // users/<uid>/** (cloud save, class notes)
  classes: Object.freeze(['classes', 'codes']),                        // classes they teach, their codes, their member rows and hand-ins
  emailDocs: Object.freeze(['access', 'waitlist', 'previewlist', 'teaching', 'placesImportWaitlist', 'placesImportAccess']), // <collection>/<email> (T-3934 teaching)
  emailRows: Object.freeze(['invites', 'messages', 'visits', 'bugs', 'downloads']), // rows whose email is theirs
  kept: Object.freeze(['blocks', 'audit', 'erasures']),
});

/** The erasure row's result: { status, counts, error } (counts only of what went). */
export function erasureResult(counts, error = '') {
  const kept = Object.fromEntries(Object.entries(counts || {}).filter(([, n]) => Number(n) > 0));
  return { status: error ? 'failed' : 'done', counts: kept, error: String(error || '').slice(0, 200) };
}
