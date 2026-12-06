// Read and verify the named, unbilled development project before changing its rules.
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { collectionsOf, ownerEmailOf } from '../../publish_firestore_rules.mjs';
import { placesDevRules } from './dev-rules.mjs';

export function devRulesTarget(project, number) {
  if (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project || '') || !/^\d{6,20}$/.test(number || ''))
    throw new Error('Set PLACES_FIREBASE_PROJECT and PLACES_FIREBASE_PROJECT_NUMBER from the dev project settings.');
  if (project === 'chicago-61643' || number === '317737441172')
    throw new Error('Refusing the shared production Firebase project.');
  return 'projects/' + project;
}

export async function checkDevRules({ project, number, request, email, apply = false }) {
  const target = devRulesTarget(project, number);
  const rulesApi = 'https://firebaserules.googleapis.com/v1/';
  const info = await request('GET', 'https://firebase.googleapis.com/v1beta1/' + target);
  if (info.projectId !== project || String(info.projectNumber) !== number || info.state !== 'ACTIVE')
    throw new Error('Firebase project identity or state does not match the selected dev target.');
  const billing = await request('GET', 'https://cloudbilling.googleapis.com/v1/' + target + '/billingInfo');
  if (billing.projectId !== project || billing.billingEnabled !== false || billing.billingAccountName)
    throw new Error('Could not verify an unbilled dev project. No rules were written.');
  const databaseName = target + '/databases/(default)';
  const db = await request('GET', 'https://firestore.googleapis.com/v1/' + databaseName);
  if (db.name !== databaseName || db.type !== 'FIRESTORE_NATIVE')
    throw new Error('A default Firestore Native database is required in the selected development project.');
  const releaseName = target + '/releases/cloud.firestore';
  const release = await request('GET', rulesApi + releaseName);
  if (release.name !== releaseName || !release.rulesetName?.startsWith(target + '/rulesets/'))
    throw new Error('The existing Firestore release does not belong to the selected dev project.');
  const live = await request('GET', rulesApi + release.rulesetName);
  const contents = live.source?.files?.map(file => file.content).join('\n');
  if (!contents) throw new Error('Could not read the existing dev rule source.');
  const existingOwner = ownerEmailOf(contents);
  if (existingOwner && email && email !== existingOwner)
    throw new Error('The configured owner differs from the current rule owner. Review the project first.');
  const owner = existingOwner || email;
  if (!/^[^\s@'\\]+@[^\s@'\\]+\.[^\s@'\\]+$/.test(owner || '') || owner.length > 254)
    throw new Error('Set OWNER_EMAIL to the verified development admin address for the initial rules.');
  const source = placesDevRules().replaceAll("'OWNER_EMAIL'", () => "'" + owner + "'");
  const missing = collectionsOf(contents).filter(name => !collectionsOf(source).includes(name));
  if (missing.length) throw new Error('The candidate omits an existing collection: ' + missing.join(', '));
  const result = { project, location: db.locationId, previousRuleset: release.rulesetName };
  if (contents === source) return { ...result, status: 'current' };
  if (!apply) return { ...result, status: 'reviewed' };
  const ruleset = await request('POST', rulesApi + target + '/rulesets', {
    source: { files: [{ name: 'firestore.rules', content: source }] },
  });
  if (!ruleset.name?.startsWith(target + '/rulesets/')) throw new Error('Unexpected compiled ruleset identity.');
  const current = await request('GET', rulesApi + releaseName);
  if (current.rulesetName !== release.rulesetName) throw new Error('The dev release changed during review. Rerun before applying.');
  await request('PATCH', rulesApi + releaseName, { release: { name: releaseName, rulesetName: ruleset.name } });
  const saved = await request('GET', rulesApi + releaseName);
  if (saved.rulesetName !== ruleset.name) throw new Error('The new development rules release was not verified.');
  return { ...result, status: 'applied', ruleset: ruleset.name };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.slice(2).some(arg => arg !== '--apply')) throw new Error('Run with no flags to verify, or with --apply to publish dev rules.');
    const project = process.env.PLACES_FIREBASE_PROJECT;
    const number = process.env.PLACES_FIREBASE_PROJECT_NUMBER;
    devRulesTarget(project, number);
    const token = execFileSync('gcloud', ['auth', 'print-access-token'], { encoding: 'utf8' }).trim();
    const request = async (method, url, body) => {
      const response = await fetch(url, { method, redirect: 'error', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
      if (!response.ok) throw new Error(method + ' ' + new URL(url).pathname + ' returned HTTP ' + response.status);
      return response.json();
    };
    console.log(await checkDevRules({project, number, request, email: process.env.OWNER_EMAIL, apply: process.argv.includes('--apply')}));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
