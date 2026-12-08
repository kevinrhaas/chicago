#!/usr/bin/env python3
# q.py CTL JOB_JSON_OR_JS — send one job to a site_films.mjs server and print the answer.
import json, os, sys, time, uuid
ctl, arg = sys.argv[1], sys.argv[2]
if arg.startswith('@'): arg = open(arg[1:]).read()
job = json.loads(arg) if arg.lstrip().startswith('{') else {'type': 'eval', 'js': arg}
T = '/Users/khaas/Chicago4D/chicago-films/chicago/4d/tools/site_films/t4104/'
rd = lambda f: open(T + f).read()
if 'js_file' in job: job['js'] = rd(job.pop('js_file'))
if 'each_file' in job: job['each'] = rd(job.pop('each_file'))
if 'track_file' in job: job.setdefault('track', {})['js'] = rd(job.pop('track_file'))
for k, v in job.pop('replace', {}).items():
    for key in ('js', 'each', 'setup', 'start'):
        if key in job: job[key] = job[key].replace(k, v)
    if 'track' in job and 'js' in job['track']: job['track']['js'] = job['track']['js'].replace(k, v)
    if 'pov' in job and 'js' in job['pov']: job['pov']['js'] = job['pov']['js'].replace(k, v)
name = 'q-' + uuid.uuid4().hex[:8]
tmp = os.path.join(ctl, 'queue', name + '.json.tmp'); json.dump(job, open(tmp, 'w')); os.rename(tmp, tmp[:-4])
done = os.path.join(ctl, 'done', name + '.json')
while not os.path.exists(done): time.sleep(0.3)
time.sleep(0.1); a = json.load(open(done)); os.remove(done)
print(json.dumps(a.get('result'), indent=None)[:int(os.environ.get('QMAX', 4000))] if not a.get('error') else 'ERROR ' + a['error'])
