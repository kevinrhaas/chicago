// -----------------------------------------------------------------------
// preview-plan.js — T-3956 (owner, 2026-12-01): the decisions chicagoDownload (preview.js) acts
// on, kept pure so the gate can read every one of them (tools/test_preview.mjs).
//
// A person with the `preview` right (or an admin, or the owner) asks for a build; the function
// answers with a link to that build's file in the private bucket that works for one hour, and
// writes one downloads/<id> row. No file is ever on a public URL.
// -----------------------------------------------------------------------
import { blockActive } from './control-plan.js';

export const PREVIEW_BUCKET = 'chicago-4d-preview';
export const LINK_SECONDS = 3600;
/** Links handed to one person in a day, at most (a stuck button, or a shared account). */
export const DAILY_LINKS = 10;
export const PLATFORMS = Object.freeze(['mac', 'pc']);
/** The pages that may ask (the browser's CORS check; the token is the real gate). */
export const ORIGINS = Object.freeze([/^https:\/\/(dev\.)?chicago\.polecat\.live$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/]);
const ID_RE = /^[A-Za-z0-9._-]{1,80}$/;
/** Object names publish_preview.mjs writes: <platform>/<version>/<file>.zip */
export const FILE_RE = /^(mac|pc)\/[A-Za-z0-9._-]{1,40}\/[A-Za-z0-9._-]{1,120}\.zip$/;

/** The build a request names: { build: <id> } or { platform } for that platform's newest. */
export function pickBuild(builds = [], ask = {}) {
  const live = builds.filter((b) => b && !b.withdrawn && PLATFORMS.includes(b.platform) && FILE_RE.test(String(b.file || '')));
  if (ask.build != null) {
    if (!ID_RE.test(String(ask.build))) return null;
    return live.find((b) => b.id === ask.build) || null;
  }
  if (!PLATFORMS.includes(ask.platform)) return null;
  return live.filter((b) => b.platform === ask.platform).sort((a, b) => String(b.at).localeCompare(String(a.at)))[0] || null;
}

/**
 * Whether this person may have a link now. → { ok: true } or { ok: false, status, why }
 *   email      their verified sign-in address (lower case), '' when not verified
 *   access     their access/<email> row or null; owner: their address is the owner's
 *   block      their blocks/<email> row or null; today: links already handed to them in 24 h
 */
export function decide({ email = '', owner = false, access = null, block = null, today = 0, build = null, now = Date.now() } = {}) {
  if (!email) return { ok: false, status: 401, why: 'sign in' };
  if (blockActive(block, now)) return { ok: false, status: 403, why: 'blocked' };
  const rights = Array.isArray(access?.rights) ? access.rights : [];
  if (!owner && !rights.includes('preview') && !rights.includes('admin')) return { ok: false, status: 403, why: 'no preview' };
  if (!build) return { ok: false, status: 404, why: 'no build' };
  if (today >= DAILY_LINKS) return { ok: false, status: 429, why: 'too many' };
  return { ok: true };
}

/** The name the browser saves the file as: 4D-Chicago-preview-<version>-<platform>.zip */
export function saveName(build) {
  const v = String(build?.version || 'preview').replace(/[^A-Za-z0-9._-]/g, '');
  return `4D-Chicago-preview-${v}-${build?.platform === 'pc' ? 'PC' : 'Mac'}.zip`;
}
/** The downloads/<id> row the function writes (the console's counts read it). */
export function downloadRow({ uid = '', email = '', build, site = 'live' }) {
  return { uid: String(uid).slice(0, 128), email: String(email).slice(0, 254), build: build.id, platform: build.platform,
    version: String(build.version || '').slice(0, 40), site: site === 'dev' ? 'dev' : 'live' };
}
