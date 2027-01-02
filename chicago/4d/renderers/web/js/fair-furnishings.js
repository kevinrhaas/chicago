/** Period planting and street furniture. Broadleaf trees use the same
 * grown, seasonal crowns and distance levels as the other Chicago years. */
import { lawnShade, lunchBasket } from './picnic-1933.js';
import { flagPanels } from './roof-cloth-1893.js';
import { drawMidwayBooth, midwayGate } from './midway-booths-1893.js';
import { bandstand1893, bandstandWalk } from './bandstand-1893.js';
import { drawPalm1893 } from './palm-1893.js';
import { islandFurniture, drawIslandFurniture } from './island-furniture-1893.js';
import { mound, rushes, thicketFull, willows } from './island-planting-1893.js';
import * as THREE from 'three';
import {fairLight,fairLampGlow,stepFountain} from './fair-lighting-1933.js';
import { planted as planted1893, fairFlowers } from './fair-flowers-1893.js';
import { blossom } from './blossom.js';
import { adlerBasin, adlerLamp, terrazzoWater } from './esplanade-1933.js';
import { fairPlantSeason } from './fair-plant-season.js';
import { streetAlarm, hydrant } from './fire-protection-1933.js';
import { lidoDeck, lidoPlaces } from './lido-1933.js';

const shoreline = new Set(['willow','rush']);
const plants = new Set([...shoreline,'flowerbed','urn','planter','hedge','shrub','palm','cypress','conifer']);

// Only the living portion bends. The pots, gravel and ground stay put.
// Seasonal detail is a viewing reconstruction, shared by both expositions.
function plantingMaterial() {
  const mat = new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.68});
  mat.onBeforeCompile = shader => {
    fairPlantSeason(shader, { blades: true });
  };
  return mat;
}

const PI = Math.PI, TAU = 2*PI;
const limestone = '#ddd3ba', lightStone = '#f7edd2', brass = '#bb9051';
const steel = '#313938', canvas = '#faedcf', walnut = '#75513a', leaf = '#547437';
const treeKinds = new Set(['elm','deciduous','poplar']);
const wide = new Set(['flowerbed','hedge','border','pool','balustrade','rope','lido','lido_floor','lido_wall']);
const booths = new Set(['kiosk','awning']);
const lidoTop = .309; // Fraction of the height of the parasol.
const snackBand = '#a4422e';
const banners = new Set(['flag','us_flag','avenue_flag','banner']);
const clamp = (x,a,b) => Math.max(a,Math.min(x,b));
// T-4403 lawn furniture (lawns-details.json): Lohr's giant umbrellas, the
// guide's gaily coloured chairs, picnic tables, fountains and waste cans.
const lawnKinds = new Set(['umbrella','chair','table','drinking','can']);
// Contact shade at each foot, in metres across. The umbrella's own shadow does the rest.
const lawnSpan = {street_alarm:()=>.82, hydrant:()=>.84, umbrella:()=>1.1, chair:()=>.95, table:h=>h*3.1, drinking:h=>h*2.3, can:()=>.85};

// Unit models, scaled uniformly by the surveyed height and facing local -Z.
// Lohr, Fair Management p. 95: a pipe ring hung from a centre column and
// guyed, under a gay canvas top wide enough for eight benches. p. 249: round
// drinking fountains with fifteen fixtures each. Proportions are estimates.
function lawnFurniture(kind,{accent,light,box,pole,taper,tri,quad,ring,lunch}) {
  const white='#ece6d6', timber='#8a6a48', grey='#bdb6a5', green='#3f5a43';
  // Turn a continuous shell up from its foot, then back inside the lip.
  // Starting half a face round keeps the fittings centered on the flats.
  function profile(sides,foot) {
    const circle=(y,r)=>ring(0,y,0,r,r,sides,PI/sides);
    let prev=circle(0,foot);
    return (y,r,color,cap)=>{
      const next=circle(y,r);
      for (let i=0;i<sides;i++) {
        const j=(i+1)%sides;
        quad(prev[i],next[i],next[j],prev[j],color);
      }
      if (cap) for (let i=1;i<sides-1;i++) tri(next[0],next[i+1],next[i],cap);
      prev=next;
    };
  }
  if (kind==='umbrella') {
    lawnShade({accent,light,pole,taper,ring,quad});
  } else if (kind==='chair') {
    // Folding chair: 0.45 m seat on an 0.84 m frame.
    for (const x of [-.27,.27]) {
      box(x,0,-.22,.035,.56,.035,steel);
      box(x,0,.2,.035,1,.035,steel,1,0,.06);
    }
    box(0,.53,-.01,.6,.045,.5,accent);
    box(0,.7,.25,.58,.26,.04,accent,1,0,.025);
    if (!light) for (const y of [.12,.3]) box(0,y,-.22,.54,.025,.025,steel);
  } else if (kind==='table') {
    // Five planks on two trestles. Keep the .76 m top, seat centers and
    // seat height used by the shared sitting pose at both levels of detail.
    const frame='#704d35', honey='#a77e51';
    if (light) box(0,.95,0,2.37,.05,.95,timber);
    else for (let i=0;i<5;i++) {
      box(0,.95,(i-2)*.191,2.37,.05,.186,[timber,'#95704a',honey,'#90643e','#9d7450'][i]);
    }
    for (const side of [-1,1]) {
      if (light) box(0,.55,side*.86,2.37,.045,.36,timber);
      else {
        box(0,.55,side*.768,2.37,.045,.176,honey);
        box(0,.55,side*.952,2.37,.045,.176,'#94714b');
      }
      // Spread the feet outward. Both the seat rail and top cleat
      // bear directly against the leg pair, with a knee brace inboard.
      const x=side*.9;
      for (const z of [-1,1]) box(x,0,.82*z,.08,.95,.104,frame,1,0,-.537*z);
      box(side*.82,.45,0,.08,.10,2.03,walnut);
      box(side*.82,.866,0,.08,.084,.92,walnut);
      if (!light) {
        box(side*.8,.533,0,.12,.417,.074,frame,1,-side*.55);
        for (const z of [-1,1]) {
          for (const y of [.5,.906]) {
            // Iron carriage bolts through the leg and adjacent crosspiece.
            const center=z*(.82-.537*y/.95);
            const cap=[.955*side,y,center];
            const rim=Array.from({length:6},(_,i)=>
              [.94*side,y+.022*Math.cos(i*PI/3),center+.022*side*Math.sin(i*PI/3)]);
            for (let i=0;i<6;i++) tri(cap,rim[i],rim[(i+1)%6],steel);
          }
        }
      }
    }
    if (lunch) {
      // Paper parcels and flared cups face the two sitters. Keep the
      // shared folded lunch sack clear of hands in the center of the top.
      if (lunch===1) {
        box(0,1,0,.22,.26,.158,'#bb8d57');
        box(0,1.26,0,.22,.062,.158,'#d6aa6e',.56,.02,0);
        box(.02,1.322,0,.15,.032,.09,'#b78b53');
      } else lunchBasket({box,light,quad});
      for (const side of [-1,1]) {
        const x=.55*side, z=-lunch*side*.236;
        box(x,1,z,.245,.067,.175,canvas,.89);
        if (!light) {
          box(x,1.067,z,.046,.005,.158,white);
          box(x,1.072,z,.039,.003,.154,'#c6ab81');
        }
        const cup=x+(lunch===1 ? .245 : -.23)*side;
        taper(cup,z,1,.137,.04,.04,1.36,white,light?5:9);
        if (!light) pole(cup,z,1.137,.008,.058,canvas,1,9);
        pole(cup,z,light?1.137:1.145,.002,.047,'#643b28',1,light?5:9);
      }
    }
  } else if (kind==='drinking') {
    // Lohr gives the form and number of fixtures. The cast concrete
    // apron, falling bowl, slotted drain and metal fittings are inferred.
    const count=15, sides=light?count:count*3, course=profile(sides,.9);
    const nickel='#bfc8c5', satin='#81969e', trim='#bf9952';
    course(.038,.9,grey);
    course(.061,.87,white);
    course(.061,.62,grey);
    if (!light) course(.118,.62,'#827d71');
    course(.15,.56,grey);
    course(.53,.50,white);
    if (!light) course(.56,.50,'#637d7b');
    course(.708,.865,grey);
    if (!light) course(.736,.892,white);
    course(.782,.892,'#466765');
    course(.792,.898,trim);
    course(.825,.898,white);
    course(.846,.877,lightStone);
    course(.846,.734,white);
    course(.747,.618,'#ccccc1');
    course(.672,.175,'#d9dad0');
    course(.672,.15,satin);
    course(.663,.144,steel,'#222a2a');
    if (!light) {
      // Narrow radial bars above the inset drain, joined by a center boss.
      const outer=ring(0,.671,0,.152,.152,40,0), inner=ring(0,.671,0,.044,.044,40,0);
      for (let i=0;i<40;i+=2) quad(outer[i],inner[i],inner[i+1],outer[i+1],nickel);
      pole(0,0,.663,.012,.046,satin,1,12);
    }
    // T-4685. The 1928 Taylor No. 704 is a comparison for the fittings only.
    // Carry the exposed supply around Lohr's round form. Set each valve
    // below the apron and leave the rim clear. See DRINKING-FITTINGS.md.
    const pipeRadius=.765, supplyY=.605, valveY=.567;
    const metal=light?4:6;
    const section=Array.from({length:metal},(_,j)=>{
      const a=j*TAU/metal;
      return [pipeRadius+.012*Math.cos(a),supplyY+.012*Math.sin(a)];
    });
    for (let i=0;i<count;i++) {
      const t=i*TAU/count, c=Math.cos(t), s=Math.sin(t);
      const at=(r,h,side=0)=>[r*c-side*s,h,r*s+side*c];
      // Supply pipe and valve body. Each joint seats in the riser.
      const turn=t+TAU/count;
      const joint=(x,y)=>[x*Math.cos(turn),y,x*Math.sin(turn)];
      for(let k=0;k<metal;k++) {
        const a=section[k],b=section[(k+1)%metal];
        quad(at(...a),at(...b),joint(...b),joint(...a),k<metal/2?nickel:satin);
      }
      pole(pipeRadius*c,pipeRadius*s,valveY-.021,.15,.021,satin,1,metal);
      // A radial stem with a four-arm handle at the visitor's fingertips.
      const disk=(r,size)=>Array.from({length:metal},(_,k)=>
        at(r,valveY+size*Math.cos(k*TAU/metal),size*Math.sin(k*TAU/metal)));
      const stem=disk(pipeRadius,.016),hub=disk(.857,.019);
      for(let k=0;k<metal;k++) {
        const j=(k+1)%metal;
        quad(stem[k],stem[j],hub[j],hub[k],nickel);
        tri(hub[k],hub[j],at(.865,valveY),satin);
      }
      for(let k=0;k<4;k++) {
        const a=(k+.5)*PI/2;
        const grip=(d,w,r)=>at(r,valveY+d*Math.cos(a)-w*Math.sin(a),d*Math.sin(a)+w*Math.cos(a));
        if(!light) {
          const tip=grip(.053,0,.845);
          const edge=ring(tip[0],tip[1],tip[2],.012,.012,5,0);
          for(let j=0;j<5;j++) {
            const p=edge[j],q=edge[(j+1)%5];
            tri(p,[tip[0],tip[1]+.013,tip[2]],q,nickel);
            tri(q,[tip[0],tip[1]-.013,tip[2]],p,satin);
          }
        }
        for(const sign of [-1,1]) {
          quad(grip(.01,0,.853),grip(.01,sign*.007,.845),
            grip(.053,sign*.01,.845),grip(.053,0,.855),sign===1?white:satin);
        }
      }
      // Paired projectors on a common saddle. Both mouths point toward
      // one drinking position. Closed valves have no continuous stream.
      taper(.77*c,.77*s,.804,.085,.065,.065,.82,white,metal);
      for(const dir of [-1,1]) {
        const r=.77+dir*.045, end=r-dir*.008;
        taper(r*c,r*s,.866,.071,.022,.022,.8,nickel,metal,(end-r)*c,(end-r)*s);
        if (!light) {
          pole(end*c,end*s,.937,.01,.019,satin,.81,6);
          pole(end*c,end*s,.947,.002,.009,steel,1,6);
        }
      }
    }
  } else if (kind==='can') {
    // Bartley (June 1933) describes waste cans around the grounds. The
    // green pressed-steel pail, reinforcing beads and handles are inferred.
    // Turn a continuous profile up the body and back down inside the rim.
    const sides=light?10:20;
    const shade='#2a4235', edge='#58725a', inside='#17221e';
    const course=profile(sides,.345);
    course(.065,.345,steel);
    course(.075,.329,edge);
    for (const h of [.18,.58]) {
      const r=.329+.028*h;
      course(h,r,green);
      course(h+.016,r+.013,shade);
      if (!light) course(h+.033,r+.013,green);
      course(h+.048,r+.001,edge);
    }
    if (!light) {
      // Folded lifting handles, set on opposite flats of the shell.
      for (const side of [-1,1]) {
        for (const z of [-.096,.096]) box(side*.371,.746,z,.108,.028,.026,steel);
        box(side*.416,.744,0,.026,.032,.218,'#4c5657');
      }
    }
    course(.854,.353,green);
    if (!light) course(.868,.376,shade);
    course(.913,.376,green);
    course(.983,.244,edge);
    if (!light) course(1,.236,steel);
    course(1,.210,'#81969e');
    course(.928,.209,steel);
    course(.34,.306,inside,'#101714');
  }
}

// The models face local -Z. Heights are fractions of the surveyed height.
// Scale across the front and along the sides independently for beds and rails.
function model(kind, tint, light, {historic, serving=false, close=true, tagFairCloth, flying, tubHeight, esplanade=false, avenue=false, aspect=1, gate, island, lunch, fine=false, tall=false, far=false}) {
  const cloth=historic&&tagFairCloth&&banners.has(kind)?[]:null;
  let part=0, root=0;
  const tags=[], leafUv=[];
  const points=[], colors=[], palette=new Map();
  const turnedNormals=[];
  const accent = tint ?? '#b14830';
  const iron = tint ?? steel;
  const sides = light ? 5 : 9;
  function tri(a,b,c,color) {
    for(const p of [a,b,c]) points.push(p[0],p[1],p[2]);
    if (plants.has(kind)) for (const p of [a,b,c]) {
      tags.push(part,clamp((p[1]-root)/(1-root),0,1));
      leafUv.push(p[3]??0,p[4]??-1);
    }
    if (!palette.has(color)) palette.set(color,new THREE.Color(color).toArray());
    const rgb=palette.get(color);
    colors.push(...rgb,...rgb,...rgb);
  }
  function quad(a,b,c,d,color) {
    tri(a,b,c,color);
    tri(a,c,d,color);
  }
  function ring(x,y,z,rx,rz,n,angle) {
    return Array.from({length:n},(_,i)=>[x+rx*Math.cos(i*TAU/n+angle),y,z+rz*Math.sin(i*TAU/n+angle)]);
  }
  function taper(x,z,y,h,rx,rz,scale,color,n=sides,dx=0,dz=0,closed=true) {
    const bottom=ring(x,y,z,rx,rz,n,PI/n);
    const top=ring(x+dx,y+h,z+dz,rx*scale,rz*scale,n,PI/n);
    for (let i=0;i<n;i++) {
      const j=(i+1)%n;
      if (scale) quad(bottom[i],top[i],top[j],bottom[j],color);
      else tri(bottom[i],top[i],bottom[j],color);
      if (scale && closed && i>0 && i<n-1) tri(top[0],top[j],top[i],color);
    }
  }
  function box(x,y,z,w,h,d,color,scale=1,dx=0,dz=0) {
    taper(x,z,y,h,w/Math.SQRT2,d/Math.SQRT2,scale,color,4,dx,dz);
  }
  function pole(x,z,y,h,r,color,scale=1,n=sides) {
    taper(x,z,y,h,r,r,scale,color,n);
  }
  function globe(x,y,z,r,color) {
    if (historic || kind==='globe') {
      // T-4768: share the 1893 bands of latitude with the single-globe
      // 1933 lights. Three bands on Light cost less than the old pair of cones.
      const start=points.length;
      const n=light?5:10, bands=light?3:6;
      let lo=null;
      for(let j=1;j<=bands;j++) {
        const a=PI*(j/bands-.5), w=r*Math.cos(a);
        const hi=j<bands?ring(x,y+r*Math.sin(a),z,w,w,n,PI/n):null;
        for(let i=0;i<n;i++) {
          const k=(i+1)%n;
          if(!lo) tri([x,y-r,z],hi[i],hi[k],color);
          else if(!hi) tri(lo[i],[x,y+r,z],lo[k],color);
          else quad(lo[i],hi[i],hi[k],lo[k],color);
        }
        lo=hi;
      }
      if (!historic) turnedNormals.push({start,end:points.length,centre:y});
      return;
    }
    const n=light?5:8;
    taper(x,z,y-r,r,r*.3,r*.3,3.33,color,n,0,0,false);
    taper(x,z,y,r,r,r,.3,color,n);
  }
  function shoot(x,y,z,r,i) {
    part=i%3 ? 3 : 2;
    const a=i*2.39996, h=r*(1.53+.39*Math.cos(a*4));
    const cx=x+.21*r*Math.cos(a)/aspect, cz=z+.21*r*Math.sin(a);
    // The lower petioles keep their stem through spring and autumn.
    const upperPart=part;
    part=1;
    taper(x,z,y,h*.56,.05*r/aspect,.05*r,.78,'#4a662d',3,(cx-x)*.56,(cz-z)*.56,false);
    part=upperPart;
    taper(x+(cx-x)*.56,z+(cz-z)*.56,y+h*.56,h*.44,.039*r/aspect,.039*r,.7,
      '#4a662d',3,(cx-x)*.44,(cz-z)*.44,false);
    part=1;
    for(let j=0;j<(light?4:9);j++) {
      const t=a+j*2.4, dx=Math.cos(t)*r/aspect, dz=Math.sin(t)*r;
      const f=j*.057;
      const p=(v,w)=>[x+(cx-x)*f+v*dx-.40*w*dz/aspect,
        y+h*(f+.94*v-.72*v*v+.097*Math.sin(i+j)*v-.075*w*w),
        z+(cz-z)*f+v*dz+.40*w*dx*aspect,w,v];
      const green=['#345023','#537c2d','#769939','#3d6124'][(i+j)%4];
      for(const t0 of [0,.5]) quad(p(t0,-1),p(t0,1),p(t0+.5,1),p(t0+.5,-1),green);
    }
    part=i%3 ? 3 : 2;
    const tint=new THREE.Color(i%7 ? accent : canvas);
    const rank=.5+.5*Math.sin(i*48.7);
    const size=r*(.30+.24*rank);
    const axis=new THREE.Vector3(.72*Math.sin(a),1,.72*Math.cos(a)).normalize().toArray();
    blossom('single',[cx*aspect,y+h,cz],axis,size,rank,
      (p,n,k,pollen)=>({p:[p[0]/aspect,p[1],p[2]],k,pollen}),
      (a,b,c)=>tri(a.p,b.p,c.p,a.pollen?'#ffbf42':tint.clone().multiplyScalar((a.k+b.k+c.k)/3).getHex()));
    part=0;
  }
  function planter(base) {
    box(0,0,0,base*.84,base,base*.84,walnut,1.22);
    for(const t of [.09,.86]) box(0,t*base,0,base*1.06,.095*base,base*1.06,steel);
    if (!light) for (let i=-1;i<=1;i++) for (const k of [-1,1]) {
      box(i*.25*base,0,k*.423*base,.03*base,base,.025*base,brass,1,0,k*.091*base);
    }
  }

  if (island) {
    drawIslandFurniture(island,light,{box,taper,quad});
  } else if (esplanade && kind==='standard') {
    adlerLamp({pole,taper,light});
  } else if (esplanade && kind==='pool') {
    adlerBasin({box,quad,light});
  } else if (historic && kind==='lantern') {
    // T-4498. Single-light post in Anthropology photograph 2160.
    // Keep the opal bowl on fair-lighting-1893's existing .865 glow.
    // Adjoining rings share their outlines and need no internal caps.
    const turning=(profile,paint=iron)=>{
      for(let i=1;i<profile.length;i++) {
        const [y,r]=profile[i-1], [end,top]=profile[i];
        // T-4576: twelve sides on the posts within walking range (`fine`).
        const start=points.length;
        taper(0,0,y,end-y,r,r,top/r,paint,fine?12:light?5:7,0,0,false);
        if(top) turnedNormals.push({start,end:points.length,slope:(r-top)/(end-y)});
      }
    };
    turning(light ?
      [[0,.052],[.065,.034],[.202,.026],[.217,.016],[.771,.012],[.801,.027],[.827,.014]] :
      [[0,.052],[.023,.052],[.082,.033],[.106,.027],[.192,.023],[.2,.033],[.217,.016],
        [.716,.012],[.73,.02],[.772,.012],[.799,.03],[.827,.014]]);
    turning([[.827,.014],[.845,.027],[.868,.029],[.884,.018]],'#f5f1e1');
    // Forked supports and a flared hood above the arc mechanism.
    for(const s of [-1,1]) {
      // Clear the bowl and meet the hood. On Light the right fork seats
      // against a flat on the five-sided turning, the left against a corner.
      const flat=light && s>0;
      taper((flat?.024:.0256)*s,0,.799,.161,.005,.006,1,iron,4,(flat?.015:.0174)*s,0,false);
    }
    turning(light ?
      [[.88,.023],[.933,.023],[.96,.046],[1,0]] :
      [[.88,.022],[.932,.024],[.942,.038],[.962,.046],[.971,.043],[.989,.009],[1,0]]);
    if (!light) {
      for(let j=0;j<6;j++) {
        const t=j*PI/3;
        pole(.037*Math.cos(t),.037*Math.sin(t),.968,.015,.006,iron,0,4);
      }
      turning([[.943,.04],[.95,.043]],'#8b7753');
    }
  } else if (['globe','cluster','lantern','standard','speaker'].includes(kind)) {
    const modern=kind==='standard'||kind==='speaker';
    const stem=modern?.012:.015;
    pole(0,0,0,.046,.043,iron,.85);
    pole(0,0,.045,.16,.033,iron,.57);
    pole(0,0,.2,.635,stem,iron,.65);
    if (!light) for(const y of [.044,.183,.207,.76,.81]) pole(0,0,y,.012,y<.19?.033:.021,iron);
    if (avenue) {
      box(0,.77,0,.064,.209,.064,lightStone);
      const count=light?5:9;
      for(let j=0;j<count;j++) box(0,.777+.207*j/(count-1),0,.105,.011,.105,iron);
      for(const x of [-1,1])box(x*.036,.758,0,.008,.237,.071,iron);
    } else if (kind==='standard') {
      box(0,.812,0,.07,.172,.07,lightStone);
      for(let i=0;i<3;i++) box(0,.85+i*.058,0,.11+i*.035,.025,.11+i*.035,iron,1.16);
    } else if (kind==='speaker') {
      for(let i=0;i<4;i++) {
        const t=i*PI/2;
        box(0,.83,0,.06,.035,.06,iron,2.1,.13*Math.cos(t),.13*Math.sin(t));
      }
      box(0,.88,0,.15,.1,.15,limestone,.45);
    } else if (kind==='lantern') {
      pole(0,0,.8,.032,.022,iron,2.2,4);
      for (let i=0;i<4;i++) {
        const x=i%2?1:-1,z=i<2?1:-1;
        box(.027*x,.825,.027*z,.006,.108,.006,iron,1,.014*x,.014*z);
      }
      taper(0,0,.84,.055,.012,.012,3,canvas);
      pole(0,0,.895,.031,.036,lightStone,.79);
      pole(0,0,.925,.014,.075,iron,.83,4);
      pole(0,0,.939,.038,.066,iron,.2,4);
      pole(0,0,.975,.025,.009,brass,0);
    } else {
      if (kind==='cluster') for (let i=0;i<4;i++) {
        const x=.096*Math.cos(i*PI/2),z=.096*Math.sin(i*PI/2);
        box(0,.75,0,.018,.083,.018,iron,.8,x,z);
        globe(x,.866,z,.046,canvas);
      }
      pole(0,0,.81,.08,.014,iron,1.7);
      globe(0,.942,0,.058,lightStone);
    }
  } else if (banners.has(kind)) {
    // Mark the cloth alone, in local space before instancing. Adjacent stripes
    // share exactly the same wind coordinates at every seam.
    function panel(cols,rows,point,color) {
      for(let i=0;i<cols;i++) for(let j=0;j<rows;j++) {
        const a=point(i,j),b=point(i+1,j),c=point(i+1,j+1),d=point(i,j+1);
        let index=points.length/3;
        for (const p of [a,b,c,a,c,d]) cloth[index++]=p[1];
        quad(a[0],b[0],c[0],d[0],color(i,j));
      }
    }
    if (kind==='avenue_flag') {
      const width=.38;
      if (flying) {
        // Guide, printed p.17. Open triangles alternate with solid
        // gussets below a pointed head that meets the leaning staff.
        const z=-.167;
        box(0,0,0,.011,1,.011,steel,.28,0,-width);
        pole(0,-width,.988,.022,.006,brass,0,4);
        box(0,0,0,.029,.084,.029,limestone,.88);
        box(0,0,z,.046,.092,.06,limestone);
        box(0,.088,z,.049,.008,.063,lightStone);
        for(const side of [-1,1]) {
          box(0,.096,z+side*.023,.024,.292,.0028,lightStone);
          const a=side*.012;
          for(let j=0;j<6;j++) {
            const y=.096+.048*j;
            tri([a,y,z-.023],[a,y,z+.023],[a,y+.048,z-.023],j%2?limestone:lightStone);
            if(!light && side===1)box(0,y,z,.025,.002,.046,steel);
          }
          tri([a,.384,z-.023],[a,.384,z+.023],[a,.5,z-.023],limestone);
        }
        box(0,.384,z-.023,.024,.116,.003,lightStone);
        if(!light) {
          for(const y of [.091,.383,.48,.755,.938])
            box(0,y,-width*y,.012,.006,.013,brass);
          for(const y of [.01,.079]) box(0,y,z,.05,.004,.064,steel);
        }
      } else {
        box(0,0,0,.012,1,.012,limestone,.28,0,-width);
        box(0,0,-.115,.009,.44,.009,limestone,.75,0,-.052);
        pole(0,-width,.99,.026,.006,brass,0);
      }
      // The flag hangs from the sloping staff, its gold hem pointing down.
      if (cloth) {
        const cuts=[0,.16,.32,.48,.64,.8,.966,1];
        panel(8,cuts.length-1,(i,j)=>{
          const h=.635+i*.044,z=-width*h,len=.32+i*.013,run=cuts[j]*len;
          return [[0,h-run,z],[0,z,run,-len]];
        },(i,j)=>j===cuts.length-2?'#e8b83b':accent);
      } else if (!flying) for(let i=0;i<8;i++) {
        const pt=(k,f)=>[.016*Math.sin(k*1.1+f)*f,.635+k*.044-f*(.32+k*.013),-width*(.635+k*.044)+.026*f];
        quad(pt(i,0),pt(i+1,0),pt(i+1,.966),pt(i,.966),accent);
        quad(pt(i,.966),pt(i+1,.966),pt(i+1,1),pt(i,1),'#e8b83b');
      }
    } else {
      pole(0,0,0,1,.009,steel,.48,5);
      globe(0,1,0,.011,brass);
      if (kind==='banner') {
        box(.079,.965,0,.205,.012,.012,brass);
        if (cloth) {
          const y=[.965,.88,.8,.72,.64,.56,.481,.461,.448];
          panel(4,y.length-1,(i,j)=>{
            const x=.012+.035*i;
            return [[x,y[j],0],[x,0,y[0]-y[j],y[y.length-1]-y[0]]];
          },(i,j)=>j===6?canvas:accent);
        } else if (!flying) {
          box(.082,.448,0,.14,.51,.006,accent);
          box(.082,.461,-.004,.141,.02,.006,canvas);
        }
      } else if (!flying) {
        const stripes=kind==='us_flag'?13:1;
        const p=(i,j)=>[i*.036,.966-j*.153/stripes-.012*Math.sin(i*.43),.024*Math.sin(i*1.13)];
        const color=(i,j)=>stripes===1?accent:i<3&&j<7?'#234264':j%2?canvas:'#bb3230';
        if (cloth && kind==='us_flag') {
          flagPanels((tint,a,b,c,d)=>{
            let k=points.length/3;
            for(const p of [a,b,c,a,c,d]) cloth[k++]=p.wind;
            quad(a.xyz,b.xyz,c.xyz,d.xyz,tint);
          },[0,0],[.288,0],.966,.153,light,{
            colors:['#bb3230',canvas],bands:13,canton:'#234264',stars:true,reverse:false,
          });
        } else if (cloth) {
          panel(8,stripes,(i,j)=>[[i*.036,.966-j*.153/stripes,0],[0,0,i*.036,.288]],color);
        } else for (let i=0;i<8;i++) for(let j=0;j<stripes;j++) {
          quad(p(i,j),p(i+1,j),p(i+1,j+1),p(i,j+1),color(i,j));
        }
      }
    }
  } else if (kind==='bench') {
    // T-4768. Reconstructed splayed iron frames. The 1933 Guide, p.145,
    // describes coloured benches (see fair-sitters-1933). Teal follows the Lido palette.
    // Keep the seat height, the four slats and the three back boards.
    const paint=historic?walnut:'#26746d';
    const rake=.12, rear=y=>.236+(y-.48)*rake;
    for(const x of [-.76,.76]) {
      for(const s of [-1,1]) {
        if (light) {
          // Folded angles on Light. Open the channel toward the seat centre.
          const a=x+Math.sign(x)*.025, b=2*x-a;
          quad([a,0,s*.235],[b,0,s*.235],[b,.42,s*.18],[a,.42,s*.18],steel);
          quad([a,0,s*.235],[a,0,s*.175],[a,.42,s*.12],[a,.42,s*.18],steel);
        } else {
          taper(x,s*.205,0,.42,.04,.046,.82,steel,4,0,-s*.055,false);
        }
      }
      if(light) {
        // Three sides per rail and upright, sharing the 110-triangle budget.
        for(const a of [x-.032,x+.032]) {
          quad([a,.42,-.24],[a,.48,-.24],[a,.48,.24],[a,.42,.24],steel);
          quad([a,.42,rear(.42)],[a,.42,rear(.42)+.038],
            [a,.966,rear(.966)+.038],[a,.966,rear(.966)],steel);
        }
        quad([x-.032,.42,-.24],[x+.032,.42,-.24],[x+.032,.42,.24],[x-.032,.42,.24],steel);
        quad([x-.032,.42,rear(.42)+.038],[x+.032,.42,rear(.42)+.038],
          [x+.032,.966,rear(.966)+.038],[x-.032,.966,rear(.966)+.038],steel);
      } else {
        box(x,.42,0,.072,.06,.48,steel);
        box(x,.42,rear(.42)+.019,.062,.546,.038,steel,1,0,.546*rake);
      }
    }
    for(let i=0;i<4;i++) box(0,.48,-.215+i*.131,1.9,.054,.116,paint);
    for(let i=0;i<3;i++) {
      const y=.61+i*.125;
      box(0,y,rear(y)-.0225,1.9,.106,.045,paint,1,0,.106*rake);
    }
  } else if (gate) {
    drawMidwayBooth(gate,accent,light,{box,pole,taper,tri});
  } else if (booths.has(kind)) {
    const stall=kind==='awning';
    if (serving) {
      // Open 1933 kiosks. The four-sided counter leaves room for
      // someone to stand at grade inside the original perimeter.
      for(const s of [-1,1]) {
        box(0,0,.303*s,.97,.285,.074,stall?walnut:limestone);
        box(.448*s,0,0,.074,.285,.532,stall?walnut:limestone);
        box(0,.285,.31*s,1.02,.025,.12,accent);
        box(.45*s,.285,0,.12,.025,.50,accent);
      }
    } else {
      box(0,0,0,.97,.36,.68,stall?walnut:limestone);
      box(0,.345,0,1.02,.034,.74,accent);
    }
    const sill=serving ? .31 : .37;
    for(const x of [-.464,.464]) for(const z of [-.305,.305]) box(x,sill,z,.046,.74-sill,.046,walnut);
    if (!stall) {
      box(0,serving ? .31 : .374,.311,.95,serving ? .414 : .35,.034,walnut);
      box(0,.705,0,1.15,.055,.85,accent);
      box(0,.76,0,1.15,.24,.85,canvas,.04);
      for(let i=0;i<12;i++) box((i-5.5)*.094,.655,-.413,.092,.05,.02,i%2?canvas:accent,.56);
    } else {
      for(let i=0;i<11;i++) {
        const x=(i-5)*.104, color=i%2?canvas:accent;
        for(const k of [-1,1]) {
          box(x,.715,k*.411,.104,.276,.029,color,1,0,-k*.411);
          box(x,.612,k*.41,.104,.103,.026,color);
        }
      }
    }
    if(!light) for(let i=0;i<6;i++) {
      const tint=i%2?'#bf8334':'#813f28';
      if(serving) box((i<3?-1:1)*(.277+(i%3)*.071),.31,-.303,.062,.038,.09,tint);
      else box((i-2.5)*.134,.38,-.19,.117,.057,.14,tint);
    }
  } else if (kind==='lido_floor') {
    // Two red terraces and the short flights connecting their levels.
    box(0,0,0,1,.96,1,'#724739');
    box(0,.96,0,1,.04,1,'#b37552');
  } else if (kind==='lido_wall') {
    box(0,0,0,1,.96,1,'#313942');
    box(0,.96,0,1,.04,1,'#5c5651');
  } else if (kind==='lido') {
    // Time–Fortune, lagoon side. The postcard suggests alternating black
    // and yellow gores. The 1933 guide puts tables and chairs underneath.
    const frame='#593a2b', cane='#be8553', ochre='#f8bb30', black='#201e23';
    pole(0,0,0,.04,.102,frame,.34);
    pole(0,0,.04,.248,.023,frame);
    pole(0,0,.288,lidoTop-.288,.202,cane,1,light?10:18);
    pole(0,0,lidoTop,.674,.01,frame);
    pole(0,0,.976,.024,.022,brass,.7);
    for (const s of [-1,1]) {
      for (const axis of [0,1]) {
        // Local +z points out from the table. Each chair faces its center.
        const bar=(x,y,z,w,h,d,tint,lean=0)=>{
          const a=x*s, b=z*s;
          if (axis) box(b,y,a,d,h,w,tint,1,lean*s,0);
          else box(a,y,b,w,h,d,tint,1,0,lean*s);
        };
        for (const x of [-.086,.086]) {
          bar(x,0,.416,.018,.32,.018,frame,.046);
          bar(x,0,.265,.017,.18,.018,frame,.014);
        }
        bar(0,.173,.345,.214,.022,.201,cane);
        bar(0,.304,.462,.213,.036,.017,frame);
        if (!light) for (let i=-1;i<=1;i++)
          bar(i*.042,.194,.444,.022,.112,.012,cane,.018);
      }
    }
    // The cloth drops a little between ribs. Each bottom edge is bound
    // in a narrow contrasting tape following the scallop.
    const cuts=light?2:5;
    const seam=(i,t)=>{
      const a=(i+t)*TAU/12, x=Math.cos(a), z=Math.sin(a);
      const sag=4*t*(1-t), y=.816-.011*sag;
      const at=(r,h)=>[r*x,h,r*z];
      const hem=.779-.022*sag;
      return [at(.29,.924-.009*sag),at(.42,y),at(.42,hem+.007),at(.42,hem)];
    };
    for(let i=0;i<12;i++) {
      const tint=i%2?ochre:black;
      let [a,b,c,d]=seam(i,0);
      for(let k=1;k<=cuts;k++) {
        const [e,f,g,h]=seam(i,k/cuts);
        tri(a,[0,.983,0],e,tint);
        quad(b,a,e,f,tint);
        quad(c,b,f,g,tint);
        quad(d,c,g,h,'#dfb252');
        a=e;b=f;c=g;d=h;
      }
    }
  } else if (kind==='lido_refreshment') {
    // The guide attests the seating. Drinks brought to the parasols are
    // estimated. Dimensions in metres from the tabletop, guest at +Z.
    const snack=tint===snackBand, paper='#fff3d9', n=light?6:10;
    const x=snack ? .103 : .046, z=snack ? .193 : .225;
    // A flared waxed paper cup with a printed band and turned lip.
    const wall=(a,b,r,s,color)=>taper(x,z,a,b-a,r,r,s/r,color,n,0,0,false);
    wall(0,.047,.027,.032,paper);
    wall(.047,.068,.032,.034,accent);
    wall(.068,.098,.034,.037,paper);
    if (!light) {
      wall(.098,.102,.037,.039,paper);
      wall(.102,.102,.039,.035,paper);
      wall(.102,.091,.035,.034,'#efdabb');
      taper(x,z,.091,.083,.003,.003,1,paper,5,.009,.023);
    }
    const level=light ? .098 : .091;
    pole(x,z,level-.001,.001,light ? .037 : .034,'#dfa53c',1,n);
    // A few visitors have a wrapped sandwich resting on a folded napkin.
    if (snack) {
      box(-.038,0,.235,.158,.003,.128,paper);
      box(-.04,.003,.23,.136,.046,.102,'#dcc093',.89);
      if (!light) {
        box(-.04,.049,.23,.12,.003,.029,'#f5dfb6');
        for (const side of [-1,1]) {
          const edge=.23+side*.052;
          tri([-.108,.003,edge],[.028,.003,edge],[-.04,.042,edge-side*.004],'#ecd1a6');
        }
      }
    }
  } else if (kind==='parasol') {
    pole(0,0,0,1,.014,walnut);
    const edge=ring(0,.81,0,.53,.53,12,0);
    for (let i=0;i<12;i++) {
      const a=edge[i],b=edge[(i+1)%12],color=i%2?accent:canvas;
      tri(a,b,[0,1,0],color);
      tri(a,b,[(a[0]+b[0])/2,.734,(a[2]+b[2])/2],color);
    }
  } else if (kind==='rope') {
    for(let i=0; i<=4; i++) box(i*.25-.5,0,0,.012,1,.8,iron);
    for(const y of [.42,.86]) box(0,y,0,1,.025,.14,iron);
  } else if (historic && kind==='bandstand') {
    bandstand1893({quad,pole,box,globe,light});
  } else if (kind==='bandstand') {
    // Official Views, plate 26. The stairs face -Z and extend to radius .86.
    const roof='#59645e', shadow='#686b5d';
    pole(0,0,0,.259,.51,limestone,1,8);
    pole(0,0,.259,.019,.522,lightStone,1,8);
    const col=ring(0,0,0,.494,.494,8,PI/8);
    for (let i=0;i<8;i++) {
      const [x,,z]=col[i], [u,,v]=col[(i+1)%8];
      pole(x,z,.278,.312,.017,lightStone,.78,light?5:8);
      pole(x,z,.546,.033,.018,limestone,1.48,6);
      if (i===5) continue;
      // Wide rectangular openings below the band platform.
      const at=(t,h,r)=>[(x+(u-x)*t)*r,h,(z+(v-z)*t)*r];
      quad(at(.15,.08,1.036),at(.15,.205,1.036),at(.85,.205,1.036),at(.85,.08,1.036),shadow);
      for (const y of [.28,.36]) {
        quad(at(0,y,.996),at(0,y+.012,.996),at(1,y+.012,.996),at(1,y,.996),lightStone);
      }
      const bars=light?5:10;
      for(let j=1;j<bars;j++) {
        const t=j/bars;
        pole(x+(u-x)*t,z+(v-z)*t,.29,.075,.008,limestone,1,4);
      }
    }
    const count=light?8:16;
    for(let i=0;i<count;i++) {
      const y=.278*(i+1)/count, d=.395/count;
      box(0,0,-.845+(i+.5)*d,.343,y,d+.002,limestone);
      box(0,y-.005,-.845+(i+.5)*d,.342,.005,d+.004,shadow);
    }
    for(const x of [-.18,.18]) {
      box(x,0,-.817,.042,.128,.047,lightStone);
      box(x,.092,-.817,.034,.276,.037,lightStone,1,0,.365);
      for(let i=0;i<6;i++) box(x,.03+.046*i,-.814+.061*i,.013,.077,.014,limestone);
    }
    pole(0,0,.57,.02,.522,lightStone,1,8);
    pole(0,0,.59,.046,.515,shadow,1,8);
    pole(0,0,.636,.028,.688,lightStone,1,8);
    pole(0,0,.664,.1,.657,roof,.6,8);
    pole(0,0,.764,.058,.398,roof,.29,8);
    pole(0,0,.82,.074,.101,shadow,1,8);
    pole(0,0,.894,.052,.113,roof,.27,8);
    globe(0,.973,0,.027,brass);

  } else if (kind==='baluster') {
    // T-4576 (1893): one turned baluster, in fractions of the run's height:
    // foot, belly, long neck and cap, where a run had two square tapers.
    // furnishFair sets fifteen to a run, each scaled evenly so it stays round.
    const turn=[[.18,.104],[.21,.104],[.23,.07],[.3,.115],[.4,.104],[.56,.049],[.7,.052],[.76,.098],[.82,.098]];
    for(let i=1;i<turn.length;i++) {
      const [y,r]=turn[i-1], [end,top]=turn[i];
      taper(0,0,y,end-y,r,r,top/r,i<5?limestone:lightStone,8,0,0,false);
    }
  } else if (kind==='balustrade') {
    box(0,0,0,1,.18,.93,limestone);
    box(0,.82,0,1,.18,1,lightStone);
    for (const x of [-.475,.475]) box(x,.18,0,.05,.64,.94,limestone);
    // `fine` (1893, near): the balusters are separate turned pieces (above).
    if (!fine) for (let i=0;i<15;i++) {
      const x=(i-7)*.059;
      box(x,.18,0,.031,.33,.57,limestone,.63);
      box(x,.51,0,.0195,.31,.36,lightStone,1.59);
    }
  } else if (kind==='pool' && tint) {
    // Time–Fortune, Newberry COP1381. Both levels share a solid footprint.
    // +Z is the building side. Keep a slim strip of water around the inset.
    function basin(z,w,d,y,water,lip,shade) {
      const edge='#607278';
      box(0,y,z,w,water-y,d,edge);
      box(0,water,z,w-.028,.016,d-.05,shade);
      for(const s of [-1,1]) {
        box(s*(w-.016)/2,water,z,.016,lip-water,d,limestone);
        box(0,water,z+s*(d-.035)/2,w-.032,lip-water,.035,lightStone);
      }
    }
    basin(0,1,1,0,.39,.56,tint);
    basin(.143,.515,.618,.396,.835,1,'#67999c');
  } else if (kind==='pool') {
    box(0,0,0,1,.77,1,limestone);
    box(0,.77,0,.94,.03,.94,'#4b969c');
    for(const i of [-1,1]) {
      box(.48*i,.77,0,.04,.23,1,lightStone);
      box(0,.77,.48*i,.92,.23,.04,lightStone);
    }
  } else if (far) {
    part=1;
    mound(tall,{tri});
  } else if (historic && shoreline.has(kind)) {
    part=1;
    if(kind==='willow'&&!light) thicketFull(close,tall,{tri,taper});
    else (kind==='rush'?rushes:willows)(light,close,{tri,quad,taper});
  } else if (historic && kind==='palm') {
    drawPalm1893(light,close,{tri,quad,taper,fronds(){part=1; root=.239;}});
  } else if (kind==='palm') {
    planter(.182);
    taper(0,0,.18,.49,.035,.035,.58,walnut,6,.035);
    part=1; root=.65;
    for(let i=0;i<(light?8:15);i++) {
      const a=i*2.4, r=.23+.032*(i%6);
      const frond=(t,side)=>[.035+r*t*Math.cos(a)-side*Math.sin(a),.65+(.95-(i%5)*.095)*t-.76*t*t,
        r*t*Math.sin(a)+side*Math.cos(a)];
      for(let j=0;j<5;j++) {
        const t=j/5, u=(j+1)/5, w=.044*Math.sin(PI*t), v=.044*Math.sin(PI*u);
        quad(frond(t,-w),frond(t,w),frond(u,v),frond(u,-v),i%3?leaf:'#81964c');
        if(!light && j>0) for (const k of [-1,1]) {
          const tip=frond(u,.096*k);
          tip[1]-=.085;
          tri(frond(t,0),frond(u,0),tip,i%2?leaf:'#617b36');
        }
      }
    }
  } else if (kind==='cypress' && tubHeight) {
    planter(tubHeight);
  } else if (kind==='conifer'||kind==='cypress') {
    const pot=kind==='cypress';
    if(pot) planter(.17);
    pole(0,0,0,.57,.037,walnut);
    // A spire with upright sprays, rather than separate horizontal tiers.
    part=1; root=.18;
    const sprays=light ? 19 : 41;
    pole(0,0,.18,.82,pot?.095:.18,'#1e412d',0);
    for(let i=0;i<sprays;i++) {
      const t=i/sprays, angle=i*2.4;
      const taperK=Math.pow(1-t,pot?.65:.85);
      const r=taperK*(pot?.075:.126)*(1+.13*Math.sin(i*8.1));
      const x=r*Math.cos(angle),z=r*Math.sin(angle);
      const y=.18+t*.75;
      const tip=Math.min(1-y,(.16+.11*Math.cos(i*5.7)**2)*(.5+taperK));
      const u=pot?.76:1;
      taper(x,z,y,tip,r*u,r*u,0,['#2a5031','#335834','#45633c','#26452c'][i%4],
        light?4:6,-x*.54,-z*.54);
    }
  } else if (kind==='hedge'||kind==='flowerbed') {
    if (kind==='flowerbed') {
      box(0,0,0,1,.18,1,'#49352a',.99);
      root=.17;
      const rows=light?3:6, cols=Math.ceil(rows*aspect);
      // Staggered clumps, kept round across narrow and wide beds.
      for (let j=0;j<rows;j++) for(let i=0;i<cols;i++) {
        const k=i+j*cols;
        const x=(i+.5+.23*Math.sin(6.7*k))/cols-.5;
        const z=(j+.5+.22*Math.cos(4.1*k))/rows-.5;
        // A broad bed is several times deeper than it is high.
        shoot(x,.17,z,.148,k);
      }
    } else {
      part=1;
      box(0,0,0,.96,.8,.88,'#304e29',.9);
      for(let i=0;i<(light?12:35);i++) {
        const x=(i%7-3)/7, z=((i*7)%11-5)/13;
        globe(x,.78+.065*Math.sin(i*4),z,.147,i%2?'#45682c':'#668241');
      }
    }
  } else if(kind==='shrub') {
    part=1;
    for(let i=0;i<(light?13:38);i++) {
      const t=i*2.4, r=.43*Math.sqrt(i/(light?13:38));
      const y=.77-1.85*r*r+.056*Math.sin(7.2*i);
      const x=r*Math.cos(t), z=r*Math.sin(t);
      taper(x*.48,z*.48,.015,y,.152,.152,1.46,'#35572a',5,x*.52,z*.52,false);
      globe(x,y,z,.189,i%2?leaf:'#40612c');
    }
  } else if(kind==='planter'||kind==='urn') {
    if(kind==='urn') {
      pole(0,0,0,.102,.245,limestone,.86);
      pole(0,0,.101,.25,.123,limestone,.71);
      pole(0,0,.35,.231,.167,lightStone,2.2);
      pole(0,0,.58,.06,.393,limestone);
    } else planter(.59);
    root=.613;
    const count=light?10:32;
    for(let i=0;i<count;i++) {
      const d=.291*Math.sqrt(i/count);
      shoot(d*Math.cos(i*2.4),root,d*Math.sin(i*2.4),.129+(i%5)*.018,i);
    }
  } else if (kind==='street_alarm') {
    streetAlarm({box,pole,light});
  } else if (kind==='hydrant') {
    hydrant({pole,tri,quad,light});
  } else if (lawnKinds.has(kind)) {
    lawnFurniture(kind,{accent,light,box,pole,taper,tri,quad,ring,lunch});
  } else throw new Error('Unknown fair furnishing: '+kind);
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.setAttribute('_confidence',new THREE.Float32BufferAttribute(new Float32Array(points.length/3).fill(1),1));
  if(leafUv.length) g.setAttribute('gardenLeaf',new THREE.Float32BufferAttribute(leafUv,2));
  if(tags.length) g.setAttribute('fairPlant',new THREE.Float32BufferAttribute(tags,2));
  g.computeVertexNormals();
  // T-4768: smooth around a turning but keep the steps between courses.
  // Sphere normals use the globe centre. Both lamp types turn about Y.
  for(const {start,end,centre,slope} of turnedNormals) {
    for(let i=start;i<end;i+=3) {
      const x=points[i], z=points[i+2];
      const y=centre==null?slope*Math.hypot(x,z):points[i+1]-centre;
      const len=Math.hypot(x,y,z);
      g.attributes.normal.setXYZ(i/3,x/len,y/len,z/len);
    }
  }
  if (cloth) tagFairCloth(g,cloth);
  return g;
}

// Ground contact is confined to the immediate foot of each object. This
// soft ambient shade stays put as the sun moves. No ground or routing changes.
function contactMarks(rows, ground, seats, feet) {
  const geo=new THREE.PlaneGeometry(1,1).rotateX(-PI/2);
  const bytes=new Uint8Array(32*32*4);
  for(let i=0;i<1024;i++) {
    const r=Math.hypot(i%32-15.5,Math.floor(i/32)-15.5)/16;
    bytes.set([255,255,255,Math.round(120*Math.max(0,1-r*r)**3)],i*4);
  }
  const map=new THREE.DataTexture(bytes,32,32);
  map.minFilter=map.magFilter=THREE.LinearFilter;
  map.needsUpdate=true;
  const mat=new THREE.MeshBasicMaterial({color:'#382e25',map,transparent:true,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  mat.addEventListener('dispose',()=>map.dispose());
  // Horizontal shadow cards would protrude from the sloping banks.
  const mesh=new THREE.InstancedMesh(geo,mat,rows.length+feet.length);
  mesh.count=0;
  mesh.name='context:fair:contact';
  const m=new THREE.Matrix4();
  rows.forEach(([kind,e,n,h,yaw,,width,depth],i)=>{
    if (shoreline.has(kind)) return;
    const span=treeKinds.has(kind)?clamp(h*.54,1.6,6):booths.has(kind)?h*2:
      banners.has(kind)?.95:kind==='bench'?3.3:kind==='bandstand'?h*1.55:
      lawnSpan[kind]?lawnSpan[kind](h):clamp(h*.58,1.55,2.2);
    const w=wide.has(kind)?width*1.45:span;
    const d=wide.has(kind)?Math.min(depth*2.1,5):kind==='bench'?1.65:span;
    m.makeRotationY(-yaw*PI/180);
    m.scale(new THREE.Vector3(w,1,d));
    m.setPosition(e,seats.has(i)?seats.get(i)+.004:ground(e,n)+.101,-n);
    mesh.setMatrixAt(mesh.count++,m);
  });
  // The verge fixtures stand directly on the turf, below the paved walk.
  for (const [e,n,y,span] of feet) {
    m.makeScale(span,1,span).setPosition(e,y+.009,-n);
    mesh.setMatrixAt(mesh.count++,m);
  }
  mesh.computeBoundingSphere();
  return mesh;
}

// T-4210. The guide shows the 17 bays inverted in the pool. Project
// the reflected sight line onto the window plane instead of rendering
// the entire scene a second time. No additional sampler or render pass.
function readingPool(confidence) {
  const mat=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.84});
  mat.customProgramCacheKey=()=>'1933-reading-pool';
  mat.onBeforeCompile=shader=>{
    shader.uniforms.uFairLight=fairLight;
    const varying='varying vec4 vPool; varying vec3 vPoolSight;\n';
    shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 off=mat3(instanceMatrix)*position;
      vPoolSight=instanceMatrix[3].xyz+off-cameraPosition;
      float water=abs(position.y-.406)<.001||abs(position.y-.851)<.001 ? abs(normal.y) : 0.;
      vPool=vec4(off,water);
    `);
    shader.fragmentShader='uniform float uFairLight;\n'+varying+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 reflected=vec3(0.);
      if(vPool.w>.99){
        vec3 sight=normalize(vPoolSight);
        float ripple=sin(34.*vPool.x+5.*vPool.z)+.4*sin(54.*vPool.z+9.*vPool.x);
        // Window plane 6.15 m east of the basin center, facing the street.
        float t=(6.15-vPool.x)/max(.04,sight.x);
        vec2 wall=vPool.zy+vec2(sight.z,-sight.y)*t;
        wall+=vec2(.085,.055)*ripple;
        float windowMask=(1.-smoothstep(4.8,4.98,abs(wall.x)))*(1.-smoothstep(4.85,5.,wall.y))
          *smoothstep(.18,.32,wall.y)*smoothstep(.04,.18,sight.x);
        vec2 pane=vec2((wall.x+4.91)*17./9.82,(wall.y-.98)/1.32);
        vec2 inset=abs(fract(pane)-.5);
        float bar=smoothstep(.428,.49,max(inset.x,inset.y));
        float gold=step(2.,mod(floor(pane.x)*3.+floor(pane.y),5.));
        vec3 glass=mix(vec3(.42,.66,.67),vec3(.81,.75,.49),gold)*(1.-.7*bar);
        vec3 reflection=mix(vec3(.25,.43,.48),glass,windowMask);
        float strength=pow(clamp(1.-abs(sight.y),0.,1.),3.);
        diffuseColor.rgb=mix(diffuseColor.rgb,reflection,.14+.64*strength)+.014*ripple;
        reflected=glass*windowMask*(.14+.62*strength)*uFairLight;
      }
    `).replace('#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n totalEmissiveRadiance+=reflected;');
  };
  confidence?.patch(mat);
  return mat;
}

// The camera can cross a district instantly during a Jaunt. Update the visible
// instance lists on the next frame, never rebuild geometry on a teleport.
/** Plates 43, 54, 55 and 56 show the scrub dark and no two bushes alike. Its depth is an estimate. */
function scrubShade(e,n,kind) {
  const a=.5+.5*Math.sin(7.13*e+3.7*n), b=Math.sin(2.9*e-5.3*n), k=(kind==='willow'?.5:.56)+.24*a;
  return new THREE.Color(k*(1+.09*b),k,k*(.97-.07*b));
}

export function furnishFair(rows, ground, confidence, detail, year, flags, plantings, tagFairCloth=null, feet=[], lunches=[]) {
  // T-4502. The sign selects which opposite seats have their lunch out.
  const picnicLunch = new Map(lunches.map(([e,n,side])=>[e+','+n,side]));
  const historic=year==='1893';
  const flying=year==='1933' && flags;
  const gardens=plantings ? [
    plantings.createFairFlowers(rows,ground,confidence,detail,plantings.topiary),
    plantings.createHedges(rows,ground,confidence,detail,plantings.topiary)
  ] : [];
  const planted=new Set(['shrub','hedge','border','planter','urn','flowerbed']);
  const light=detail==='light', groups=new Map(), stems=[], footprints=[], pieces=[];
  const up=new THREE.Vector3(0,1,0), mat=new THREE.Matrix4(), scale=new THREE.Vector3();
  const q=new THREE.Quaternion(), pos=new THREE.Vector3();
  const material = new THREE.MeshStandardMaterial({ vertexColors:true, side:THREE.DoubleSide, roughness:.92 });

  let flagMaterial;
  const decks=[], seats=new Map();
  const terraces=rows.filter(row=>row[0]==='lido_floor');
  const foliage=plantingMaterial();
  confidence?.patch(foliage);
  let depth, distance;
  function plantShadows(mesh) {
    if (!depth) {
      depth=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking});
      distance=new THREE.MeshDistanceMaterial();
      for (const shadow of [depth,distance]) {
        shadow.onBeforeCompile=shader=>fairPlantSeason(shader,{blades:true,shadow:true});
        foliage.addEventListener('dispose',()=>shadow.dispose());
      }
    }
    mesh.customDepthMaterial=depth;
    mesh.customDistanceMaterial=distance;
  }
  for (const [i, row] of rows.entries()) {
    const [kind,e,n,h,yaw,tint,width,depth]=row;
    // Rotate the round urns freely and the square tubs by quarter turns.
    // Repeated borders keep their recorded centers, dimensions and outlines.
    const spin=!historic?0:kind==='urn'?i*2.399963:kind==='planter'?(i%4)*PI/2:0;
    const y=ground(e,n), angle=yaw*PI/180+spin;
    const stem=plantings?.fairStem(kind,e,n,y,h);
    if (stem) {
      stems.push(stem);
      if (kind!=='cypress') continue;
    } else if (treeKinds.has(kind)) {
      // A recorded spread marks one of the thin young trees of plates 49 and 105 (T-4953).
      const thin=historic&&kind==='deciduous'&&width>0;
      stems.push({e,n,y,h,crownW:kind==='elm'?null:thin?width:h*(kind==='poplar'?.29:.7),...(thin&&(depth>0?{old:true}:{airy:true}))});
      continue;
    }
    if (plantings && planted.has(kind)) continue;
    const w=wide.has(kind)?width:kind==='bench'?1:h, d=wide.has(kind)?depth:kind==='bench'?1:h;
    const bed=historic&&kind==='flowerbed';
    const aspect=kind==='flowerbed'?clamp(Math.round(w/d),1,6):1;
    // Only the traced Adler run gets the monthly pools and flared lamps.
    const esplanade=year==='1933' && e>2320 && e<2499 && n>-2290 && n<-2270 &&
      (kind==='pool'||kind==='standard');
    const avenue=year==='1933'&&kind==='standard'&&e>1956&&e<1984&&n<-2340&&n>-2850;
    const gate=historic && kind==='kiosk' ? midwayGate(e,n) : null;
    const island=historic && islandFurniture(kind,e,n,h);
    const lunch=year==='1933' && kind==='table' ? picnicLunch.get(e+','+n) : null;
    const tall=historic && !light && kind==='willow' && h>2.5;
    const key=island?'island:'+island:avenue?'avenue':esplanade ? 'adler:'+kind : bed?kind:kind+':'+(tint??'')+':'+aspect+(gate??'')+(lunch?':lunch'+lunch:'')+(tall?':tall':'');
    if (!groups.has(key)) groups.set(key,{ kind, tall, tint, aspect, esplanade, avenue, gate, island, lunch, instances:[] });
    let floor=y-.012;
    if (kind==='lido_floor' || kind==='lido_wall') floor=y;
    if (kind==='lido') {
      const deck=lidoDeck(terraces,e,n);
      floor=ground(deck[1],deck[2])+deck[3];
      seats.set(i,floor);
      // One instance per guest, sharing the chair angle and the terrace
      // height. Only the original furniture contributes walking boundaries.
      for (const chair of lidoPlaces(e,n,detail)) {
        const band=(Math.round(e*10)+Math.round(n*10)+chair)%2 ? snackBand : '#246b68';
        const key='lido_refreshment:'+band;
        if (!groups.has(key)) groups.set(key,{kind:'lido_refreshment',tint:band,instances:[]});
        const xform=mat.makeRotationY(chair*PI/2-angle).setPosition(e,floor+lidoTop*h,-n).clone();
        groups.get(key).instances.push({e,n,xform,reach:light?28:46});
      }
    }
    const range=flying && banners.has(kind) ? flags.street(kind,e,n,h,angle,floor,tint??'#b14830') : null;
    const xform=mat.compose(pos.set(e,floor,-n),q.setFromAxisAngle(up,-angle),scale.set(w,h,d)).clone();
    const closeM=34+.5*Math.hypot(w,d);
    groups.get(key).instances.push({e,n,xform,range,closeM,petals:bed?new THREE.Color(tint):null,
      shade:historic&&(kind==='shrub'||kind==='willow')?scrubShade(e,n,kind):null,
      reach:esplanade ? (light?230:300) : kind.startsWith('lido')?(light?180:255):historic&&kind==='balustrade'?(light?175:430):clamp(h*(light?57:85),light?115:175,light?650:980)});
    if (historic && !light && kind==='balustrade') {
      // T-4576: the run's fifteen balusters as turned pieces of their own, shown while
      // the run is within walking range (the same closeM as its near model below).
      if (!groups.has('baluster')) groups.set('baluster',{kind:'baluster',instances:[]});
      for (let j=0;j<15;j++) {
        pos.set((j-7)*.059,0,0).applyMatrix4(xform);
        groups.get('baluster').instances.push({e,n,xform:mat.compose(pos,q,scale.set(h,h,h)).clone(),reach:closeM});
      }
    }
    if (flying && kind==='avenue_flag') {
      for(const [z,w,d] of [[0,.015,.015],[-.167,.025,.032]]) {
        const pts=[[-w,-d],[w,-d],[w,d],[-w,d]].map(([a,b])=>{
          const v=new THREE.Vector3(a,0,z+b).applyMatrix4(xform);
          return [v.x,-v.z];
        });
        footprints.push({id:'furnishing:'+i+':'+z,pts,top:y+h*(z?.5:.1)});
      }
    } else if (historic && kind==='bandstand') {
      bandstandWalk('furnishing:'+i,xform,decks,footprints);
    } else if (booths.has(kind)||kind==='pool'||kind==='balustrade'||kind==='bandstand'||kind.startsWith('lido')) {
      const halfW=kind==='bandstand'?.51:.5;
      // The low lamps stand in clipped hedges beside the outer coping.
      const halfD=esplanade ? halfW+.79/d : booths.has(kind)?.35:halfW;
      const pts=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>{
        const v=new THREE.Vector3(a*halfW,0,b*halfD).applyMatrix4(xform);
        return [v.x,-v.z];
      });
      if (kind==='lido_floor') decks.push({id:'furnishing:'+i,pts,y:floor+h,kind:'terrace'});
      else footprints.push({id:'furnishing:'+i,pts,top:(kind==='lido'?floor:y)+h});
    }
    else if (kind==='umbrella'&&year==='1933') {
      // Only the centre mast reaches the ground. Keep the shade walkable.
      const r=h*.038;
      footprints.push({id:'furnishing:'+i,pts:[[e-r,n-r],[e+r,n-r],[e+r,n+r],[e-r,n+r]],top:y+h});
    }
    else if (kind==='street_alarm'||kind==='hydrant') {
      // The pumper and hose caps project past the hydrant's base.
      const outline=kind==='street_alarm' ? [[-.127,-.135],[.127,-.135],[.127,.10],[-.127,.10]] :
        [[-.29,-.10],[-.09,-.29],[.09,-.29],[.29,-.10],[.29,.10],[.12,.19],[-.12,.19],[-.29,.10]];
      const pts=outline.map(([a,b])=>{
        const v=new THREE.Vector3(a,0,b).applyMatrix4(xform);
        return [v.x,-v.z];
      });
      footprints.push({id:'furnishing:'+i,pts,top:y+h});
    }
    else if (kind==='drinking'||kind==='table'||kind==='can') {
      // Solid to the visitor: the fountain's drum, the table with its seats and the waste can.
      const [hw,hd]=kind==='can'?[.38,.38]:kind==='drinking'?[.9,.9]:[1.22,1.08];
      // Round the walking boundary too, so visitors can approach every tap.
      const outline=kind==='drinking' ? Array.from({length:15},(_,j)=>
        [Math.cos(j*TAU/15),Math.sin(j*TAU/15)]) : [[-1,-1],[1,-1],[1,1],[-1,1]];
      const pts=outline.map(([a,b])=>{
        const v=new THREE.Vector3(a*hw,0,b*hd).applyMatrix4(xform);
        return [v.x,-v.z];
      });
      footprints.push({id:'furnishing:'+i,pts,top:y+h});
    }
  }
  for(const {kind,tall,tint,aspect,esplanade,avenue,gate,island,lunch,instances} of groups.values()) {
    const fronds=kind==='palm'||shoreline.has(kind);
    if (historic && (planted1893.has(kind)||fronds)) {
      const threshold=kind==='palm'?(light?32:55):kind==='flowerbed'?(light?13:18):(light?19:26);
      // In Full the shrubs and willows past eighty metres take a third, much lighter form (T-4953).
      const beyond=!light&&(kind==='shrub'||kind==='willow')?80:Infinity;
      for (const near of beyond<Infinity?[false,true,null]:[false,true]) {
        const {body,petals}=near===null?{body:model(kind,tint,light,{historic,tall,far:true})}:fronds?{body:model(kind,tint,light,{historic,close:near,tall})}:fairFlowers(kind,tint,light,near);
        const add=(geometry,name,colored)=>{
          const mesh=new THREE.InstancedMesh(geometry,foliage,instances.length);
          mesh.name=name+(near?':near':near===null?':far':'');
          mesh.receiveShadow=true;
          mesh.castShadow=near===true&&!light&&kind!=='flowerbed';
          if (mesh.castShadow) plantShadows(mesh);
          for (const [i,t] of instances.entries()) {
            mesh.setMatrixAt(i,t.xform);
            if (colored) mesh.setColorAt(i,t[colored]);
          }
          mesh.computeBoundingSphere();
          if (near!==false) { mesh.count=0; mesh.visible=false; }
          const from=near===null?beyond:near?0:threshold, to=near===null?Infinity:near?threshold:beyond;
          pieces.push({mesh,instances,from,to,colored});
        };
        add(body,'context:fair:furnishing:'+kind,instances[0].shade?'shade':null);
        if (petals) add(petals,'context:fair:petals','petals');
      }
      continue;
    }
    // Keep the same pots and seasonal shader at both distances. Switch
    // planting and the 1933 furnishings to compact geometry beyond walking range.
    // T-4576 (1893 only): lamp posts and balustrades within walking range take a finer
    // model (`fine`); beyond it they keep the one they had, under the same mesh name.
    const turned = historic && !light && !island && (kind === 'lantern' || kind === 'balustrade');
    const split = turned || (!light && ['flowerbed', 'urn', 'planter', 'can', 'drinking', 'table'].includes(kind));
    for (const distant of split ? [false, true] : [false]) {
      const geo = model(kind, tint, light || (distant && !turned), {historic, serving:year==='1933', tagFairCloth, flying, tubHeight:plantings?.TUB_HEIGHT, esplanade, avenue, aspect, gate, island, lunch, fine:turned && !distant});
      const living = plants.has(kind) && !(plantings && kind === 'cypress');
      let surface = esplanade && kind==='pool' ? terrazzoWater(confidence) :
        year === '1933' && kind === 'pool' && tint ? readingPool(confidence) : living ? foliage : material;
      if (geo.hasAttribute('aFairCloth')) {
        flagMaterial ??= material.clone();
        surface=flagMaterial;
      }
      if (plantings && surface === material) plantings.applyFairFinish(geo,material,kind);
      const mesh = new THREE.InstancedMesh(geo, surface, instances.length);
      mesh.name = plantings && kind === 'cypress' ? 'context:fair:tree-tub' : 'context:fair:furnishing:' + (kind === 'baluster' ? 'balustrade' : kind) + (distant && !turned ? ':distant' : '');
      mesh.receiveShadow = true;
      mesh.castShadow = !light && (avenue || (flying && kind==='avenue_flag') || booths.has(kind) || kind === 'street_alarm' || kind === 'hydrant' || kind === 'umbrella' || kind === 'can' || kind === 'drinking' || kind === 'table' || kind === 'bandstand' || kind === 'cypress' || kind === 'lido' || kind === 'lido_wall');
      if (living && mesh.castShadow) plantShadows(mesh);
      for (const [i,t] of instances.entries()) mesh.setMatrixAt(i,t.xform);
      mesh.computeBoundingSphere();
      if (distant) { mesh.count = 0; mesh.visible = false; }
      pieces.push({mesh, instances, split, distant});
    }
  }
  confidence?.patch(material);
  if (flagMaterial) confidence?.patch(flagMaterial);
  let lastE=Infinity,lastN=Infinity;
  function update(dt,camera) {
    if(!camera?.position) return;
    if(year==='1933')stepFountain(dt);
    for (const garden of gardens) garden.update(dt,camera);
    const e=camera.position.x,n=-camera.position.z;
    if((lastE-e)**2+(lastN-n)**2<36) return;
    lastE=e; lastN=n;
    if (flying) flags.cull(e,n);
    for(const {mesh,instances,from=0,to=Infinity,colored,split,distant} of pieces) {
      let count=0;
      for(const t of instances) {
        const d2=(t.e-e)**2+(t.n-n)**2;
        if (t.range ? !t.range.visible : d2>=t.reach**2) continue;
        if (d2<from**2 || d2>=to**2) continue;
        if (split && (d2 >= t.closeM**2) !== distant) continue;
        if (colored) mesh.setColorAt(count,t[colored]);
        mesh.setMatrixAt(count++,t.xform);
      }
      if (colored) mesh.instanceColor.needsUpdate=true;
      mesh.count=count;
      mesh.visible=count>0;
      mesh.instanceMatrix.needsUpdate=true;
    }
  }
  const meshes=[...pieces.map(p=>p.mesh),...gardens.flatMap(g=>g.meshes),contactMarks(rows,ground,seats,feet)];
  const glow=year==='1933' && fairLampGlow(rows,ground,detail,confidence);
  if(glow)meshes.push(glow);
  return {meshes,stems,footprints,decks,update};
}
