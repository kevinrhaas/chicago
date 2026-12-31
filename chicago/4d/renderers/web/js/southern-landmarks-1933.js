import { applyFairFinish } from './fair-materials-1933.js';
import { smoothRuns } from './smooth-normals.js';
import { drawTravelDome } from './travel-dome-1933.js';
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
    const [, north, south, high, link] = parts;
    // The color schedule on p. 221 of the 1933 guide gives the families.
    // Hues and the division of red and blue between panels are estimates.
    const silver=0xd4d6d2, blue=0x466983;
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
    drawTravelDome({ vertex, prism, round, parts, light });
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
