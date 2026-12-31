// The Prairie kit measures depth toward the street and width along it.
// Only the reviewed main block travels back to July 1893.
import * as THREE from 'three';
import { sculpture } from './basin-mesh.js';

// The first platform must fit a standing visitor clear of the closed
// door. Keep the same tread spacing below it in both detail tiers.
const landing=.64;


// Projection plans run from the viewer's left to right along each wall.
// On the south side of 2120 that means from the rear toward Prairie.
function projectionPoint(depth,kind,v,u,y) {
  return kind==='side' ? [v,y,u] : [depth+u,y,-v];
}

function exterior(house, full) {
  const {box,quad,tri,rod,geometry}=sculpture();
  const {depth:d,width:w,base,storeys,roof,rise}=house;
  const h=base+storeys.reduce((a,b)=>a+b,0);
  const frame=house.wall==='frame';
  const brick=house.wall==='brick';
  const stone=({limestone_bedford:'#c4b9a1',limestone_lemont:'#d2c3a8',
    sandstone_fawn:'#c29c75',sandstone_brown:'#955c46'})[house.stone] ?? ['#b79e82','#a88369','#b29a87','#c1ad92'][Math.round(w*10)%4];
  const wall=house.id==='law_house_1620_prairie'?'#7c7952':frame?'#d8cdae':brick?'#945c47':stone;
  const flank=house.wall.startsWith('brick')?['#935e50','#8e5140','#aa735c'][Math.round(d)%3]:wall;
  const trim=frame?'#faf1d6':'#d1bda2', shadow='#453831', glass='#3c5159';
  const slate=roof==='mansard'?'#495052':'#5a534e';

  box([d/2,base/2-.11,-w/2],[d,base+.22,w],'#857568');
  box([d/2,(h+base)/2,-w/2],[d,h-base,w],flank);
  box([d, (h+base)/2,-w/2],[.08,h-base,w],wall);
  box([d/2,h,-w/2],[d+.32,.28,w+.12],shadow);
  box([d+.09,h-.31,-w/2],[.29,.21,w],trim);
  if(house.plinth) {
    const at=([x,v],y)=>[x,y,-v];
    for(let i=1;i<house.plinth.length;i++) {
      const a=house.plinth[i-1], b=house.plinth[i];
      quad(at(b,-.18),at(a,-.18),at(a,base),at(b,base),stone);
      tri(at(house.plinth[0],base),at(b,base),at(a,base),stone);
    }
  }
  // Four slopes share the same upper rectangle. For gables the two
  // long planes meet in a ridge. The end walls close the triangles.
  if (roof==='flat') {
    box([d/2,h+.16,-w/2],[d,.25,w],slate);
    box([d,h+.37,-w/2],[.25,.34,w],wall);
  } else {
    const gable=roof==='gable', hip=roof==='hip';
    const inset=gable?0:hip?Math.min(w,d)*.5:1.1;
    const across=gable?w/2:inset;
    const top=h+rise;
    const rim=(x,v,y)=>[[x,y,-v],[d-x,y,-v],[d-x,y,v-w],[x,y,v-w]];
    const bottom=rim(0,0,h+.12), upper=rim(inset,across,top);
    for(let i=0;i<4;i++) {
      const j=(i+1)%4;
      const color=gable && i%2 ? wall : slate;
      if (upper[i][0]===upper[j][0] && upper[i][2]===upper[j][2])
        tri(bottom[i],bottom[j],upper[i],color);
      else quad(bottom[i],bottom[j],upper[j],upper[i],color);
    }
    if (!hip && !gable) quad(...upper,slate);
  }

  const door=house.door;
  const bays=house.bays.filter(x=>x>.58 && x<w-.58);
  const projected=(v,y,side=false)=>house.projections.some(p=>(p.kind==='side')===side && y>=p.sill &&
    v>p.points[0][0]-.53 && v<p.points.at(-1)[0]+.53);
  if(!bays.length) {
    const count=Math.max(2,Math.round(w/2.62));
    for(let i=0;i<count;i++) bays.push((i+.5)*w/count);
  }
  // A separate cap and framed lights follow each return, including curved
  // bays. The oriels start above the first floor and leave a walk underneath.
  for(const {points,sill,kind} of house.projections) {
    const mid=(points[0][0]+points.at(-1)[0])/2;
    const peak=kind==='tower'?h+rise+.55:h+.25;
    for(let i=1;i<points.length;i++) {
      const [s,t]=points[i-1], [v,u]=points[i];
      const len=Math.hypot(v-s,u-t);
      if(len<.005) continue;
      const at=(r,y,p=0)=>projectionPoint(d,kind,s+(v-s)*r-(u-t)*p/len,t+(u-t)*r+(v-s)*p/len,y);
      const panel=(y,z,p,color,l=0,r=1)=>quad(at(l,y,p),at(r,y,p),at(r,z,p),at(l,z,p),color);
      const foot=sill||-.18;
      panel(foot,h,0,wall);
      if(!sill) panel(foot,base,.012,'#857568');
      tri(at(0,h),at(1,h),projectionPoint(d,kind,mid,0,peak),slate);
      if(sill) tri(at(1,sill),at(0,sill),[d,sill,-mid],shadow);
      panel(h-.35,h-.14,.035,trim);
      if(v-s<.1) continue;
      let y=base;
      for(const height of storeys) {
        if(y+height*.23>=sill) {
          const count=Math.max(1,Math.round(len/2.25));
          for(let j=0;j<count;j++) {
            const center=(j+.5)/count, half=Math.min(.4/count,.57/len);
            const a=y+height*.21,b=y+height*.79;
            panel(a-.12,b+.13,.01,trim,center-half,center+half);
            panel(a,b,.025,glass,center-half*.83,center+half*.83);
            if(full) {
              panel(a,b,.036,shadow,center-.022/len,center+.022/len);
              panel((a+b)/2,(a+b)/2+.06,.038,shadow,center-half,center+half);
              panel(a-.15,a-.04,.048,trim,center-half,center+half);
            }
          }
        }
        y+=height;
      }
    }
  }
  if(house.gable>h+.8 || roof==='gable') {
    const top=house.gable || h+rise;
    const a=[d+.35,h-.11,-.15], b=[d+.35,h-.11,.15-w], c=[d+.35,top,-w/2];
    tri(a,b,c,wall);
    for(const p of [a,b]) rod(p,c,.13,.13,trim,5);
    if(top>h+2) {
      box([d+.36,h+.92,-w/2],[.13,1.36,1.19],trim);
      box([d+.44,h+.92,-w/2],[.06,1.14,.88],glass);
      box([d+.48,h+.92,-w/2],[.06,1.19,.06],shadow);
    }
  }
  if(full) {
    for(let v=.25;v<w-.15;v+=.47) box([d+.13,h-.49,-v],[.24,.26,.16],trim);
    for(let y=.31;y<base-.1;y+=.33) box([d+.009,y,-w/2],[.04,.018,w],'#726152');
    if(frame) for(let y=base+.2;y<h-.55;y+=.19)
      box([d+.045,y,-w/2],[.029,.018,w],'#b0a487');
  }
  function opening(v,y,height,doorway=false) {
    const width=doorway?1.48:1;
    box([d+.08,y,-v],[.14,height+.2,width+.24],trim);
    box([d+.16,y,-v],[.06,height,width],doorway?'#523422':glass);
    const curved=house.round_heads || (doorway && house.arch);
    if(curved) {
      const arch=(r,i)=>[d+.21,y+height/2+r*Math.sin(i*Math.PI/10),-v+r*Math.cos(i*Math.PI/10)];
      for(let j=0;j<10;j++) {
        const r=width*.5;
        tri([d+.21,y+height/2,-v],arch(r,j+1),arch(r,j),glass);
        quad(arch(r,j+1),arch(r+.14,j+1),arch(r+.14,j),arch(r,j),trim);
      }
    }
    if (full) {
      if(!curved) box([d+.19,y+height/2+.13,-v],[.34,.17,width+.44],trim);
      if (!doorway) {
        box([d+.2,y-height/2,-v],[.3,.12,width+.32],trim);
        box([d+.2,y,-v],[.05,.07,width],shadow);
        box([d+.2,y,-v],[.05,height,.045],shadow);
      } else {
        box([d+.21,y+.44,-v],[.07,.73,width-.33],glass);
      }
    }
  }
  let y=base;
  for(const [level,height] of storeys.entries()) {
    const pane=Math.min(height*.61,2.48);
    for(const v of bays) {
      if(projected(v,y+height*.5) || (level===0 && Math.abs(v-door)<1.44)) continue;
      if(!level && base>1.05) {
        box([d+.05,base*.47,-v],[.18,.74,1.05],trim);
        box([d+.15,base*.47,-v],[.1,.55,.83],glass);
        if(full) box([d+.21,base*.47,-v],[.07,.6,.055],shadow);
      }
      opening(v,y+height*.49,pane);
    }
    if (!level) opening(door,y+1.25,2.5,true);
    if (full) {
      for(let u=1.55;u<d-1;u+=3.3)
        for (const edge of [0,-w]) {
          if(!edge && projected(u,y+height*.5,true)) continue;
          box([u,y+height*.48,edge],[.91,pane,.06],glass);
          box([u,y+height*.48,edge],[.95,.064,.096],shadow);
          box([u,y+height*.48-pane/2,edge],[1.12,.14,.24],trim);
        }
    }
    y+=height;
    if(house.stone_bands) box([d+.1,y-.16,-w/2],[.2,.26,w],trim);
  }
  if(house.veranda) {
    const posts=house.veranda, span=posts.at(-1)-posts[0]+.58;
    const mid=(posts[0]+posts.at(-1))/2, cap=base+storeys[0]-.62;
    for(const v of posts) {
      box([d+.85,base/2-.11,-v],[.35,base+.22,.35],stone);
      rod([d+.85,base,-v],[d+.85,cap,-v],.125,.092,trim,full?12:6);
      for(const y of [base,cap-.12]) box([d+.85,y,-v],[.41,.22,.41],trim);
    }
    box([d+.59,cap,-mid],[1.32,.23,span],trim);
    box([d+.59,cap+.19,-mid],[1.48,.15,span+.16],slate);
    if(full) for(let v=mid-span/2+.12;v<mid+span/2;v+=.27)
      box([d+1.17,cap-.17,-v],[.15,.14,.1],trim);
  }
  if(house.gable_center) {
    // A raised wall gable interrupts the sloping roof at 1815 and 1919.
    const v=house.gable_center;
    const a=[d+.27,h-.12,2-v], b=[d+.27,h-.12,-2-v], c=[d+.27,h+3.44,-v];
    tri(a,b,c,wall);
    for(const p of [a,b]) {
      const back=q=>[d-1.15,q[1],q[2]];
      const panel=[p,c,back(c),back(p)];
      quad(...(p===a?panel:panel.reverse()),slate);
      rod(p,c,.108,.108,trim,5);
    }
    box([d+.3,h+.83,-v],[.15,1.46,1.42],trim);
    box([d+.41,h+.83,-v],[.09,1.24,1.16],glass);
    box([d+.48,h+.83,-v],[.05,1.27,.065],shadow);
  }
  if (roof==='mansard') {
    for (const v of bays) {
      if(house.gable_center && Math.abs(v-house.gable_center)<2.56) continue;
      if(house.veranda && projected(v,h)) continue;
      box([d-.42,h+1,-v],[1.16,1.72,1.04],stone);
      box([d+.17,h+1,-v],[.09,1.12,.65],glass);
      box([d-.42,h+1.89,-v],[1.39,.18,1.19],slate);
    }
  }
  for (const u of [d*.22,d*.74]) {
    const top=h+rise+.65;
    box([u,(top+h)/2,-w*.37],[.74,top-h,.86],'#8e5845');
    box([u,top,-w*.37],[.92,.2,1.04],'#af826b');
  }
  const steps=Math.ceil(base/.185);
  // Keep the original toe at the walk. Very short flights (one or
  // three risers) have room in the yard for a slightly deeper top.
  const run=Math.max(steps*.285+.04,landing+(steps-1)*.24);
  const tread=steps>1 ? (run-landing)/(steps-1) : 0;
  const nose=i=>landing+i*tread;
  const level=i=>base*(steps-i)/steps;
  for(let i=0;i<steps;i++) {
    const height=level(i), start=i ? nose(i-1) : 0;
    box([d+(start+nose(i))/2,height/2-.08,-door],[nose(i)-start,height+.16,1.88],'#aa9984');
  }
  if(steps>1) for(const v of [door-.88,door+.88]) {
    const p=[d+landing-tread/2,base+.85,-v], q=[d+run-tread/2,.85+level(steps-1),-v];
    rod(p,q,.047,.047,shadow,6);
    rod([d+.16,base+.85,-v],p,.047,.047,shadow,6);
    for(let i=0;i<steps;i++) {
      const end=!i || i===steps-1;
      if(full || end) box([d+nose(i)-tread/2,level(i)+.43,-v],[end ? .12 : .04,.91,end ? .12 : .04],shadow);
    }
  }
  const rails=[];
  if(house.fence) {
    const x=d+run+.7;
    for(const [a,b] of [[.1,door-1.27],[door+1.27,w-.1]]) {
      for(const v of [a,b]) box([x,.57,-v],[.13,1.28,.13],shadow);
      for(const y of [.15,.96,1.08]) box([x,y,-(a+b)/2],[.065,.06,b-a],shadow);
      for(let v=a+.16;v<b-.06;v+=full?.16:.28)
        box([x,.67,-v],[.035,1.12,.035],shadow);
      rails.push([[x-.07,a],[x+.07,a],[x+.07,b],[x-.07,b]]);
    }
  }
  return {geo:geometry(), door, run, steps, tread, level, rails, height:Math.max(h+rise+.75,house.gable+.14)};
}

export function createPrairieHouses(houses,ground,confidence,detail) {
  const pieces=[], footprints=[], decks=[];
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.94});
  confidence?.patch(material);
  for(const house of houses) {
    const {geo,door,run,steps,tread,level,rails,height}=exterior(house,detail!=='light');
    const bottom=Math.min(...house.pts.map(([e,n])=>ground(e,n)));
    const piece=new THREE.Mesh(geo,material);
    piece.name='prairie-1893:'+house.id;
    piece.position.set(house.e,bottom,-house.n);
    piece.rotation.y=-house.rotation_deg*Math.PI/180;
    piece.castShadow=piece.receiveShadow=detail!=='light';
    piece.updateMatrix();
    pieces.push({piece,pick:()=>house});
    footprints.push({id:house.id,pts:house.pts,top:bottom+height});
    const world=xyz=>{
      const point=new THREE.Vector3(...xyz).applyMatrix4(piece.matrix);
      return [point.x,-point.z];
    };
    if(house.plinth) {
      const pts=house.plinth.map(([x,v])=>world([x,0,-v]));
      footprints.push({id:house.id+':plinth',pts,top:bottom+house.base});
    }
    for(const [i,strip] of rails.entries()) {
      const pts=strip.map(([u,v])=>world([u,0,-v]));
      footprints.push({id:house.id+':rail:'+i,pts,top:bottom+1.23});
    }
    for(const [i,projection] of house.projections.entries()) {
      if(projection.sill) continue;
      const pts=projection.points.map(([v,u])=>world(projectionPoint(house.depth,projection.kind,v,u,0)));
      footprints.push({id:house.id+':projection:'+i,pts,top:bottom+height});
    }
    const pts=[[0,-.94],[run,-.94],[run,.94],[0,.94]].map(([u,v])=>world([house.depth+u,0,-door-v]));
    // Keep the stoop on the map. The handrails block the sides,
    // leaving the low end open. Project onto the same measured nosings.
    const id=house.id+':stoop', y=bottom+house.base;
    const [a,b,c,d]=pts;
    const walls=steps>1 ? [{a,b},{a:d,b:c}] : [];
    footprints.push({id,pts,top:y,walls});
    const dx=(b[0]-a[0])/run, dn=(b[1]-a[1])/run;
    decks.push({id,pts,y,kind:'step',noFall:true,heightAt(e,n) {
      const along=(e-a[0])*dx+(n-a[1])*dn;
      const step=steps===1 ? 0 : Math.max(0,Math.min(steps-1,Math.ceil((along-landing)/tread)));
      return bottom+level(step);
    }});
  }
  return {pieces,footprints,buildings:houses.length,decks};
}
