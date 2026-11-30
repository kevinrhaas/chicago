/**
 * The second cloud (the owner, 2026-11-29: "Start the AWS fallback now"): when Google has no GPU
 * machine free near Chicago, the starter asks Amazon for one in Ohio (us-east-2, about as near
 * Chicago as Iowa). Plain node, no dependencies, like the rest of the starter.
 *
 * The starter holds no AWS key. It asks Google for an identity token for its own account and
 * trades it with AWS STS for an hour's credentials on the role tools/stream/aws/setup-aws.sh made,
 * which trusts that one Google account and may only start, list and end chicago-stream machines.
 *
 * A machine is a g6.xlarge (one NVIDIA L4, the GPU Google's g2-standard-4 has) from the newest
 * image tagged app=chicago-stream (tools/stream/aws/build-ami.sh). Its session rides in its
 * user-data as JSON (the keys Google's machines carry as metadata); it reports its steps in its own
 * tags chicago:stage / chicago:ready / chicago:host, as a Google machine does in guest attributes,
 * and ends itself by powering off (it is started to terminate on shutdown).
 */
import crypto from 'node:crypto';

export const AWS_REGION = 'us-east-2';
export const AWS_GPUS = Object.freeze({
  l4: { gpu: 'l4', instanceType: 'g6.xlarge' },
  t4: { gpu: 't4', instanceType: 'g4dn.xlarge' },
});
/** The audience the starter names in the identity token it hands AWS; the role's trust policy
 * accepts it (and the starter's own Google account id) and nothing else. */
export const AWS_AUDIENCE = 'chicago-stream-aws';

// ---- A small XML reader: EC2 and STS answer in XML ------------------------------------------
/** → { name, text, kids: [] } for the document's root. Enough for AWS answers: no attributes that
 * matter, no CDATA, entities limited to the five. */
export function readXml(src) {
  const root = { name: '#', text: '', kids: [] };
  const stack = [root];
  const ent = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  const re = /<(\/?)([A-Za-z_][\w.:-]*)[^>]*?(\/?)>|([^<]+)/g;
  let m;
  const body = String(src).replace(/<\?[\s\S]*?\?>/g, '').replace(/<!--[\s\S]*?-->/g, '');
  while ((m = re.exec(body))) {
    const top = stack[stack.length - 1];
    if (m[4] !== undefined) { top.text += ent(m[4]); continue; }
    if (m[1]) { if (stack.length > 1) stack.pop(); continue; }
    const node = { name: m[2], text: '', kids: [] };
    top.kids.push(node);
    if (!m[3]) stack.push(node);
  }
  return root.kids[0] ?? root;
}
/** The first descendant along a path of names ('a/b/c'). */
export const at = (node, path) => path.split('/').reduce((n, name) => n?.kids.find((k) => k.name === name), node);
/** Its text, trimmed ('' when absent). */
export const textAt = (node, path) => (at(node, path)?.text ?? '').trim();
/** The <item> children of the element at path. */
export const items = (node, path) => (at(node, path)?.kids ?? []).filter((k) => k.name === 'item');

// ---- Signature Version 4 ---------------------------------------------------------------------
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const hmac = (key, s) => crypto.createHmac('sha256', key).update(s).digest();
/** AWS's form encoding: RFC 3986, with spaces as %20. */
export const awsEncode = (s) => encodeURIComponent(String(s)).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
export const formBody = (params) => Object.keys(params).sort().map((k) => `${awsEncode(k)}=${awsEncode(params[k])}`).join('&');
/** The day's signing key: AWS4+secret → date → region → service → aws4_request. */
export const signingKey = (secret, day, region, service) => [day, region, service, 'aws4_request'].reduce((k, x) => hmac(k, x), `AWS4${secret}`);
/** Headers for a signed POST of a form body to host (service in region). */
export function signV4({ host, region, service, body, creds, now = new Date(), type = 'application/x-www-form-urlencoded; charset=utf-8' }) {
  const amzDate = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const day = amzDate.slice(0, 8);
  const headers = { 'content-type': type, host, 'x-amz-date': amzDate };
  if (creds.sessionToken) headers['x-amz-security-token'] = creds.sessionToken;
  const names = Object.keys(headers).sort();
  const canonical = ['POST', '/', '', ...names.map((n) => `${n}:${headers[n]}`), '', names.join(';'), sha256(body)].join('\n');
  const scope = `${day}/${region}/${service}/aws4_request`;
  const toSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256(canonical)].join('\n');
  const key = signingKey(creds.secretAccessKey, day, region, service);
  const signature = crypto.createHmac('sha256', key).update(toSign).digest('hex');
  return { ...headers, authorization: `AWS4-HMAC-SHA256 Credential=${creds.accessKeyId}/${scope}, SignedHeaders=${names.join(';')}, Signature=${signature}` };
}

/** EC2's flattened lists: { 'Filter.1.Name': …, 'Filter.1.Value.1': … }. */
export function filters(list) {
  const out = {};
  list.forEach(([name, values], i) => { out[`Filter.${i + 1}.Name`] = name; values.forEach((v, j) => { out[`Filter.${i + 1}.Value.${j + 1}`] = v; }); });
  return out;
}
/** Tags as RunInstances takes them on the new instance. */
export function tagSpec(tags) {
  const out = { 'TagSpecification.1.ResourceType': 'instance' };
  Object.entries(tags).forEach(([k, v], i) => { out[`TagSpecification.1.Tag.${i + 1}.Key`] = k; out[`TagSpecification.1.Tag.${i + 1}.Value`] = String(v); });
  return out;
}

/** EC2's names for an instance's life, read as Google's (the launch page knows Google's). */
export const STATUS = Object.freeze({ pending: 'STAGING', running: 'RUNNING', 'shutting-down': 'TERMINATED', terminated: 'TERMINATED', stopping: 'STOPPED', stopped: 'STOPPED' });

/** What a refusal from RunInstances means: no capacity here (try elsewhere), or a limit no other
 * zone can lift. */
export function awsRefusal(code) {
  if (/InsufficientInstanceCapacity|InsufficientCapacity|SpotMaxPriceTooLow|InsufficientHostCapacity|Unsupported/.test(code)) return 'stockout';
  if (/VcpuLimitExceeded|MaxSpotInstanceCountExceeded|InstanceLimitExceeded|PendingVerification/.test(code)) return 'quota';
  // A policy over the account says no (2026-11-30: the account's organization denies every Spot
  // launch, on-demand ones pass): try the other market, if there is one to try.
  if (/UnauthorizedOperation/.test(code)) return 'denied';
  return 'error';
}

/** The session a machine carries, as JSON in its user-data (machine/session.sh reads it). */
export function userData({ name, url, token, pass = '', starter = '', play = '' }) {
  return JSON.stringify({ name, 'chicago-url': url, 'session-token': token, ...(pass ? { 'sign-in-pass': pass } : {}), ...(starter ? { 'starter-url': starter } : {}), ...(play ? { 'play-host': play } : {}) });
}

/** The RunInstances call for one session machine. */
export function runParams({ image, gpu, subnet, sg, profile, spot, name, tags, data }) {
  return {
    Action: 'RunInstances', Version: '2016-11-15',
    ImageId: image, InstanceType: gpu.instanceType, MinCount: '1', MaxCount: '1',
    SubnetId: subnet, 'SecurityGroupId.1': sg, 'IamInstanceProfile.Name': profile,
    InstanceInitiatedShutdownBehavior: 'terminate',
    UserData: Buffer.from(data).toString('base64'),
    'MetadataOptions.HttpTokens': 'required', 'MetadataOptions.HttpPutResponseHopLimit': '1',
    ...(spot ? { 'InstanceMarketOptions.MarketType': 'spot', 'InstanceMarketOptions.SpotOptions.SpotInstanceType': 'one-time',
      'InstanceMarketOptions.SpotOptions.InstanceInterruptionBehavior': 'terminate' } : {}),
    ...tagSpec({ Name: name, app: 'chicago-stream', ...tags }),
  };
}

/** A machine from DescribeInstances, in the shape the starter keeps for Google's. */
export function machineOf(i) {
  const tags = Object.fromEntries(items(i, 'tagSet').map((t) => [textAt(t, 'key'), textAt(t, 'value')]));
  const state = textAt(i, 'instanceState/name');
  return {
    cloud: 'aws', id: textAt(i, 'instanceId'), name: tags.Name || textAt(i, 'instanceId'),
    zone: textAt(i, 'placement/availabilityZone'), status: STATUS[state] ?? 'STAGING', state,
    labels: { player: tags.player || '', year: tags.year || '', gpu: tags.gpu || 'l4' },
    created: textAt(i, 'launchTime'), ip: textAt(i, 'ipAddress'), token: tags['chicago:token'] || '', play: tags['chicago:play'] || '',
    said: { stage: tags['chicago:stage'] || '', ready: tags['chicago:ready'] || '', host: tags['chicago:host'] || '' },
  };
}

/**
 * The AWS client. `idToken(audience)` gives a Google identity token for the starter's own account
 * (Cloud Run's metadata server); `role` is the role ARN setup-aws.sh printed.
 */
export function amazon({ role, region = AWS_REGION, sg, profile = 'chicago-stream-machine', fetchFn = fetch, idToken, now = () => new Date() }) {
  let creds = null;
  const host = `ec2.${region}.amazonaws.com`;
  async function credentials() {
    if (creds && Date.parse(creds.expiration) - now().getTime() > 5 * 60e3) return creds;
    const token = await idToken(AWS_AUDIENCE);
    const body = formBody({ Action: 'AssumeRoleWithWebIdentity', Version: '2011-06-15', RoleArn: role, RoleSessionName: 'chicago-stream-starter', DurationSeconds: '3600', WebIdentityToken: token });
    const r = await fetchFn(`https://sts.${region}.amazonaws.com/`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded; charset=utf-8' }, body });
    const doc = readXml(await r.text());
    if (!r.ok) throw new Error(`aws sign-in ${r.status} ${textAt(doc, 'Error/Code')}`);
    const c = at(doc, 'AssumeRoleWithWebIdentityResult/Credentials');
    creds = { accessKeyId: textAt(c, 'AccessKeyId'), secretAccessKey: textAt(c, 'SecretAccessKey'), sessionToken: textAt(c, 'SessionToken'), expiration: textAt(c, 'Expiration') };
    return creds;
  }
  async function call(params) {
    const body = formBody({ Version: '2016-11-15', ...params });
    // Host is signed; fetch sends the same one itself.
    const { host: _signed, ...headers } = signV4({ host, region, service: 'ec2', body, creds: await credentials(), now: now() });
    const r = await fetchFn(`https://${host}/`, { method: 'POST', headers, body });
    const doc = readXml(await r.text());
    return { ok: r.ok, status: r.status, doc, code: r.ok ? '' : (textAt(doc, 'Errors/Error/Code') || String(r.status)), message: r.ok ? '' : textAt(doc, 'Errors/Error/Message') };
  }
  const this_ = {
    cloud: 'aws', region, call,
    async machines() {
      const r = await call({ Action: 'DescribeInstances', ...filters([['tag:app', ['chicago-stream']], ['instance-state-name', ['pending', 'running', 'stopping', 'stopped']]]) });
      if (!r.ok) throw new Error(`aws list ${r.code}`);
      return items(r.doc, 'reservationSet').flatMap((res) => items(res, 'instancesSet')).map(machineOf);
    },
    /** The newest session image (build-ami.sh tags each one app=chicago-stream). */
    async image() {
      const r = await call({ Action: 'DescribeImages', 'Owner.1': 'self', ...filters([['tag:app', ['chicago-stream']], ['state', ['available']]]) });
      if (!r.ok) throw new Error(`aws images ${r.code}`);
      return items(r.doc, 'imagesSet').map((i) => ({ id: textAt(i, 'imageId'), at: textAt(i, 'creationDate') })).sort((a, b) => b.at.localeCompare(a.at))[0]?.id ?? '';
    },
    /** The default subnet of each zone in the region, nearest first by name (a, b, c). */
    async subnets() {
      const r = await call({ Action: 'DescribeSubnets', ...filters([['default-for-az', ['true']]]) });
      if (!r.ok) throw new Error(`aws subnets ${r.code}`);
      return items(r.doc, 'subnetSet').map((s) => ({ id: textAt(s, 'subnetId'), zone: textAt(s, 'availabilityZone') })).sort((a, b) => a.zone.localeCompare(b.zone));
    },
    run: (params) => call(params),
    remove: (m) => call({ Action: 'TerminateInstances', 'InstanceId.1': m.id }),
    sg, profile,
  };
  return this_;
}

/** Start a machine on AWS: Spot in each zone, then on demand (an admin, or everyone when the
 * starter's AWS_DEMAND is on: Amazon gave the account on-demand GPU room before Spot room). The
 * same shape as lib.mjs startMachine's answer, with cloud: 'aws'. */
export async function startOnAws(a, { year, player, admin, demand = false, gpus, url, pass = '', starter = '', play = '' }) {
  const image = await a.image();
  if (!image) return { ok: false, why: 'no capacity', detail: 'no AWS image yet (tools/stream/aws/build-ami.sh)' };
  const subnets = await a.subnets();
  const token = crypto.randomBytes(24).toString('hex');
  const name = `stream-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`;
  const data = userData({ name, url, token, pass, starter, play });
  let last = 'no zone';
  const onDemand = admin || demand;
  for (const spot of onDemand ? [true, false] : [true]) {
    for (const want of gpus) {
      const gpu = AWS_GPUS[want.gpu];
      if (!gpu) continue;
      for (const s of subnets) {
        const r = await a.run(runParams({ image, gpu, subnet: s.id, sg: a.sg, profile: a.profile, spot, name, data,
          tags: { player, year: String(year), gpu: gpu.gpu, 'chicago:token': token, ...(play ? { 'chicago:play': play } : {}) } }));
        if (r.ok) return { ok: true, cloud: 'aws', name, id: textAt(r.doc, 'instancesSet/item/instanceId'), zone: s.zone, spot, token, gpu: gpu.gpu };
        last = `${r.code}: ${r.message}`;
        const why = awsRefusal(r.code);
        // A limit on the account (no GPU quota yet, or one machine already), or a policy that bars
        // Spot, holds in every zone.
        const spotBarred = spot && why === 'denied';
        if (why === 'quota' || spotBarred) { if (spot && onDemand) break; return { ok: false, why: spotBarred ? 'no capacity' : 'quota', detail: last }; }
        if (why === 'error' || why === 'denied') return { ok: false, why: 'no capacity', detail: last };
      }
    }
  }
  return { ok: false, why: 'no capacity', detail: last };
}

/** Cloud Run's own identity token for the starter's account, for the given audience. */
export async function cloudRunIdToken(audience, fetchFn = fetch) {
  const r = await fetchFn(`http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/identity?audience=${encodeURIComponent(audience)}&format=full`, { headers: { 'Metadata-Flavor': 'Google' } });
  if (!r.ok) throw new Error(`identity token ${r.status}`);
  return (await r.text()).trim();
}
