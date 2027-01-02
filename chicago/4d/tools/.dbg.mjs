import { register } from 'node:module';import { readFile } from 'node:fs/promises';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) { if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true}; if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true}; return next(s,c); }`)}`, import.meta.url);
const Q=await import('../renderers/web/js/basin-quay-1893.js');
const doc=JSON.parse(await readFile(new URL('../data/context/1893.json',import.meta.url)));
const q=Q.basinQuay1893(doc.fair_furnishings,()=>1.718,doc.fair_basin,null,'light');
const P=[[+process.argv[2],+process.argv[3]]];
for(const [e,n] of P){console.log(q.frame.of(e,n));
 for(const f of q.footprints){const c=f.pts.map(([x,y])=>q.frame.of(x,y));const d=Math.min(...c.map(([a,r])=>{const o=q.frame.of(e,n);return Math.hypot(a-o[0],r-o[1])}));if(d<14)console.log(f.id,c.map(x=>x.map(v=>+v.toFixed(1)).join(',')).join(' '),f.top.toFixed(1));}
 for(const r of q.rows){if(Math.hypot(r[1]-e,r[2]-n)<9)console.log(r[0],q.frame.of(r[1],r[2]).map(v=>v.toFixed(1)))}}
