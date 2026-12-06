import { checkMatterPak } from './places-preflight.js';

self.onmessage = async ({ data: file }) => {
  try { self.postMessage({ result: await checkMatterPak(file) }); }
  catch (error) { self.postMessage({ error: error.message }); }
};
