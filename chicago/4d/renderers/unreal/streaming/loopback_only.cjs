// Preload for Epic's signalling server: `node --require loopback_only.cjs dist/index.js …`.
// The server has no bind-address option and listens on every interface. This keeps
// every listener it opens (page, players, streamer, SFU) on 127.0.0.1 without
// editing Epic's files.
const net = require('node:net');
const listen = net.Server.prototype.listen;
net.Server.prototype.listen = function (...args) {
  if (Array.isArray(args[0])) return listen.apply(this, args); // already normalised by node
  if (args[0] !== null && typeof args[0] === 'object') args[0] = { ...args[0], host: '127.0.0.1' };
  else if (typeof args[1] === 'string') args[1] = '127.0.0.1';
  else args.splice(1, 0, '127.0.0.1');
  return listen.apply(this, args);
};
