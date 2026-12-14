// SPDX-License-Identifier: GPL-3.0-or-later
// T-4203. Export one procedural district piece for tools/photo_match.mjs.
import path from 'node:path';
import {createHash} from 'node:crypto';
import {register} from 'node:module';
import fs from 'node:fs';
import {deflateSync, crc32} from 'node:zlib';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const [key,photo]=process.argv.slice(2);
const readings=JSON.parse(fs.readFileSync('docs/RESEARCH/worlds-fairs/1893/sightlines.json'));
if (!photo || !Object.hasOwn(readings,key)) {
  throw Error('Usage: node tools/export_fair_hall_1893.mjs <'+Object.keys(readings).join('|')+'> <photo>');
}
const cam=readings[key];
if (createHash('sha256').update(fs.readFileSync(photo)).digest('hex')!==cam.photo_sha256) {
  throw Error('The reference scan differs. Check the crop and pixel dimensions against the camera controls.');
}
cam.photo=path.resolve(photo);
const {fair_districts}=JSON.parse(fs.readFileSync('data/context/1893.json'));
const b=fair_districts.flatMap(d=>d.buildings).find(r=>r.id===cam.structure_id);
if (!b) throw Error('Missing '+cam.structure_id);
const dest='.hall-review/'+key;
fs.mkdirSync('.hall-review',{recursive:true});
fs.writeFileSync(dest+'.json',JSON.stringify(cam,null,2)+'\n');
const {createFairDistricts}=await import('../renderers/web/js/fair-districts.js');
const {pieces:[{piece}]}=await createFairDistricts([{year:'1893',buildings:[b]}],()=>0,null,'full');
const attrs=piece.geometry.attributes;
const [east,north]=cam.origin_en;
const pos=attrs.position.array;
for(let i=0;i<pos.length;i+=3){
 pos[i]=(pos[i]-east)*cam.scale;
 pos[i+1]*=cam.scale;
 pos[i+2]=(pos[i+2]+north)*cam.scale;
}
// One glTF primitive, using the district triangle order and the renderer’s
// linear colours. The shared DataTexture becomes an embedded RGBA PNG.
const bin=[],bufferViews=[],accessors=[];
let size=0;
function add(buf) {
 const i=bufferViews.push({buffer:0,byteOffset:size,byteLength:buf.length})-1;
 bin.push(buf,Buffer.alloc((4-buf.length%4)%4));size+=buf.length+bin.at(-1).length; return i;
}
const attributes={};
for(const [tag,key] of Object.entries({POSITION:'position',NORMAL:'normal',COLOR_0:'color',TEXCOORD_0:'uv'})){
 const {array,itemSize:n,count}=attrs[key];
 const min=Array(n).fill(Infinity),max=Array(n).fill(-Infinity);
 array.forEach((x,i)=>{ min[i%n]=Math.min(x,min[i%n]);max[i%n]=Math.max(x,max[i%n]); });
 if(!min.every(Number.isFinite))throw Error('bad mesh');
 attributes[tag]=accessors.push({bufferView:add(Buffer.from(array.buffer)),componentType:5126,type:'VEC'+n,count,min,max})-1;
}
function word(n) {const b=Buffer.alloc(4);b.writeUInt32BE(n);return b;}
function block(type,bytes) {
 const data=Buffer.concat([Buffer.from(type),bytes]);
 return Buffer.concat([word(bytes.length),data,word(crc32(data))]);
}
const {width:w,height:h,data}=piece.material.map.image;
const png=Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),block('IHDR',Buffer.concat([word(w),word(h),Buffer.from([8,6,0,0,0])])),
 block('IDAT',deflateSync(Buffer.concat(Array.from({length:h},(_,i)=>Buffer.concat([Buffer.alloc(1),data.subarray(i*4*w,(i+1)*4*w)]))))),block('IEND',Buffer.alloc(0))]);
const image=add(png);
const doc={asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],meshes:[{primitives:[{attributes,material:0}]}],
 materials:[{pbrMetallicRoughness:{metallicFactor:0,roughnessFactor:.88,baseColorTexture:{index:0}}}],
 images:[{bufferView:image,mimeType:'image/png'}],textures:[{source:0}],buffers:[{byteLength:size}],bufferViews,accessors};
let json=Buffer.from(JSON.stringify(doc));json=Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,32)]);
const le=n=>word(n).reverse();
const glb=Buffer.concat([Buffer.from('glTF'),le(2),le(28+json.length+size),le(json.length),Buffer.from('JSON'),json,le(size),Buffer.from('BIN\0'),...bin]);
console.log(key,'full',pos.length/9,'triangles');
fs.writeFileSync(dest+'.glb',glb);
