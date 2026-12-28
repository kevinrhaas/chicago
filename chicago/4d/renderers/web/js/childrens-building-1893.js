// SPDX-License-Identifier: GPL-3.0-or-later
// T-4672. Official Directory p. 196 and facing plate, A Week at the Fair
// p. 154. See CHILDRENS-BUILDING.md for the conflicting dimensions and ornament.
import { roofFlag } from './roof-cloth-1893.js';
import { facadeKit } from './facade-frame-1893.js';

export function drawChildrens(record, datum, bottom, api) {
  const {light, slab} = api;
  const {pts, height_m: roof} = record.parts[0];
  const {frames, turned} = facadeKit(api, datum);
  const sides = frames(pts), north = sides[6], mid = north.len / 2;
  const wall = '#efe6cf', trim = '#fff7e1', sill = '#d0c1a6', metal = '#45483c';
  const blue = '#516f85', gold = '#c39955', oak = '#795034', dark = '#423327';

  // The two arches are the north entrances. Behind the nearer (western)
  // arch there is room for a reception desk beside the through line.
  function doorway(f, x, west) {
    const w = 1.93, h = 4.41, spring = h-w;
    f.wall(x-3.4,x+3.4,bottom-datum,5,wall,0,
      {x,w,y0:.075,y1:h,arch:true,rec:3.6,jamb:sill,fill:dark});
    for (const side of [-1,1]) {
      const u = x+side*.48;
      f.fill(u-.46,u+.46,.08,2.39,-3.56,'door');
      f.block(x+side*w-.11,x+side*w+.11,-.02,.11,.07,spring,trim);
      const e = x+side*1.48;
      f.fill(e-.36,e+.36,.82,2.37,-3.55,'glass');
    }
    for (const dx of [-1.88,-1.03,1.03,1.88]) f.block(x+dx-.05,x+dx+.05,-3.59,-3.46,.08,2.46,oak);
    for (const dx of [-.118,.118]) f.block(x+dx-.026,x+dx+.026,-3.55,-3.42,.97,1.27,gold);
    f.block(x-1.9,x+1.9,-3.6,-3.46,2.37,2.45,oak);
    for (const d of [-.18,-.38,-.58]) f.up(x-w,x+w,.081,d-.044,d,metal);
    for (const d of [-.46,-1.71,-2.95]) {
      // Glazed side lights behind the two entrances, with a dado below.
      const glass = '#506062';
      f.right(x-w+.01,d-.55,d+.26,1.08,2.31,glass);
      f.left(x+w-.01,d-.55,d+.26,1.08,2.31,glass);
      for (const side of [-1,1]) {
        const edge = x+side*(w-.05);
        f.box(edge-.027,edge+.027,d-.56,d+.28,.96,1.07,oak);
        f.box(edge-.023,edge+.023,d-.15,d-.11,1.07,2.33,oak);
      }
    }
    for (const d of [-1.37,-2.61]) {
      f.block(x-w,x-w+.09,d-.06,d+.06,.08,2.36,oak);
      f.block(x+w-.09,x+w,d-.06,d+.06,.08,2.36,oak);
    }
    f.panel(x-.98,x+.98,2.45,2.86,'#708087',-3.54);
    for (let i=-2;i<=2;i++) f.panel(x+i*.476-.03,x+i*.476+.03,2.45,2.86,oak,-3.53);
    // Raised archivolt and key at the crown.
    const rim = (a,r) => [x+r*Math.cos(a),spring+r*Math.sin(a),.112];
    const steps = light ? 8 : 16;
    for (let i=0;i<steps;i++) {
      const a = i*Math.PI/steps, b = (i+1)*Math.PI/steps;
      f.face(trim,rim(a,w),rim(a,w+.25),rim(b,w+.25),rim(b,w));
    }
    f.block(x-.14,x+.14,0,.16,h-.045,h+.34,sill,true);
    if (!west) return;
    // The gallery and nursery are separate. The desk, ledger and position
    // of the closed inner leaves illustrate reception, not an open passage.
    f.box(x+.47,x+1.86,-1.37,-.71,.077,.93,oak);
    f.block(x+.57,x+1.76,-.71,-.672,.17,.79,dark);
    f.block(x+.61,x+1.72,-.67,-.65,.21,.75,oak);
    f.box(x+.425,x+1.895,-1.44,-.65,.93,1.005,dark);
    f.box(x+.66,x+1.29,-1.25,-.795,1.005,1.05,'#4e5f48');
    for (const a of [.68,.985]) f.box(x+a,x+a+.28,-1.22,-.82,1.05,1.072,trim);
    if (!light) {
      for (let j=0;j<7;j++) f.up(x+.7,x+.94,1.076,-1.19+j*.05,-1.185+j*.05,blue);
      turned(f.P(x+1.5,-1.05),[[1.005,.088],[1.09,.085],[1.13,.047],[1.17,.05],[1.18,0]],8,metal);
      for (const u of [.51,1.8]) f.panel(x+u-.012,x+u+.012,.14,.84,gold,-.695);
    }
  }

  function sash(f, x, upper, arch = false, w = .62) {
    const y0 = upper ? 5.74 : 1.05, y1 = upper ? 8.65 : 4.03;
    f.wall(x-w-.2,x+w+.2,upper?5:.39,upper?9.08:5,wall,0,
      {x,w,y0,y1,arch,rec:.205,jamb:sill});
    f.block(x-w-.093,x+w+.093,-.012,.135,y0-.09,y0,trim,true);
    f.panel(x-w,x+w,y1-.61,y1-.508,upper?dark:trim,-.153);
    if (!light) {
      f.panel(x-.026,x+.026,y0,y1-(arch?w:0),dark,-.14);
      f.panel(x-w,x+w,y0+1.26,y0+1.32,dark,-.135);
    }
  }

  // Single lights below, close triplets above. The returns and the unseen
  // rear repeat the photographed west wing's rhythm.
  function rows(f, a, b, groups) {
    const step = (b-a)/(3*groups);
    for (const upper of [false,true]) {
      const low = upper ? 5 : .39, high = upper ? 9.08 : 5;
      let last = a;
      for (let i=0;i<groups*3;i++) {
        const inset = upper ? step-1.78 : .38;
        const x = a+(i+.5)*step+(1-i%3)*inset;
        f.panel(last,x-.82,low,high,wall);
        sash(f,x,upper);
        last = x+.82;
      }
      f.panel(last,b,low,high,wall);
    }
  }

  function medallion(f,x) {
    const point = (i,r) => [x+Math.cos(i*Math.PI/6)*r,9.24+Math.sin(i*Math.PI/6)*r,.059];
    for (let i=0;i<12;i++) {
      f.face(gold,point(i,.13),point(i,.21),point(i+1,.21),point(i+1,.13));
      f.face(trim,[x,9.24,.059],point(i,.13),point(i+1,.13));
    }
  }

  for (const [i,f] of sides.entries()) {
    const L = f.len;
    if (i===6) {
      // North offices between two public galleries, three round heads above.
      for (const s of [-1,1]) {
        const x = mid+s*10;
        doorway(f,x,s>0);
        const a = s===1 ? mid+6.6 : mid-13.4;
        for (let k=0;k<2;k++) {
          const u = x+(k-.5)*1.87;
          f.wall(a+k*3.4,a+(k+1)*3.4,5,9.08,wall,0,
            {x:u,w:.73,y0:5.74,y1:8.65,arch:true,rec:.23,jamb:sill});
        }
        const start = s===1 ? mid+13.4 : 0;
        const end = s===1 ? L : mid-13.4;
        f.panel(start,end,bottom-datum,9.08,wall);
        for (const upper of [false,true]) {
          const low = upper?5:.39, high = upper?9.08:5;
          const l = mid+(s===1 ? 3.3 : -6.6);
          f.wall(l,l+3.3,low,high,wall,0,{x:l+1.65,w:.48,y0:upper?5.17:2.14,y1:upper?7.94:4.8,rec:.24});
        }
      }
      for (const u of [-2.2,0,2.2]) {
        const x = mid+u;
        for (const upper of [false,true]) {
          f.panel(x-1.1,x-.91,upper?5:.39,upper?9.08:5,wall);
          sash(f,x,upper,upper,.71);
          f.panel(x+.91,x+1.1,upper?5:.39,upper?9.08:5,wall);
        }
      }
      f.panel(mid-6.6,mid+6.6,bottom-datum,.39,metal);
    } else {
      f.panel(0,L,bottom-datum,.39,metal);
      if (L<4) f.panel(0,L,.39,9.08,wall);
      else rows(f,0,L,L>40 ? 5 : L>20 ? 3 : 1);
    }
    f.panel(0,L,9.08,roof,wall);
    f.block(0,L,0,.045,9.1,9.39,blue);
    f.panel(0,L,9.12,9.15,gold,.051);
    if (L>=20) for (let j=0;j<4;j++) medallion(f,L*(j+.5)/4);
    f.block(0,L,0,.29,9.63,9.82,trim,true);
    if (!light) for (let x=.2;x<L-.11;x+=.42) f.block(x-.07,x+.07,0,.17,9.49,9.63,sill);
    // Continuous low curb with the wire enclosure behind. The stockier
    // posts and two top wires are visible in the Directory photograph.
    f.box(0,L,-.26,0,roof,roof+.36,wall);
    const count = Math.ceil(L/2.95);
    for (let j=0;j<count;j++) {
      const x = .085+(L-.17)*j/count;
      f.box(x-.038,x+.038,-.2,-.12,roof+.36,roof+2.48,metal);
    }
    for (const h of [1.89,2.32]) f.box(0,L,-.18,-.14,roof+h,roof+h+.038,metal);
    if (!light) {
      for (let h=.57;h<1.89;h+=.22) f.panel(0,L,roof+h,roof+h+.01,metal,-.16);
      for (let x=.22;x<L;x+=.235) f.panel(x,x+.01,roof+.36,roof+2.32,metal,-.165);
    }
  }
  slab(pts,datum+roof,'#bbad91');

  // Two hip-roof stair heads over the north offices. Nothing below or
  // above the roof is registered as a walkable deck.
  // A striped flag rises behind the west enclosure on the plate.
  const pole = north.P(mid+22,-15.75);
  turned(pole,[[roof,.057],[roof+3.94,.047],[roof+3.99,.081],[roof+4.08,0]],8,metal);
  roofFlag(api.vertex,pole,[pole[0],pole[1]-2.48],datum+roof+3.88,1.28,light,
    {colors:['#ac352c','#fff3dd'],bands:13,canton:'#2f4267',stars:true});

  const f = north;
  for (const s of [-1,1]) {
    const x = mid+s*4.95;
    f.box(x-1.67,x+1.67,-4.36,-.38,roof,roof+3.32,wall);
    f.box(x-1.8,x+1.8,-4.48,-.24,roof+3.32,roof+3.47,trim);
    f.cap(x-1.8,x+1.8,-4.48,-.24,roof+3.47,roof+4.18,'#775c46',.52);
    // The photograph shows shallow round-headed panels on the stair heads.
    f.panel(x-1.02,x+1.02,roof+.52,roof+1.82,sill,-.36);
    for (let j=0;j<12;j++) {
      const fan = k => [x+Math.cos(k*Math.PI/12)*1.02,roof+1.82+Math.sin(k*Math.PI/12)*1.02,-.36];
      f.face(sill,[x,roof+1.82,-.36],fan(j),fan(j+1));
    }
    const back = frames([f.P(x-1.67,-.38),f.P(x+1.67,-.38),f.P(x+1.67,-4.36),f.P(x-1.67,-4.36)])[2];
    back.fill(1.03,2.31,roof+.03,roof+2.52,.021,'door');
    back.block(.94,2.4,0,.12,roof+2.52,roof+2.69,trim,true);
    const side = x+s*1.69;
    for (const d of [-1.51,-2.57,-3.63]) {
      if (s>0) f.right(side,d-.32,d+.32,roof+.73,roof+2.41,blue);
      else f.left(side,d-.32,d+.32,roof+.73,roof+2.41,blue);
    }

    // Low canvas shades, paired aviaries, planting troughs and climbing vines.
    const shade = mid+s*16;
    for (const u of [-4,4]) for (const d of [-17,-11]) {
      f.box(shade+u-.05,shade+u+.05,d-.05,d+.05,roof,roof+2.14,metal);
    }
    for (const d of [-11.65,-16.35]) {
      f.box(shade-2.84,shade+2.84,d-.23,d+.23,roof+.37,roof+.46,oak);
      for (let k=-2;k<=2;k+=2) f.box(shade+k-.08,shade+k+.08,d-.2,d+.2,roof,roof+.37,metal);
    }
    for (let j=0;j<16;j++) {
      const a = shade-4+j*.5, b = a+.5;
      for (const z of [-17,-11]) {
        const tint = j%2 ? '#d2b98c' : trim;
        const w = z===-17 ? b : a, v = z===-17 ? a : b;
        f.face(tint,[w,roof+2.14,z],[v,roof+2.14,z],[v,roof+2.81,-14],[w,roof+2.81,-14]);
      }
    }
    const cage = f.P(mid+17*s,-6);
    const n = light ? 8 : 16;
    turned(cage,[[roof,1.45],[roof+.41,1.45]],n,metal);
    turned(cage,[[roof+2,1.48],[roof+2.08,1.48],[roof+2.65,0]],n,'#66816d');
    for (let j=0;j<n;j++) {
      const a = j*2*Math.PI/n;
      const cx = mid+17*s+1.41*Math.cos(a), cz = -6+1.41*Math.sin(a);
      f.box(cx-.027,cx+.027,cz-.027,cz+.027,roof+.41,roof+2,metal);
    }
    f.box(mid+17*s-1.4,mid+17*s+1.4,-6.05,-5.95,roof+1.21,roof+1.28,oak);
    for (const d of [-19.8,-2.1]) {
      const c = mid+s*12;
      f.box(c-3.6,c+3.6,d-.38,d+.38,roof,roof+.47,'#956242');
      for (let j=0;j<19;j++) {
        const u = c-3.26+j*.36, h = roof+.75+.29*Math.sin(1.34*j)**2;
        const centre = f.P(u,d+.11*Math.cos(j));
        turned(centre,[[roof+.47,.19],[h-.14,.32],[h,.08],[h+.03,0]],5,
          ['#52693a','#758844','#405d32'][j%3]);
        if (j%4===0) {
          // Trailing growth hangs over the trough, clear of the play space.
          turned(f.P(u,d+.39),[[roof+.11,.025],[roof+.44,.125],[roof+.66,.15],[roof+.68,0]],5,'#536436');
        }
        if (!light && j%3===1) {
          turned(centre,[[h-.08,.09],[h+.075,.1],[h+.14,0]],6,j%2?'#b94f3d':'#f7cd76');
        }
      }
    }
  }
}
