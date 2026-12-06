// Assemble the isolated dev rules from the shared baseline and the reviewed Places delta.
import { readFileSync } from 'node:fs';
import { rulesFromDoc } from '../../publish_firestore_rules.mjs';

const sharedSource = new URL('../../../docs/SIGN-IN.md', import.meta.url);
const accessSource = new URL('./dev-places-access.rules', import.meta.url);
const sharedVisitFields = `        && request.resource.data.keys().hasOnly(['uid', 'email', 'method', 'year', 'device', 'site', 'at'])`;
const devVisitFields = `        && request.resource.data.keys().hasOnly(['uid', 'email', 'method', 'year', 'surface', 'destination', 'device', 'site', 'at'])
        && ((request.resource.data.get('surface', 'years') == 'years'
             && 'year' in request.resource.data && request.resource.data.year is string && request.resource.data.year.matches('[0-9]{4}')
             && request.resource.data.get('destination', request.resource.data.year) == request.resource.data.year)
          || (request.resource.data.get('surface', '') == 'places'
             && !('year' in request.resource.data)
             && request.resource.data.destination in ['aon-lobby', 'wine-store']))`;

export function placesDevRules(shared = rulesFromDoc(readFileSync(sharedSource, 'utf8'))) {
  const visit = /^    match \/visits\/\{id\} \{\n[\s\S]*?^    \}/gm;
  const blocks = [...shared.matchAll(visit)];
  if (blocks.length !== 1 || blocks[0][0].split(sharedVisitFields).length !== 2)
    throw new Error('The shared visit rules changed. Review the dev visit fields before deploying.');
  if (/match \/(?:placesImport(?:Waitlist|Access)|visitorIdentityLinks)\//.test(shared))
    throw new Error('The shared rules already contain Places import grants. Review the dev rules.');
  const access = readFileSync(accessSource, 'utf8').trimEnd();
  return shared.replace(visit, block => block.replace(sharedVisitFields, devVisitFields) + '\n' + access);
}
