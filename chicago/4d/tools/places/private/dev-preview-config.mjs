// Generate sign-in-config.js for a separate preview tree. The public build does not import this.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const project = 'chicago-places-dev-t4003';
const app = '1:650369308307:web:0007d531c68c83120b9f66';
const domains = ['dev.chicago.polecat.live', 'localhost', '127.0.0.1'];

export function previewConfigSource(webApp, canonicalApp) {
  const { projectId, appId, authDomain, apiKey } = webApp;
  if (projectId !== project || appId !== app || authDomain !== project + '.firebaseapp.com'
      || typeof apiKey !== 'string' || !/^AIza[\w-]{35}$/.test(apiKey)) {
    throw new Error('Supply the registered Places dev web app configuration.');
  }
  const config = { enabled: true, hosts: domains, providers: ['google', 'password'],
    cloudFeatures: false, streamStarter: '', mail: { function: false }, preview: { function: '' },
    sameSiteAuth: [], firebase: { projectId, appId, authDomain, apiKey } };
  if (canonicalApp) {
    if (canonicalApp.projectId !== 'chicago-61643' || canonicalApp.authDomain !== 'chicago-61643.firebaseapp.com'
        || canonicalApp.appId !== '1:317737441172:web:8c54d8aaa876cdd424e181' || !/^AIza[\w-]{35}$/.test(canonicalApp.apiKey)) {
      throw new Error('Supply the registered canonical web app configuration.');
    }
    const { projectId, appId, authDomain, apiKey } = canonicalApp;
    config.visitorSources = { canonical: { projectId, appId, authDomain, apiKey }, dev: config.firebase };
  }
  return 'const preview = ' + JSON.stringify(config) + ';\n'
    + "export const SIGN_IN = preview.hosts.includes(globalThis.location?.hostname) ? preview"
    + " : { enabled:false, hosts:[], firebase:{}, providers:[], cloudFeatures:false, streamStarter:'', mail:{function:false}, preview:{function:''}, sameSiteAuth:[] };\n";
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const input = JSON.parse(readFileSync(0, 'utf8'));
  process.stdout.write(previewConfigSource(input.dev || input, input.canonical));
}
