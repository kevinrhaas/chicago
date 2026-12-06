// Fixture identities for the local Firestore emulator. No production token or email service.
export const projectId = 'demo-test';
const host = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
if (!/^127\.0\.0\.1:\d+$/.test(host)) throw new Error('Use a loopback Firestore emulator.');
export const emulator = 'http://' + host;
export const fetchFn = (url, init) => fetch(String(url).replace('https://firestore.googleapis.com', emulator), init);
export const emailOf = uid => uid === 'admin' ? 'owner@example.com' : uid + '@example.test';
export function fixtureToken(uid) {
  const now = Math.floor(Date.now() / 1000);
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  return encode({ alg: 'none', typ: 'JWT' }) + '.' + encode({ aud: projectId, sub: uid, user_id: uid, email: emailOf(uid),
    email_verified: true, iat: now, exp: now + 3600, auth_time: now, iss: 'https://securetoken.google.com/' + projectId,
    firebase: { sign_in_provider: 'google.com', identities: {} } }) + '.';
}
export const fixtureAccount = uid => ({ uid, email: emailOf(uid), method: 'google', idToken: async () => fixtureToken(uid) });
