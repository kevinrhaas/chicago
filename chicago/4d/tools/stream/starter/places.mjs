/** The starter fronts only the private Places API. The CPU service verifies the original
 * Firebase bearer with this starter's lib.mjs. No worker, file path or destination is
 * selected by the caller. No streaming machine or ledger is touched by these routes. */
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

export function privatePlacesGateway({ address, origins }) {
  let upstream;
  if (address) {
    upstream = new URL(address);
    if (upstream.username || upstream.password || upstream.origin + '/' !== upstream.href
        || !(upstream.protocol === 'https:' || (upstream.protocol === 'http:' && ['127.0.0.1','[::1]'].includes(upstream.hostname)))) {
      throw new Error('Configure a fixed HTTPS CPU origin, or an HTTP loopback origin.');
    }
  }
  return async (req, res, url) => {
    if (url.pathname !== '/places' && !url.pathname.startsWith('/places/')) return false;
    const origin = req.headers.origin;
    const headers = { 'Cache-Control': 'private, no-store', Vary: 'Origin', 'X-Content-Type-Options': 'nosniff' };
    function message(status, reason) {
      res.writeHead(status, { ...headers, 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ message: reason })); return true;
    }
    if (origin) {
      if (!origins.includes(origin)) return message(403, 'Unrecognized launcher origin.');
      Object.assign(headers, { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type' });
    }
    const ready = url.pathname === '/places/ready';
    const collection = url.pathname === '/places';
    const item = /^\/places\/[a-f0-9-]{36}(?:\/(model|save))?$/.exec(url.pathname);
    const review = /^\/places\/[a-f0-9-]{36}\/geometry(?:\/(propose|apply|job|shell|piece-[a-z0-9-]{1,56}))?$/.exec(url.pathname);
    if (url.search || (!ready && !collection && !item && !review)) return message(404, 'Place unavailable.');
    if (req.method === 'OPTIONS') { res.writeHead(204, headers); res.end(); return true; }
    let allowed = ['GET'];
    if (collection) allowed = ['GET', 'POST'];
    if (item && !item[1]) allowed = ['GET', 'DELETE'];
    if (item?.[1] === 'save' || ['propose', 'apply'].includes(review?.[1])) allowed = ['POST'];
    if (review?.[1] === 'job') allowed = ['DELETE'];
    if (!allowed.includes(req.method)) return message(405, 'Unsupported operation.');
    if (!upstream) return message(503, 'The private CPU import service is not enabled.');
    if (!/^Bearer \S+$/.test(req.headers.authorization || '')) return message(401, 'Sign in to use your private library.');
    const controller = new AbortController();
    const abort = () => controller.abort();
    res.once('close', abort);
    try {
      const options = { method: req.method, redirect: 'error', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(45000)]),
        headers: { Authorization: req.headers.authorization } };
      if (req.method === 'POST') {
        // Check the invitation at the private service before relaying any upload bytes.
        const admission = await fetch(new URL('/places/ready', upstream), { ...options, method: 'GET' });
        await admission.body?.cancel();
        if (!admission.ok) return message(admission.status, 'Private import access could not be confirmed.');
        options.headers['Content-Type'] = req.headers['content-type'] || 'application/octet-stream';
        options.body = req; options.duplex = 'half';
      }
      const reply = await fetch(new URL(url.pathname, upstream), options);
      res.writeHead(reply.status, { ...headers, 'Content-Type': reply.ok && (item?.[1] === 'model' || review?.[1] === 'shell' || review?.[1]?.startsWith('piece-')) ? 'model/gltf-binary' : 'application/json' });
      if (reply.body) await pipeline(Readable.fromWeb(reply.body), res);
      else res.end();
    } catch {
      if (!res.headersSent && !res.destroyed) message(503, 'The private CPU service is unavailable. Try again later.');
      else if (!res.destroyed) res.destroy();
    } finally { res.off('close', abort); }
    return true;
  };
}
