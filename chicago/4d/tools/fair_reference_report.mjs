#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Feed the JSON output of check_fair_photos.mjs to this script.
import {readFileSync} from 'node:fs';
const report=JSON.parse(readFileSync(0,'utf8'));
console.log(`# Chicago 4D fair reference register

This snapshot covers both July 1 reconstructions. It records what can be compared from the fair catalogue. A reference may be a drawing, a photograph of another year or a group view. A link alone cannot establish a match or the date a feature opened.

[1893](#1893) · [1933](#1933) · [Review instructions](PHOTO-CHECKS.md) · [Six visitor districts](SIX-DISTRICTS.md)

Each gallery number opens the original catalogue record. External sources open the relevant plate, guide page or archival record. The data key is searchable in the comparison tool. A dash in both columns means the register still needs a view. Some sites have other documentary evidence, including maps and written descriptions.
`);
for(const [year,{sites,cameras}] of Object.entries(report)) {
  const entries=Object.entries(sites);
  const gaps=entries.filter(([,r])=>!r.views.length && !r.references.length);
  console.log(`## ${year}

${entries.length-gaps.length} of ${entries.length} sites have at least one reference. ${gaps.length} still need a linked view.

| Site | Gallery sources | External sources | Data key |
| --- | --- | --- | --- |`);
  const link=(caption,url)=>`[${caption}](<${url}>)`;
  for(const [id,row] of entries.sort((a,b)=>a[1].label.localeCompare(b[1].label,'en'))) {
    const held=row.views.map((v,i)=>link(i+1,cameras[v].source));
    const external=row.references.map(r=>{
      const key=r.id.slice(('source-'+year+'-').length);
      const label=/^\d+$/.test(key) ? (year==='1893'?'Plate ':'Scan ')+key :
        key.startsWith('shepp-') ? 'Shepp '+key.slice(6) :
        key.startsWith('viewbook-') ? 'View Book '+key.slice(9) :
        /^(loc|uic)-/.test(key) ? key.toUpperCase() : r.title;
      return link(label,r.source);
    });
    console.log('| '+[row.label.replaceAll('|','\\|'), held.join(' · ') || '—', external.join(' · ') || '—','`'+id+'`'].join(' | ')+' |');
  }
  if(year==='1893') console.log();
}
