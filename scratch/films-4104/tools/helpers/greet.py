#!/usr/bin/env python3
# Film 1904-greeting: walk up to a Prairie Avenue person, the outline shows, greet, card opens.
import json, subprocess, sys
C = '/Users/khaas/Chicago4D/f4104/c1904'; Q = '/Users/khaas/Chicago4D/f4104/q.py'
PID = sys.argv[1] if len(sys.argv) > 1 else 'hi_inside_pa1904_mcbirney_hugh_c1900_terry_young'
FID = sys.argv[2] if len(sys.argv) > 2 else '1904-greeting'
q = lambda j: subprocess.run([Q, C, j if isinstance(j, str) else json.dumps(j)], capture_output=True, text=True).stdout.strip()
setup = """
try { api.navigator.close(); } catch {}
try { api.interactKey.dismiss(); } catch {}
if (!document.getElementById('__nolook')) { const s = document.createElement('style'); s.id = '__nolook'; s.textContent = '#look-tag{display:none!important}'; document.head.append(s); }
api.hud.settings.pickMark = 'person';
api.timeOfDay.set('TIME', {date:'1904-05-14'}); for (let i = 0; i < 6; i++) { try { api.step(); } catch {} }
window.__sel = 0; window.__gr = 0;
const a = api.humans.actors.find(x => x.id === 'PID');
return [a.e, a.n, a.state];
""".replace('PID', PID).replace('TIME', sys.argv[3] if len(sys.argv) > 3 else '10:30')
r = json.loads(q(setup)); print('person at', r)
pe, pn = r[0], r[1]
H = 1.55
keys = [
  {"e": pe + 12.5, "n": pn - 3.0, "alt": 1.6, "look": [pe, pn, H], "t": 0},
  {"e": pe + 2.2,  "n": pn - 0.4, "alt": 1.6, "look": [pe, pn, H + 0.05], "t": 0.66},
  {"e": pe + 2.2,  "n": pn - 0.4, "alt": 1.6, "look": [pe, pn, H + 0.05], "t": 1},
]
each = """
if (u > 0.42 && api.interactKey.selected?.id !== 'person:PID') api.interactKey.select('person:PID');
if (u > 0.64 && !window.__gr) { window.__gr = api.interactions.act('person:PID', 'greet'); }
""".replace('PID', PID)
job = {"type": "film", "id": FID, "seconds": 12, "fps": 24, "crf": 22, "ui": True, "walk": True,
       "settle": 8, "path": "keys", "ease_ends": 0.0, "keys": keys, "each": each}
json.dump(job, open('/Users/khaas/Chicago4D/f4104/jobs/greeting.json', 'w'))
print(q(job))
