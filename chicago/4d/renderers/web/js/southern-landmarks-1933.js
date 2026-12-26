import { applyFairFinish } from './fair-materials-1933.js';
import { smoothRuns } from './smooth-normals.js';
/** Southern fair exteriors. All coordinates use the registered Sanborn parts.
 * The guide shows the steel masts over the Travel and Transport drum on
 * printed p. 45 and the House of Tomorrow's terrace and solarium on p. 72.
 * One opaque mesh per building and one clear curtain wall for Keck. */
import * as THREE from 'three';

const stone = 0xf2e3c2, cream = 0xffefd3, metal = 0x81969e, trim = 0x425965;
const glass = 0x315264, sky = 0x597d8b, ochre = 0xd88d46, red = 0xb64534;

export function createCustom(building, ground, confidence, detail, access) {
  const parts = building.parts;
  const light = detail === 'light';
  const positions = [], colors = [], panes = [], color = new THREE.Color();
  const base = Math.min(...parts.flatMap(part => part.pts.map(([e, n]) => ground(e, n))));
  const [main] = parts;
  const center = main.pts.reduce(([x, y], [e, n]) =>
    [x + e / main.pts.length, y + n / main.pts.length], [0, 0]);
  // T-4447: runs of triangles shaded as one curved surface (smooth-normals.js).
  const rounds = [];
  function round(fn, crease = 40, swing = crease) {
    const start = positions.length / 3;
    fn();
    rounds.push([start, positions.length / 3, crease, swing]);
  }
  function vertex([e, n], y, tint) {
    positions.push(e, base + y, -n);
    color.setHex(tint).toArray(colors, colors.length);
  }
  function prism(points, bottom, top, wall, roof = wall) {
    const path = points.map(([x, y]) => new THREE.Vector2(x, y));
    const pts = THREE.ShapeUtils.isClockWise(path) ? points.slice().reverse() : points;
    const tris = THREE.ShapeUtils.triangulateShape(pts.map(([x, y]) => new THREE.Vector2(x, y)), []);
    for (const tri of tris) for (const i of tri) vertex(pts[i], top, roof);
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      vertex(a, bottom, wall); vertex(b, bottom, wall); vertex(b, top, wall);
      vertex(a, bottom, wall); vertex(b, top, wall); vertex(a, top, wall);
    }
  }
  function scale(p, r) {
    return [center[0] + (p[0] - center[0]) * r, center[1] + (p[1] - center[1]) * r];
  }
  // A narrow box parallel to a facade. Positive offset faces the street.
  function sides(pts, draw) {
    for (let i = 0; i < pts.length; i++) {
      const [e, n] = pts[i], [x, y] = pts[(i + 1) % pts.length];
      const length = Math.hypot(x - e, y - n), u = (x - e) / length, v = (y - n) / length;
      const xy = (t, d) => [e + t * u + d * v, n + t * v - d * u];
      const band = (t0, t1, offset, depth, low, high, tint) => prism([
        xy(t0, offset), xy(t1, offset), xy(t1, offset + depth), xy(t0, offset + depth)
      ], low, high, tint);
      draw(length, band, i, xy);
    }
  }
  if (building.id === 'house_of_tomorrow') {
    const [, solarium, hangar] = parts;
    const a = hangar.height_m, b = main.height_m, c = solarium.height_m;
    // T-4334. Official Guide pp. 69–70 and the photograph on p. 72.
    // Each ring is convex. Draw just its outward facing panes, so even
    // looking across the solarium only one layer tints the view.
    function pane(xy, l, r, d, low, high) {
      const [x,n] = xy(l,d), [u,v] = xy(r,d);
      const y = base + low, z = base + high;
      panes.push(x,y,-n, u,y,-v, u,z,-v, x,y,-n, u,z,-v, x,z,-n);
    }
    // A ceiling catches the upward sightline from the forecourt.
    function soffit(pts,y) {
      for(let j=2;j<pts.length;j++) {
        for(const p of [pts[0],pts[j],pts[j-1]]) vertex(p,y,0x8c8175);
      }
    }
    function chair(band,x,d,y) {
      band(x-.26,x+.26,d-.27,.54,y,y+.31,trim);
      band(x-.36,x+.36,d-.34,.68,y+.31,y+.48,0xaf644b);
      band(x-.36,x+.36,d-.34,.13,y+.48,y+.86,0x98503c);
      if(!light) for(const l of [x-.36,x+.27])
        band(l,l+.09,d-.21,.55,y+.48,y+.63,0x9b5d4e);
    }
    function table(band,x,d,y) {
      band(x-.24,x+.24,d-.22,.44,y,y+.07,trim);
      band(x-.06,x+.06,d-.06,.12,y+.07,y+.62,metal);
      band(x-.38,x+.38,d-.3,.6,y+.62,y+.68,stone);
    }
    function porch(band,w,a) {
      const high=a-.43, back=-1.02, split=w*.64;
      // Boarded wall in warm grey with shadow joints, and a skirting.
      band(.22,w-.2,back,.05,.07,high,0xb9ac94);
      for(let y=.55,j=0;y<high-.1;y+=light ? .52 : .26,j++) band(.22,split,back+.05,.006,y,y+.022,0x7d725f);
      band(.22,w-.2,back+.05,.03,.07,.2,trim);
      // The glazed garden door into the house, its room seen lamplit behind the glass.
      band(split+.06,w-.24,back+.05,.05,.07,high-.08,cream);
      band(split+.13,w-.31,back+.1,.012,.24,high-.17,0x8a6a48);
      band(split+.13,w-.31,back+.11,.01,1.35,high-.17,0xd9b981);
      for(const y of [.86,1.33,1.8]) band(split+.1,w-.28,back+.11,.03,y,y+.035,cream);
      band(split+.17,split+.2,back+.14,.04,1.0,1.25,metal);
      // Square tiles in two tones over the slab.
      const n=light ? 5 : 9;
      for(let i=0;i<n;i++) for(let j=0;j<(light ? 2 : 3);j++) {
        const m=light ? 2 : 3, x=.16+(w-.32)*i/n, d=-.98+.96*j/m;
        band(x,x+(w-.32)/n-.012,d,.96/m-.012,.07,.082,(i+j)%2 ? 0xc9714f : 0xe5d6b8);
      }
      // The pale ceiling and its flush fitting.
      band(.2,w-.16,-1.0,.98,high-.05,high-.012,0xe9dfc8);
      band(w/2-.42,w/2+.42,-.62,.26,high-.13,high-.05,0xfaedcf);
      band(w/2-.46,w/2+.46,-.66,.34,high-.075,high-.045,metal);
      // Tubular armchairs either side of a round-cornered table.
      const tube=(x,face)=>{
        const f=face, s=.027, y=.082, box=(l,r,d,q,lo,hi,t)=>band(Math.min(l,r),Math.max(l,r),d,q,lo,hi,t);
        for(const d of [-.66,-.16]) {
          box(x-f*.26,x-f*.26+s,d,s,y,y+.80,cream);            // rear upright
          box(x+f*.26,x+f*.26+s,d,s,y,y+.60,cream);            // front leg
          box(x-f*.26,x+f*.26,d,s,y+.585,y+.61,cream);         // the arm
          box(x-f*.26,x+f*.26,d,s,y,y+.025,cream);             // the runner
        }
        box(x-f*.24,x+f*.25,-.64,.48,y+.36,y+.44,0xc65b3f);
        box(x-f*.27,x-f*.21,-.64,.48,y+.46,y+.82,0xb04a33);
      };
      const mid=w*.40;
      tube(mid-.78,1); tube(mid+.78,-1);
      band(mid-.32,mid+.32,-.66,.5,.72,.755,cream);
      for(const x of [mid-.28,mid+.255]) for(const d of [-.64,-.2]) band(x,x+.025,d,.025,.08,.72,cream);
      band(mid-.07,mid+.07,-.47,.14,.755,.90,0x5d8a8e);       // a jug on the table
      if(!light) { band(mid+.14,mid+.2,-.4,.06,.755,.85,0xd8e4e0); band(mid-.2,mid-.14,-.52,.06,.755,.85,0xd8e4e0); }
    }
    prism(hangar.pts, -.6, a, stone, metal);
    sides(hangar.pts, (w, band) => {
      if (w < 3) return;
      band(.3, w - .3, 0, .04, .2, a - .38, trim);
      if (!light) for (let t = 1; t < w - .4; t += 1) band(t, t + .04, .03, .04, .2, a - .38, metal);
    });
    // The p. 72 view has a dark base pierced by ribbon windows and a deep,
    // shaded, braced bay. Retain a dark wall behind the furniture.
    const inset = p => scale(p, .81);
    const charcoal = 0x25343b, shadow = 0x15242b;
    prism(main.pts.map(inset), -.5, a, shadow);
    sides(main.pts, (w, band, i, xy) => {
      const p = xy(0, 0), q = xy(w, 0);
      if (i === 11 || i === 0) {
        prism([p, q, inset(q), inset(p)], -.5, .07, metal, metal);
        prism([p, q, inset(q), inset(p)], a - .43, a, charcoal);
        soffit([p,q,inset(q),inset(p)],a-.43);
        band(-.05, .09, -.24, .34, 0, a, metal);
        if (i === 0) {
          band(w - .14, w, -.2, .23, 0, a, metal);
          // Recessed doors facing the garden path. The jambs, threshold
          // and transom stay inside the traced bay. No walkable interior.
          band(.08,w-.13,-.79,.41,.07,.115,metal);
          band(.14,w-.18,-.65,.08,.115,.31,trim);
          band(.14,w-.18,-.65,.08,2.21,2.29,metal);
          for (const x of [.14,w/2-.86,w/2,w/2+.86,w-.18])
            band(x-.03,x+.03,-.68,.12,.115,a-.43,metal);
          pane(xy,.14,w-.18,-.627,.31,a-.43);
          for (const x of [w/2-.11,w/2+.11]) {
            band(x-.017,x+.017,-.52,.034,.88,1.28,cream);
            for (const y of [.90,1.24]) band(x-.017,x+.017,-.63,.11,y,y+.03,metal);
          }
        } else {
          // T-4624. The guide photograph's sitting porch: a pair of white tubular armchairs
          // at a white table under the overhang. The wall behind is drawn as a finished one,
          // boarded, with a glazed door beside it, a tiled floor and a lit ceiling fitting.
          porch(band,w,a);
          // The fine cross braces sit against the dark rear of the bay.
          // They cross the boarded half of the bay only, as slim white rods, and meet at a boss.
          const rod=.045, reach=w*.6;
          for (const [start, end] of [[.3, a - .56], [a - .56, .3]]) {
            const l = xy(.3, -.80), r = xy(reach, -.80);
            vertex(l, start, cream); vertex(r, end, cream); vertex(r, end + rod, cream);
            vertex(l, start, cream); vertex(r, end + rod, cream); vertex(l, start + rod, cream);
          }
          band((.3+reach)/2-.07,(.3+reach)/2+.07,-.82,.05,(a-.26)/2-.05,(a-.26)/2+.09,cream);
        }
      } else if (i>=2 && i<=5) {
        // Behind the hangar wall.
        prism([p, q, inset(q), inset(p)], -.5, a, charcoal);
      } else {
        const bay=[p,q,inset(q),inset(p)];
        prism(bay,-.5,1.24,charcoal,metal);
        prism(bay,2.04,a,charcoal);
        soffit(bay,2.04);
        // Turn the dark cladding into the opening. The pale screen
        // behind the pane reads as the bright strip in the photograph.
        for (const x of [0,w-.28]) band(x,x+.28,-.48,.48,1.24,2.04,charcoal);
        band(.24,w-.24,-.44,.04,1.24,2.04,cream);
        pane(xy,.28,w-.28,-.07,1.24,2.04);
        band(.25,w-.25,-.15,.18,1.24,1.29,metal);
        if (!light) band(w/2-.014,w/2+.014,-.09,.044,1.29,2.04,metal);
      }
      if (i === 7) {
        // An exterior flight at the left of the photograph reaches the
        // hangar roof. Tread count and the depth of the return are estimates.
        const steps = 16, length = 4.32, run = length / steps;
        const deck = (id, pts, y, kind='step') => access?.decks.push({
          id:building.id+':'+id, kind, pts, y:base+y, noFall:true
        });
        for (let j = 0; j < steps; j++) {
          const t = 5.25 - j * run;
          const top = a * (j + 1) / steps;
          band(t - run, t, .12, 1.48, -.24, top - .065, trim);
          band(t - run, t + .04, .09, 1.54, top - .065, top, cream);
          // The nosing overlaps the preceding tread by four centimetres.
          deck('stair:'+j,[xy(t+.04,.09),xy(t+.04,1.63),xy(t-run,1.63),xy(t-run,.09)],top);
        }
        // The landing returns along the side and overlaps the low wing roof.
        band(-6.6, .93, -1.45, 3.08, -.24, a - .03, trim);
        deck('return',[xy(-6.6,-1.45),xy(-6.6,1.63),xy(.93,1.63),xy(.93,-1.45)],a-.03);
        deck('hangar',hangar.pts,a,'terrace');
        // At the two intersections of the landing with the hangar, stop
        // each parapet so the passage across the join remains open.
        const h = hangar.pts;
        function joint(p, q, r, s) {
          const side = ([x,y]) => (x-r[0])*(s[1]-r[1])-(y-r[1])*(s[0]-r[0]);
          const t = side(p)/(side(p)-side(q));
          return p.map((x,i)=>x+t*(q[i]-x));
        }
        const edge=[xy(5.29,1.63),xy(-6.6,1.63),joint(h[1],h[2],xy(-6.6,1.63),xy(-6.6,-1.45)),
          h[1],h[0],h[7],h[6],h[5],h[4],h[3],joint(h[2],h[3],xy(-6.6,-1.45),xy(.93,-1.45)),
          xy(.93,-1.45),xy(.93,.09),xy(5.29,.09)];
        access?.walkEdges(hangar,edge);
        // Return the two rails to the curtain wall, stopping where the
        // traced hangar polygon continues underneath the living room.
        const guard=[xy(.93,1.63),...edge.slice(1,8),joint(h[4],h[5],main.pts[1],main.pts[2])];
        sides(guard,(length,bar,j)=>{
          if(j===guard.length-1) return; // open at the house and stair
          const posts=Math.ceil(length/1.86);
          for(let k=0;k<posts;k++){
            const x=length*k/posts;
            bar(x-.023,x+.023,-.024,.048,a-.035,a+.92,trim);
          }
          for(const y of [.46,.91]) bar(0,length,-.022,.044,a+y,a+y+.04,metal);
        });
        // The inclined handrail meets the return at the outer stringer.
        for(let k=0;k<steps;k+=4) {
          const x=5.25-(k+.5)*run;
          const top=a*(k+1)/steps;
          band(x-.025,x+.025,1.58,.05,top-.02,top+.9,trim);
        }
        const first=positions.length;
        band(.93,5.25,1.57,.064,.91,.966,metal);
        const [tx,tn]=xy(.93,1.60),[bx,bn]=xy(5.25,1.60);
        for(let k=first;k<positions.length;k+=3) {
          const along=(positions[k]-bx)*(tx-bx)+(-positions[k+2]-bn)*(tn-bn);
          positions[k+1]+=along*a/(length*length);
        }
      }
    });
    // Bring the interior finish above the overlapping hangar slab.
    prism(main.pts.map(p=>scale(p,.991)),a,a+.04,trim,0x635247);
    // The central service mast passes through the living floor and
    // the solarium. The roof and slab span real openings between posts.
    prism(main.pts.map(p=>scale(p,.088)),a,c-.28,trim);
    for (const [pts,bottom,top] of [[main.pts,a,b],[solarium.pts,b,c]]) {
      const upper=bottom===b, floor=bottom+.04, head=top-.28;
      const roof=pts.map(p=>scale(p,1.034));
      prism(roof,head,top+.04,charcoal,metal);
      soffit(roof,head);
      sides(pts,(w,band,i,xy)=>{
        // A white shade fills the central face of the upper room in the
        // guide. The smaller panes on either side show the open framing.
        const shade=upper ? i===11 : i<2 || i>=7;
        const foot=floor+.075;
        band(0,w,-.12,.14,bottom,foot,trim);
        band(-.04,.05,-.09,.14,bottom,head,shade ? metal : cream);
        pane(xy,0,w,-.024,foot,head);
        if (shade) {
          // Blinds behind the glass, with a narrow, weighted lower edge.
          const edge=foot+(upper ? .06 : .03+.024*(i%3));
          band(.015,w-.015,-.20,.044,edge,head,cream);
          band(.025,w-.025,-.176,.049,edge,edge+.048,metal);
          // A slight lip at each fold catches the light without building
          // a solid box for every slat. Keep a coarser rhythm at Light.
          for(let j=1;j<20;j+=light ? 2 : 1) {
            const y=edge+j*.128;
            const l=xy(.035,-.142),r=xy(w-.035,-.142);
            const u=xy(.035,-.155),v=xy(w-.035,-.155);
            vertex(l,y,0xd8cfb9); vertex(r,y,0xd8cfb9); vertex(v,y+.013,0xd8cfb9);
            vertex(l,y,0xd8cfb9); vertex(v,y+.013,0xd8cfb9); vertex(u,y+.013,0xd8cfb9);
          }
        } else {
          const bays=upper ? 3 : 2;
          for(let j=1;j<bays;j++) {
            const x=w*j/bays;
            band(x-.02,x+.02,-.061,.082,foot,head,metal);
          }
          for(const y of [bottom+.91,bottom+1.67,head-.42])
            band(.01,w-.01,-.056,.066,y,y+.036,upper ? cream : metal);
        }
        // Small furniture groups are visible at different depths from
        // the deck. The guide describes movable wardrobes on this floor.
        if (!upper && i===4) {
          chair(band,w/2-.98,-1.35,floor);
          chair(band,w/2+.98,-1.35,floor);
          table(band,w/2,-1.10,floor);
          band(.24,w-.24,-4.36,.59,floor,floor+1.86,0x735344);
          for (const x of [w*.33,w*.67]) band(x-.015,x+.015,-3.77,.03,floor,floor+1.86,metal);
        }
        if (upper && (i===1 || i===7)) chair(band,w/2,-1.11,floor);
        if (upper && i===10) table(band,w/2,-1.06,floor);
      });
    }
    // The two horizontal rails and open posts sit back from the dark fascia.
    sides(main.pts, (w, band) => {
      band(0, w, -.11, .06, b + .89, b + .95, metal);
      band(0, .055, -.11, .06, b, b + .94, trim);
      band(0, w, -.11, .05, b + .45, b + .5, metal);
    });
  } else if (building.id === 'travel_and_transport') {
    const [drum, north, south, high, link] = parts;
    // The color schedule on p. 221 of the 1933 guide gives the families.
    // Hues and the division of red and blue between panels are estimates.
    const green=0x76a69a, gold=0xd2a65a, silver=0xd4d6d2, blue=0x466983;
    // T-4420. The guide's material line (p. 221: "Transite with steel frame") and the
    // Agricultural Building's (p. 209: "plaster board walls") make the fair's blank walls
    // jointed sheets. The joints, the courses carried round the wing ends and the Great
    // Hall's clerestory are reconstructed (L-1933-tt-ends-4420); p. 47 shows the dark band
    // of narrow uprights and the pale courses turning the corner.
    const sheet = light ? 4.88 : 2.44;   // a phone (light) draws every other joint
    function joints(w, band, low, high, tint, from = 0, to = w) {
      if (!sheet) return;
      const n = Math.max(1, Math.round((to - from) / sheet));
      for (let k = 1; k < n; k++) {
        const t = from + (to - from) * k / n;
        band(t - .045, t + .045, 0, .05, low, high, tint);
      }
    }
    function coping(w, band, top, tint = silver) {
      band(-.05, w + .05, -.05, .32, top - .38, top, tint);
      band(-.05, w + .05, -.05, .36, top - .46, top - .38, trim);
    }
    // The wing ends: the public side's two pale courses and red line turn the corner
    // (p. 46 shows them carried round the rounded ends) over a jointed blue wall.
    function wingEnd(w, band, h) {
      band(0, w, -.02, .16, -.55, .62, trim);
      joints(w, band, .62, h - .46, 0x5a7c95);
      for (const level of [0, h * .5]) {
        band(-.05, w + .05, -.05, .65, level + 4.3, level + 4.8, cream);
        if (!light) band(-.05, w + .05, .57, .12, level + 4.43, level + 4.56, red);
      }
      coping(w, band, h);
    }
    for (const wing of [north, south]) {
      const h = wing.height_m;
      prism(wing.pts, -1, h, blue, silver);
      sides(wing.pts, (w, band, edge, xy) => {
        if (w < 49) {
          // The far end of each wing (the other short side is their shared seam).
          if ((wing === north && edge === 1) || (wing === south && edge === 3)) wingEnd(w, band, h);
          return;
        }
        // Guide p. 46 does not identify the side. Keep the old rear
        // elevation and use the photographed treatment on the public side.
        const count=Math.ceil(w/(edge===0 || !light ? 7 : 13));
        if(edge!==0){
          for(const level of [0,h*.5]){
            band(.1,w-.1,0,.05,level+.35,level+4.5,glass);
            band(.1,w-.1,-.05,.65,level+4.3,level+4.8,cream);
            if(!light) band(.1,w-.1,.57,.12,level+4.43,level+4.56,red);
          }
          for(let i=0;i<=count;i++){
            const t=w*i/count;
            band(t-.24,t+.24,-.1,.36,-.55,h,cream);
          }
          return;
        }
        // Four light courses above three. Drop the lower ribbon toward
        // the plinths and sweep the upper one farther out over the braces.
        band(.12,w-.12,0,.05,2.98,h-.53,glass);
        for(const [y,d,rows] of [[2.65,.78,3],[7.27,1.18,4]]){
          const rim=[[.14,.02],[.14+d*.14,d*.50],[.14+d*.5,d*.87],[.14+d,d],
            [w-.14-d,d],[w-.14-d*.5,d*.87],[w-.14-d*.14,d*.50],[w-.14,.02]];
          const pts=rim.map(([t,z])=>xy(t,z));
          prism(pts,y,y+rows*.235-.075,cream,silver);
          for(let j=2;j<pts.length;j++){
            vertex(pts[0],y,trim); vertex(pts[j-1],y,trim); vertex(pts[j],y,trim);
          }
          for(let j=1;j<rows;j++){
            const z=y+j*.235-.075;
            for(let k=1;k<rim.length;k++){
              const p=rim[k-1], q=rim[k];
              const a=xy(p[0],p[1]+.034), b=xy(q[0],q[1]+.034);
              vertex(a,z,red); vertex(b,z,red); vertex(b,z+.075,red);
              vertex(a,z,red); vertex(b,z+.075,red); vertex(a,z+.075,red);
            }
          }
        }
        for(let i=1;i<count;i++){
          const t=w*i/count;
          band(t-.69,t+.69,.02,.21,-.55,.71,trim);
          band(t-.89,t+.89,.02,.27,.71,.99,cream);
          // Raked supports stand on separate feet and meet the upper shelf.
          const first=positions.length;
          band(t-.19,t+.19,.03,.15,.99,7.33,cream);
          const [e,n]=xy(t,0), [x,m]=xy(t,.64);
          for(let j=first;j<positions.length;j+=3){
            const fraction=(positions[j+1]-base-.99)/(7.33-.99);
            positions[j]+=(x-e)*fraction;
            positions[j+2]-=(m-n)*fraction;
          }
          band(t-.58,t+.58,0,.70,8.08,h,stone);
          band(t-.96,t+.96,0,.46,8.12,h-.045,cream);
          if(!light){
            band(t-1.32,t+1.32,0,.21,8.16,h-.09,stone);
            band(t-.11,t+.11,0,.96,7.04,7.28,trim);
          }
        }
      });
    }
    prism(high.pts, -1, high.height_m * 2 / 3, red, silver);
    {
      // The Great Hall (guide p. 221 plan) rises above the wing roof. Its clerestory is a
      // dark band of narrow uprights between pale courses (as p. 47's detail); where it
      // stands out of the west wall to the ground its red sheets are jointed.
      const eaves = high.height_m * 2 / 3, roof = north.height_m;
      sides(high.pts, (w, band, edge) => {
        band(0, w, -.02, .14, -.4, .5, trim);
        joints(w, band, .5, roof, 0x8e3327);
        band(-.05, w + .05, -.05, .42, roof + .05, roof + .55, cream);
        band(.6, w - .6, -.03, .07, roof + .9, eaves - .95, glass);
        const bars = Math.round((w - 1.2) / (light ? 2.4 : .8));
        for (let k = 1; k < bars; k++) {
          const t = .6 + (w - 1.2) * k / bars;
          band(t - .07, t + .07, .02, .1, roof + .9, eaves - .95, cream);
        }
        band(.5, w - .5, -.05, .3, roof + .75, roof + .9, silver);
        band(.5, w - .5, -.05, .3, eaves - .95, eaves - .8, silver);
        coping(w, band, eaves);
      });
    }
    prism(link.pts, -.6, link.height_m, blue, silver);
    sides(link.pts, (w, band) => {
      if (w < 6) return;
      band(0, w, -.02, .16, -.55, .62, trim);
      joints(w, band, .62, link.height_m - .46, 0x5a7c95);
      band(-.05, w + .05, -.05, .5, 4.3, 4.8, cream);
      coping(w, band, link.height_m);
    });
    const [a, b, c, d] = high.pts;
    const mid = (p, q) => [(p[0] + q[0]) * .5, (p[1] + q[1]) * .5];
    const ridge = [mid(a, d), mid(b, c)];
    const top = high.height_m, eaves = top * 2 / 3;
    for (const [u, v, r, s] of [[a, b, ...ridge], [c, d, ridge[1], ridge[0]]]) {
      vertex(u, eaves, silver); vertex(v, eaves, silver); vertex(s, top, silver);
      vertex(u, eaves, silver); vertex(s, top, silver); vertex(r, top, silver);
    }
    for (const [u, v, r] of [[b, c, ridge[1]], [d, a, ridge[0]]]) {
      vertex(u, eaves, red); vertex(v, eaves, red); vertex(r, top, red);
    }
    // Twelve double-fin supports and cables frame the suspended, shallow roof.
    const h = drum.height_m;
    // T-4572: above the storefronts the drum is turned on the circle through its thirty-six
    // traced corners: every corner kept (the fins and bays stand on them) and one more on
    // Light, two on Full, put between each pair, so its wall and eave no longer show ten-degree
    // flats. The storefront base keeps the traced sides, which are its glazed bays.
    const fine = light ? 2 : 3;
    const circle = drum.pts.flatMap((p, i) => {
      const q = drum.pts[(i + 1) % drum.pts.length];
      const a = Math.atan2(p[1] - center[1], p[0] - center[0]), r0 = Math.hypot(p[0] - center[0], p[1] - center[1]);
      const turn = Math.atan2(q[1] - center[1], q[0] - center[0]) - a, d = Math.atan2(Math.sin(turn), Math.cos(turn));
      const r1 = Math.hypot(q[0] - center[0], q[1] - center[1]);
      return Array.from({ length: fine }, (_, k) => {
        const t = k / fine, r = r0 + (r1 - r0) * t;
        return k ? [center[0] + r * Math.cos(a + d * t), center[1] + r * Math.sin(a + d * t)] : p;
      });
    });
    const ring = r => circle.map(p => scale(p, r));
    // T-4634. The wall above the storefronts folds: under each tower two broad planes meet in
    // a ridge, and a round-headed lobe or an entrance fills the valley between two towers
    // (TRAVEL-VIEWS.md, "The folded wall and the towers"). A place on it is a corner number,
    // with parts of a corner between, and a share of the traced radius.
    const corners = drum.pts.length;
    function around(k, r) {
      const i = Math.floor(k), t = k - i;
      const p = drum.pts[(i + corners) % corners], q = drum.pts[(i + 1 + corners) % corners];
      const a = Math.atan2(p[1] - center[1], p[0] - center[0]);
      const turn = Math.atan2(q[1] - center[1], q[0] - center[0]) - a, d = Math.atan2(Math.sin(turn), Math.cos(turn));
      const R = Math.hypot(p[0] - center[0], p[1] - center[1]) * (1 - t) + Math.hypot(q[0] - center[0], q[1] - center[1]) * t;
      return [center[0] + R * r * Math.cos(a + d * t), center[1] + R * r * Math.sin(a + d * t)];
    }
    const RIDGE = .985, FOLD = .942, VALLEY = .938, wallFoot = h * .145;
    const seam = 0x5d8b80, blade = 0xe9dfc8;
    // One plane of wall from a to b, its head running from ya to yb, with a pale coping and,
    // between seams, the sheets. Outside is on the right of a to b when the corners run clockwise.
    const outward = THREE.ShapeUtils.area(drum.pts.map(([x, y]) => new THREE.Vector2(x, y))) > 0 ? 1 : -1;
    function plane(a, b, lo, ya, yb, tint, seams = 0, coped = true) {
      const quad = (p, q, l, m, y, z, c) => {
        const [s, e, u, v, w, x] = outward > 0 ? [p, q, l, m, z, y] : [q, p, m, l, y, z];
        vertex(s, u, c); vertex(e, v, c); vertex(e, w, c); vertex(s, u, c); vertex(e, w, c); vertex(s, x, c);
      };
      quad(a, b, lo, lo, ya, yb, tint);
      const w = Math.hypot(b[0] - a[0], b[1] - a[1]), u = (b[0] - a[0]) / w, v = (b[1] - a[1]) / w;
      const at = (x, d) => [a[0] + u * x + outward * d * v, a[1] + v * x - outward * d * u];
      const head = x => ya + (yb - ya) * x / w;
      for (let k = 1; k <= seams; k++) {
        const x = w * k / (seams + 1);
        quad(at(x - .06, .04), at(x + .06, .04), lo, lo, head(x), head(x), seam);
      }
      if (!coped) return;
      quad(at(0, .09), at(w, .09), ya - .42, yb - .42, ya + .04, yb + .04, cream);
      quad(at(0, .05), at(w, .05), lo, lo, lo + .75, lo + .75, trim);
    }
    // The sloping cover from the head of the wall in to the roof's own rim.
    function cover(k0, k1, r0, r1, y0, y1) {
      const p = around(k0, r0), q = around(k1, r1), m = around(k1, .905), n = around(k0, .905), y = h * .868;
      for (const [s, z] of outward > 0 ? [[p, y0], [q, y1], [m, y], [p, y0], [m, y], [n, y]]
        : [[q, y1], [p, y0], [n, y], [q, y1], [n, y], [m, y]]) vertex(s, z, silver);
    }
    // T-4447: the sides shade as one round drum.
    round(() => {
      prism(drum.pts, -1, h * .15, gold, silver);
      prism(ring(.92), h * .81, h * .87, glass, silver);
      prism(ring(.91), h * .865, h * .89, green, silver);
    });
    for (let i = 0; i < corners; i += 3) {
      const entry = i % 9 === 0 && i !== 27, eaves = h * .845, peak = h * .878;
      // The two planes either side of the ridge, each folded once near the valley.
      const path = [[i + 1, VALLEY, eaves], [i + 1.32, FOLD, eaves + .15], [i + 2, RIDGE, peak],
        [i + 2.68, FOLD, eaves + .15], [i + 3, VALLEY, eaves]];
      for (let j = 1; j < path.length; j++) {
        const [k, r, y] = path[j - 1], [l, s, z] = path[j], broad = j === 2 || j === 3;
        plane(around(k, r), around(l, s), wallFoot, y, z, green, broad ? (light ? 2 : 4) : light ? 0 : 1);
        cover(k, l, r, s, y, z);
      }
      if (entry) {
        // The recessed screen stands in front of this length of wall.
        for (const k of [i + .5, i + 1]) {
          const p = around(k - .5, .9), q = around(k, .9);
          plane(p, q, wallFoot, eaves, eaves, green, 0, false);
          cover(k - .5, k, .9, .9, eaves, eaves);
        }
        plane(around(i + 1, .9), around(i + 1, VALLEY), wallFoot, eaves, eaves, green, 0, false);
        plane(around(i, VALLEY), around(i, .9), wallFoot, eaves, eaves, green, 0, false);
      } else {
        // The valley's lobe, round in plan with a round head.
        const steps = light ? 6 : 12, bulge = t => VALLEY + .026 * Math.sin(Math.PI * t);
        const rise = t => eaves - .55 + 1.35 * Math.sin(Math.PI * t);
        round(() => {
          for (let j = 0; j < steps; j++) {
            const s = j / steps, t = (j + 1) / steps;
            plane(around(i + s, bulge(s)), around(i + t, bulge(t)), wallFoot, rise(s), rise(t), green);
            cover(i + s, i + t, bulge(s), bulge(t), rise(s), rise(t));
          }
        }, 40);
        // Three stepped slabs stand at its foot, the middle one tallest.
        const f = [drum.pts[i], drum.pts[(i + 1) % corners]];
        sides([f[0], f[1], around(i + 1, .8), around(i, .8)], (w, band, edge) => {
          if (edge) return;
          for (const [x, y, d] of [[-1.75, 11.4, .2], [0, 13.6, .75], [1.75, 11.4, .2]]) {
            band(w / 2 + x - .82, w / 2 + x + .82, -3, 2.05 + d, wallFoot - .1, y, 0x6b9a8f);
            band(w / 2 + x - .82, w / 2 + x + .82, -3, 2.12 + d, y - .3, y, cream);
          }
        });
      }
    }
    round(() => {
      for (let i = 0; i < circle.length; i++) {
        vertex(scale(circle[i], .91), h * .89, silver);
        vertex(scale(circle[(i + 1) % circle.length], .91), h * .89, silver);
        vertex(center, h, silver);
      }
    }, 20);
    // The roof's standing seams run from the rim to the ring at the crown.
    for (let k = 0; k < corners; k += light ? 1.5 : .75) {
      const p = around(k - .012, .908), q = around(k + .012, .908), m = around(k + .05, .1), n = around(k - .05, .1);
      for (const [s, y] of outward > 0 ? [[p, h * .8905], [q, h * .8905], [m, h * .9885], [p, h * .8905], [m, h * .9885], [n, h * .9885]]
        : [[q, h * .8905], [p, h * .8905], [n, h * .9885], [q, h * .8905], [n, h * .9885], [m, h * .9885]]) vertex(s, y + .06, 0xaeb4b2);
    }
    // T-4447: round steel rods (six sides, shaded smooth), no longer square bars.
    const rod = 6;
    function cable(p, y, q, z, radius=.13, tint=trim) {
      const start = new THREE.Vector3(p[0], y, -p[1]), end = new THREE.Vector3(q[0], z, -q[1]);
      const direction = end.clone().sub(start).normalize();
      const u = new THREE.Vector3(-direction.z, 0, direction.x).normalize();
      const v = new THREE.Vector3().crossVectors(direction, u);
      function endpoint(point, i) {
        const a = i * 2 * Math.PI / rod;
        const s = point.clone().addScaledVector(u, radius * Math.cos(a)).addScaledVector(v, radius * Math.sin(a));
        vertex([s.x, -s.z], s.y, tint);
      }
      round(() => {
        for (let i = 0; i < rod; i++) {
          endpoint(start, i); endpoint(start, i + 1); endpoint(end, i + 1);
          endpoint(start, i); endpoint(end, i + 1); endpoint(end, i);
        }
      }, 70, 180);
    }
    sides(drum.pts, (w, band, i, xy) => {
      if (i % 3 !== 0) {
        band(.2, w - .2, 0, .08, .15, 4.9, glass);
        band(0, w, -.05, .45, 4.9, 5.12, red);
        const bays = light ? 3 : 5;
        for (let j = 0; j < bays; j++) {
          const t = .24 + j * (w - .3) / bays;
          band(t - .07, t + .07, .07, .12, 0, 4.9, metal);
        }
        band(.08, w - .08, .04, .17, 3.18, 3.38, stone);
        if (i % 9 === 7 || i % 9 === 8 || i % 9 === 1 || i % 9 === 2) {
          band(-.03, w + .03, -.02, 1.24, 4.1, 4.47, cream);
          band(-.03, w + .03, 1.15, .08, 4.21, 4.32, ochre);
          band(.02, w - .02, -4.65, 3.96, 5.51, 8.22, trim);
          band(.02, w - .02, -4.48, 4.4, 8.22, 8.63, stone);
        }
        return;
      }
      const entry = i % 9 === 0 && i !== 27;
      if (!entry) band(-.02, w + .02, -.02, .4, 5.0, 5.75, stone);
      if (entry) {
        band(.5, w - .5, -5, 4.7, h * .12, h * .79, trim);
        // Official Guide pp. 45 and 47. The outer blades meet the jambs.
        // The old grille ran every blade straight to the head of the window.
        const ray=(x,y,z,tint)=>vertex(xy(x,z),y,tint);
        const cx=w/2, bottom=10.1, head=h*.69, span=cx-1.55;
        band(1.47,w-1.47,-.35,.12,bottom,head,0x86adbc);
        const ends=[[0,head],[span*.68,head],[span,20.4],[span,16],[span,13.6],[span,11.95]];
        for(let k=-5;k<=5;k++){
          const [x,y]=ends[Math.abs(k)], tip=cx+Math.sign(k)*x;
          // Folded metal blades. The semicircular plate hides their roots.
          for(const side of [-1,1]){
            const l=side<0 ? -1 : 0, r=l+1, tint=side<0 ? 0x4c5657 : silver;
            const foot=t=>ray(cx+t*.052,bottom,t ? -.217 : -.04,tint);
            const end=t=>ray(tip+t*.14,y,t ? -.217 : -.04,tint);
            foot(l); foot(r); end(r);
            foot(l); end(r); end(l);
          }
        }
        const arc=(angle,r,tint)=>ray(cx+r*Math.cos(angle),bottom+r*Math.sin(angle),.015,tint);
        for(let k=0;k<16;k++){
          const l=k*Math.PI/16, r=(k+1)*Math.PI/16;
          ray(cx,bottom,.08,gold); arc(l,1.17,gold); arc(r,1.17,gold);
          arc(l,1.17,trim); arc(l,1.31,trim); arc(r,1.31,trim);
          arc(l,1.17,trim); arc(r,1.31,trim); arc(r,1.17,trim);
        }
        band(1.49,w-1.49,-.37,.17,head,h*.72,trim);
        for(const y of [head,h*.72]) band(1.47,w-1.47,-.23,.2,y-.065,y+.065,silver);
        for(let k=0;k<4;k++){
          const a=cx-span+k*span/2, b=a+span/2;
          cable(xy(a,-.13),head,xy(b,-.13),h*.72,.073,silver);
          cable(xy(b,-.13),head,xy(a,-.13),h*.72,.073,silver);
        }
        band(1.21,w-1.21,1.18,.16,4.07,4.53,gold);
        band(1.21,w-1.21,1.33,.06,4.34,4.47,metal);
        for(const [x,d] of [[1.39,.08],[w-1.39,.08],[w-1.39,1.19],
                             [1.39,.08],[w-1.39,1.19],[1.39,1.19]]) ray(x,4.08,d,trim);
        if(!light){
          for(let k=1;k<12;k++){
            const x=1.4+k*(w-2.8)/12;
            band(x-.028,x+.028,-.23,.13,5.52,8.41,metal);
            band(x-.036,x+.036,-.20,.15,h*.72,h*.775,metal);
          }
          for (let k=0;k<6;k++) {
            const x=w/2+(k-2.5)*.76;
            band(x-.047,x+.047,.12,1.05,3.94,4.09,trim);
          }
        }
        band(1.39, w - 1.39, 0, .08, .08, 5.52, glass);
        band(1.39, w - 1.39, -.09, 1.33, 4.08, 4.49, cream);
        band(1.43, w - 1.43, -.44, .22, 5.49, 8.5, glass);
        // Interpret the existing four door bays below a common transom.
        // Keep the rails clear of the walking capsule at the threshold.
        band(1.43,w-1.43,.06,.13,2.37,2.53,gold);
        band(1.43,w-1.43,.05,.1,.065,.3,trim);
        for(let k=1;k<4;k++){
          const t=1.39+k*(w-2.78)/4;
          band(t-.075,t+.075,.04,.13,.1,4.14,gold);
          if(!light && k!==2) for(const dx of [-.125,.125]){
            const x=t+dx;
            band(x-.024,x+.024,.13,.052,.85,1.28,silver);
            for(const y of [.85,1.24]) band(x-.024,x+.024,.07,.085,y,y+.04,silver);
          }
        }
        // The dark band below the fan carries pale vertical bars and
        // a stepped crown. A pair of striped fins flank the projection.
        band(1.43,w-1.43,-.47,.8,8.41,9.5,blue);
        band(1.46,w-1.46,-.47,.66,9.5,bottom,cream);
        for(let k=1;k<14;k++){
          const x=1.48+k*(w-2.96)/14;
          band(x-.034,x+.034,.29,.097,8.44,9.47,silver);
        }
        for(const side of [-1,1]){
          const x=cx+side*(cx-.96);
          // Two nested pale stripes, as in the low-angle guide photograph.
          const profile=[[.25,12.2],[.88,11.2],[1.29,8],[1.29,4.07]];
          for(let j=1;j<profile.length;j++){
            const [d,y]=profile[j-1], [e,z]=profile[j];
            const at=(u,t,v,tint)=>ray(x+u,v,t,tint);
            for(const [l,r,tint] of [[-.51,-.30,blue],[-.30,-.22,cream],
                                      [-.22,.22,blue],[.22,.30,cream],[.30,.51,blue]]){
              at(l,e,z,tint); at(r,e,z,tint); at(r,d,y,tint);
              at(l,e,z,tint); at(r,d,y,tint); at(l,d,y,tint);
            }
            for(const sign of [-1,1]){
              const u=sign*.51, a=sign<0 ? 0 : e, b=sign<0 ? e : 0;
              const c=sign<0 ? d : 0, f=sign<0 ? 0 : d;
              at(u,a,z,green); at(u,b,z,green); at(u,c,y,green);
              at(u,a,z,green); at(u,c,y,green); at(u,f,y,green);
            }
          }
          // Close the upper face and the underside without duplicating the cheeks.
          const l=x-.51, r=x+.51;
          for(const [u,d] of [[l,0],[l,.25],[r,.25],[l,0],[r,.25],[r,0]]) ray(u,12.2,d,green);
          for(const [u,d] of [[l,0],[r,0],[r,1.29],[l,0],[r,1.29],[l,1.29]]) ray(u,4.07,d,trim);
        }
        band(1.43, w - 1.43, -.4, .21, h * .72, h * .775, glass);
      }
      // The pale piers either side of an entrance stand to the head of the wall.
      if (entry) for (const t of [1, w - 1]) {
        band(t - .56, t + .56, -5.2, 5.235, .02, h * .845, cream);
        if (!light) band(t - .18, t + .18, -.01, .14, 1, h * .835, ochre);
      }
    });
    // T-4634. The twelve towers stand over the ridges, midway between the valleys: an upright
    // post on the outer face behind a pale tapering blade, two raked legs behind it, and struts
    // and knees between them. Cables run in to the roof and stays run out to the ground.
    const peakY = h * 1.16, seat = h * .872;
    const steel = 0x39474c;
    for (let i = 2; i < corners; i += 3) {
      const foot = around(i, RIDGE), out = [(foot[0] - center[0]), (foot[1] - center[1])];
      const R = Math.hypot(...out); out[0] /= R; out[1] /= R;
      const at = (x, d) => [foot[0] + out[0] * d - out[1] * x, foot[1] + out[1] * d + out[0] * x];
      const tip = at(0, -.35), legs = [at(-2.6, -3.7), at(2.6, -3.7)], post = at(0, -.35);
      const on = (p, q, t) => p.map((v, j) => v + (q[j] - v) * t), rise = t => seat + (peakY - seat) * t;
      prism([at(-.19, -.54), at(.19, -.54), at(.19, -.16), at(-.19, -.16)], seat - 1, peakY, steel);
      for (const leg of legs) {
        cable(leg, seat - 1, tip, peakY - .12, .19, steel);
        cable(on(post, tip, .42), rise(.42), on(leg, tip, .42), rise(.42), .1, steel);
        cable(post, rise(.02), on(leg, tip, .42), rise(.42), .11, steel);
        if (!light) cable(leg, rise(.02), on(post, tip, .42), rise(.42), .07, steel);
      }
      cable(on(legs[0], tip, .42), rise(.42), on(legs[1], tip, .42), rise(.42), .09, steel);
      if (!light) cable(legs[0], seat + .3, legs[1], seat + .3, .1, steel);
      // The blade: one thin plate up the ridge, narrowing over the wall to the head.
      const thick = .2, face = (d0, d1, y0, y1, e0, e1) => {
        const p = [at(-thick, d0), at(thick, d0), at(thick, d1), at(-thick, d1)];
        const q = [at(-thick, e0), at(thick, e0), at(thick, e1), at(-thick, e1)];
        for (let j = 0; j < 4; j++) {
          const m = (j + 1) % 4;
          for (const [s, y] of [[p[m], y0], [p[j], y0], [q[j], y1], [p[m], y0], [q[j], y1], [q[m], y1]]) vertex(s, y, blade);
        }
      };
      face(.55, -.25, h * .15, seat, .55, -.25);
      face(.55, -.25, seat, peakY - .5, -.1, -.3);
      // The saddle the cables pass over.
      const cap = [at(-.42, .1), at(.42, .1), at(.42, -.8), at(-.42, -.8)];
      prism(cap, peakY - .35, peakY + .22, steel);
      // In to the roof: one cable to the crown and two to the hanger ring, 206 feet across.
      const onRoof = r => h * (.89 + .11 * (1 - r / .91)) + .35;
      cable(tip, peakY, around(i, .1), onRoof(.1), .075, steel);
      for (const s of light ? [0] : [-.45, .45]) cable(tip, peakY, around(i + s, .64), onRoof(.64), .065, steel);
      // Out to the ground: three stays to a block, or to the roof of a wing that is in the way.
      const block = parts.slice(5).map(p => p.pts.reduce(([x, y], q) => [x + q[0] / 4, y + q[1] / 4], [0, 0]))
        .find(p => (p[0] - center[0]) * out[0] + (p[1] - center[1]) * out[1] > .999 * Math.hypot(p[0] - center[0], p[1] - center[1]));
      const end = block ?? at(0, 9.4), low = block ? .62 : north.height_m;
      for (const s of light ? [-.28, .28] : [-.42, 0, .42]) {
        cable(tip, peakY - .05, [end[0] - out[1] * s, end[1] + out[0] * s], low, .05, steel);
      }
    }
    // The anchor blocks: concrete, with an iron plate on top.
    for (const part of parts.slice(5)) {
      prism(part.pts, -.4, part.height_m, 0xc9c1b1);
      const c = part.pts.reduce(([x, y], q) => [x + q[0] / 4, y + q[1] / 4], [0, 0]);
      prism(part.pts.map(p => [c[0] + (p[0] - c[0]) * .55, c[1] + (p[1] - c[1]) * .55]), part.height_m, part.height_m + .07, steel);
    }
  } else throw new Error('Unexpected southern fair building ' + building.id);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('_confidence', new THREE.Float32BufferAttribute(
    new Float32Array(positions.length / 3).fill(1), 1));
  geometry.computeVertexNormals();
  smoothRuns(geometry, rounds);
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8 });
  applyFairFinish(geometry, material, building.id);
  confidence?.patch(material);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'context:fair:' + building.id;
  mesh.castShadow = mesh.receiveShadow = true;
  if (!panes.length) return [mesh];
  const glazing = new THREE.BufferGeometry();
  const rgb = new Float32Array(panes.length);
  color.setHex(sky);
  for (let i=0;i<rgb.length;i+=3) color.toArray(rgb,i);
  glazing.setAttribute('position',new THREE.Float32BufferAttribute(panes,3));
  glazing.setAttribute('color',new THREE.BufferAttribute(rgb,3));
  glazing.setAttribute('_confidence',new THREE.BufferAttribute(new Float32Array(panes.length/3).fill(1),1));
  glazing.computeVertexNormals();
  const clear = new THREE.MeshStandardMaterial({vertexColors:true,roughness:.22,
    transparent:true,depthWrite:false,opacity:.27});
  applyFairFinish(glazing,clear,building.id);
  confidence?.patch(clear);
  const wall = new THREE.Mesh(glazing,clear);
  wall.name = mesh.name+':glazing';
  return [mesh,wall];
}
