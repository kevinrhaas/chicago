// Vendome Club Hotel, southwest corner of 62nd and Oglesby. See VENDOME.md.
// The origin is the northeast wall corner. +X east, +Z south, +Y up.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sculpture } from './basin-mesh.js';
import { exteriorStairs } from './fair-stairs-1893.js';

const W=166*.3048, D=90*.3048, BASE=1.68, BELT=5.21, PITCH=3.23, TOP=BELT+7*PITCH;
const BRICK='#cead8b', BEDFORD='#d9c5a4', STONE='#baa485', SILL='#ecdbb9';
const GRANITE='#988a76', SLATE='#59514a', IRON='#302d2b', SASH='#5a4433';
const SKY=['#4d6069','#3a494f','#657178','#546771','#405057','#695c50'];
const BOTH=[-1,1], ENTRY=-W/2, FLIGHT=1.96, WIDTH=1.78;
const steps=Array.from({length:4},(_,i)=>[i*.297,(i+1)*.171]);
// Sheet 30. Coordinates relative to the crop with top left at 4128,4144.
const x=p=>(p-996)*W/1005, z=p=>(p-223)*D/551;
const court=z(449), rear=z(719);
const slots=[[x(661),x(612)],[x(332),x(279)]];
const wings=[[0,slots[0][0]],[slots[0][1],slots[1][0]],[slots[1][1],-W]];

// A small repeat of staggered courses. The same face read at a larger
// scale gives the basement its broad ashlar joints. The unpainted vertex
// coordinates land at the centre of the single neutral texel.
function masonry() {
  const size=128, bytes=new Uint8Array(size*size*4);
  let seed=1893;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  const colors=Array.from({length:128},()=>225+random()*26);
  for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
    const row=y>>3, u=(x+8*(row%2))%size;
    const joint=y%8===0||u%16===0;
    const tone=(joint?182:colors[8*row+(u>>4)])+(random()-.5)*14;
    const i=4*(y*size+x);
    bytes[i]=Math.min(255,tone+3);
    bytes[i+1]=Math.min(255,tone);
    bytes[i+2]=Math.min(255,tone-4);
    bytes[i+3]=255;
  }
  bytes.fill(255,0,4);
  const map=new THREE.DataTexture(bytes,size,size);
  map.colorSpace=THREE.SRGBColorSpace;
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.generateMipmaps=true;
  map.minFilter=THREE.LinearMipmapLinearFilter;
  map.magFilter=THREE.LinearFilter;
  return map;
}

function finish(g,rows=[]) {
  const geometry=g.geometry();
  const uv=new Float32Array(geometry.attributes.position.count*2).fill(.5/128);
  for(const [i,u,v] of rows) uv.set([0,0,u,0,u,v,0,v],i*2);
  geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  return geometry;
}

function elevation(g,[a,b],[c,d]) {
  const len=Math.hypot(c-a,d-b), u=(c-a)/len,v=(d-b)/len;
  const pt=(t,y,o=0)=>[a+t*u-v*o,y,b+t*v+u*o];
  const panel=(t,y,w,h,o,color,sky=color)=>{
    const l=t-w/2,r=t+w/2;
    return g.quad(pt(l,y,o),pt(r,y,o),pt(r,y+h,o),pt(l,y+h,o),color,sky);
  };
  function ledge(y,h,o,color) {
    panel(len/2,y,len,h,o,color);
    g.quad(pt(0,y,0),pt(len,y,0),pt(len,y,o),pt(0,y,o),color);
    g.quad(pt(0,y+h,o),pt(len,y+h,o),pt(len,y+h,0),pt(0,y+h,0),color);
  }
  return {len,pt,panel,ledge};
}

function walls(g,light,far,rows) {
  const box=(x,y,z,w,h,d,c)=>g.box([x,y,z],[w,h,d],c);
  function window(face,t,y,w,h,n,show) {
    const {panel}=face;
    const glass=SKY[n%SKY.length];
    panel(t,y,w,h,.032,IRON);
    if (far) return;
    panel(t,y+.073,w-.136,h-.152,.045,'#364246',glass);
    if (show||!light) {
      panel(t,y+h*.515,w,.073,.064,SASH);
      if (n%3===1) panel(t,y+h-.39,w-.144,.305,.067,n%2?STONE:'#99785b');
    }
    if (!light&&show) {
      panel(t,y-.075,w+.25,.113,.073,BEDFORD);
      panel(t,y+h,w+.26,.172,.071,STONE);
      panel(t+w*.495,y,.082,h,.073,SASH);
      panel(t-w*.495,y,.082,h,.073,SASH);
    }
  }
  function wall(a,b,cols,show=false,corner=false,flip=false) {
    if (flip) [a,b]=[b,a];
    const f=elevation(g,a,b), {len,panel,ledge}=f;
    const high=TOP+1.034-BELT;
    const start=panel(len/2,BELT,len,high,0,show?BRICK:'#b49173',show?'#d3b18e':'#b8977a');
    if (!far) rows.push([start,len/1.73,high/1.22]);
    if (!far) {
      ledge(TOP-.101,.218,.161,BEDFORD);
      ledge(TOP+.934,.153,.209,STONE);
      if (show) {
        ledge(BELT,.193,.261,SILL);
        if (!light) {
          ledge(TOP+.827,.093,.083,BEDFORD);
          for(let j=0;j<7;j++) {
            const h=BELT+PITCH*j+.359;
            panel(len/2,h,len,.081,.012,'#a9805f');
            panel(len/2,h+.071,len,.047,.021,'#d2a881');
          }
        }
        for(let j=0;j<cols;j++) {
          panel(len*(j+.5)/cols,TOP+.28,len/cols*.718,.421,.039,'#c8aa83');
        }
      }
    }
    for (let j=0;j<cols;j++) {
      const ladder=show&&a[1]===0&&b[1]===0&&cols===2;
      const middle=ladder?len/2+(j-.5)*3.06:len*(j+.5)/cols;
      const w=Math.min(ladder?1.529:corner?1.31:1.34,len/cols*.843);
      if(far) {
        panel(middle,BELT+.51,w-.32,TOP-BELT-1,.027,'#75685b');
      } else for(let k=0;k<7;k++) {
        const h=BELT+k*PITCH;
        window(f,middle,h+(ladder ? .282 : .581),w,ladder?2.42:2.153,Math.round(Math.abs(a[0]+a[1])*9)+j*7+k*4,show);
        if(ladder&&k===5&&!light) {
          for(let p=0;p<8;p++) {
            const n=theta=>f.pt(middle+.766*Math.cos(theta),h+2.702+.438*Math.sin(theta),.072);
            g.tri(f.pt(middle,h+2.702,.072),n(Math.PI*p/8),n(Math.PI*(p+1)/8),IRON);
          }
        }
      }
    }
    return f;
  }
  function lower(a,b,cols,main=false) {
    const f=elevation(g,a,b), {len,panel,ledge}=f;
    const basement=panel(len/2,-.124,len,BASE+.124,0,GRANITE);
    const ground=panel(len/2,BASE,len,BELT-BASE,0,BEDFORD);
    if (far) return;
    rows.push([basement,len/7.2,5/16],[ground,len/7.2,9/16]);
    ledge(BASE-.082,.182,.127,SILL);
    ledge(BELT-.263,.267,.228,STONE);
    for(let j=0;j<cols;j++) {
      const t=len*(j+.5)/cols;
      window(f,t,BASE+.612,Math.min(len/cols*.76,1.619),2.02,j*5,main);
      if (!light||main) window(f,t,.321,.88,.89,j+2,false);
    }
  }
  // Roof over each wing and the deep light wells above the first storey.
  function slab(l,r,a,b,y,c) {
    g.quad([l,y,b],[r,y,b],[r,y,a],[l,y,a],c);
  }
  for(const [r,l] of wings) slab(l,r,0,court,TOP,SLATE);
  for(const [r,l] of slots) {
    slab(l,r,0,court,BELT,'#837461');
    wall([r,0],[r,court],3);
    wall([r,court],[l,court],1);
    wall([l,court],[l,0],3);
  }
  slab(-W,0,court,rear,TOP,SLATE);
  const left=x(156),right=x(836);
  slab(-W,left,rear,D,TOP,SLATE);
  slab(right,0,rear,D,TOP,SLATE);
  slab(left,right,rear,D,BELT,'#6b5d4a');
  wall([-W,D],[left,D],3);
  wall([left,D],[left,rear],0);
  wall([left,rear],[right,rear],11);
  wall([right,rear],[right,D],0);
  wall([right,D],[0,D],3);
  lower([-W,D],[0,D],14);
  // Canted projecting bays have one tall sash on each facet. Keep the two
  // courts open above the ground floor between the three principal ranges.
  function oriel(a,b,c,d,anchor) {
    for (const [p,q] of [[a,b],[b,c],[c,d]]) {
      wall(p,q,1,true,false,anchor[0]===-W);
      for(const y of [BELT,TOP]) g.tri([p[0],y,p[1]],[q[0],y,q[1]],[anchor[0],y,anchor[1]],y===TOP?SLATE:STONE);
    }
  }
  const bay=[x(690),x(558),x(366),x(240)], half=1.434, reach=1.135;
  for(const t of bay) oriel([t+half,0],[t+.791,-reach],[t-.791,-reach],[t-half,0],[t,0]);
  const arc=1.624;
  wall([-arc,0],[bay[0]+half,0],2,true);
  wall([bay[0]-half,0],[slots[0][0],0],0);
  wall([slots[0][1],0],[bay[1]+half,0],0);
  wall([bay[1]-half,0],[bay[2]+half,0],2,true);
  wall([bay[2]-half,0],[slots[1][0],0],0);
  wall([slots[1][1],0],[bay[3]+half,0],0);
  wall([bay[3]-half,0],[-W+arc,0],2,true);
  for (const end of [0,-W]) {
    const east=end===0, s=east?1:-1;
    // Swept corner oriels in the survey. The radius here is approximate.
    const ring=(j,y)=>{
      const a=3*Math.PI*j/8;
      return [end+s*arc*Math.sin(a),y,arc*Math.cos(a)];
    };
    for(let j=0;j<4;j++) {
      const [a,,b]=ring(j,0), [c,,d]=ring(j+1,0);
      wall([a,b],[c,d],1,true,true,!east);
      for(const y of [BELT,TOP]) g.tri(ring(j,y),ring(j+1,y),[end,y,0],y===TOP?SLATE:STONE);
    }
    const near=z(378),deep=z(616);
    for(const m of [near,deep]) {
      oriel([end,m+1.961],[end+s*1.163,m+.881],[end+s*1.163,m-.881],[end,m-1.961],[end,m]);
    }
    wall([end,D],[end,deep+1.961],2,east,false,!east);
    wall([end,deep-1.961],[end,near+1.961],2,east,false,!east);
    wall([end,near-1.961],[end,arc],2,east,false,!east);
    if (east) {
      lower([0,D],[0,D/2+2.13],4,true);
      lower([0,D/2-2.13],[0,0],4,true);
    } else lower([-W,0],[-W,D],8);
  }
  lower([0,0],[ENTRY+WIDTH,0],7,true);
  lower([ENTRY-WIDTH,0],[-W,0],7,true);
  if(far) {
    lower([ENTRY+WIDTH,0],[ENTRY-WIDTH,0],0);
    lower([0,D/2+2.13],[0,D/2-2.13],0);
    return;
  }
  // Skylights over the halls, the two engine flues and a low deck for
  // the reported roof garden. Its exact planting and furniture are unknown.
  for (const t of [-6.6,-25.3,-W+6.6]) {
    box(t,TOP+.232,4.815,2.817,.464,1.737,'#968570');
    box(t,TOP+.47,4.815,2.681,.051,1.59,'#65777b');
    if (!light) for(let j=-2;j<=2;j++) box(t+j*.454,TOP+.507,4.815,.051,.06,1.66,IRON);
  }
  for (const t of [-W+12,-W+15]) {
    box(t,TOP+.84,rear-1.81,.721,1.68,.913,BRICK);
    box(t,TOP+1.73,rear-1.81,.81,.131,1.03,STONE);
    box(t,TOP+1.81,rear-1.81,.56,.065,.731,IRON);
  }
  for(let i=0;i<16;i++) slab(-W+1.52,-1.52,court+1+i*.481,court+1+(i+1)*.481,TOP+.153,i%2?'#a78d6d':'#a1896e');
}

// Suspended fire escapes start above the first storey. The view shows
// inclined iron ladders between the platforms, with no public stair to grade.
function escapes(g,light) {
  for(const [a,b] of [[-2.08,x(690)+1.87],[x(558)-1.82,x(366)+1.82],[x(240)-1.91,-W+2.05]]) {
    const t=(a+b)/2, w=Math.min(5.82,a-b-.08), l=t-w/2, r=t+w/2;
    for(let k=0;k<7;k++) {
      const y=BELT+.231+k*PITCH;
      g.box([t,y,-.652],[w,.128,1.306],IRON);
      if (light) {
        g.quad([l,y+.881,-1.31],[r,y+.881,-1.31],[r,y+.949,-1.31],[l,y+.949,-1.31],IRON);
      } else {
        g.rod([l,y+.942,-1.31],[r,y+.942,-1.31],.042,.042,IRON,5,false);
        for(let j=0;j<=14;j++) {
          const x=l+j*w/14;
          g.quad([x-.017,y,-1.315],[x+.017,y,-1.315],[x+.017,y+.932,-1.315],[x-.017,y+.932,-1.315],IRON);
        }
      }
      for(const p of [l,r]) {
        g.quad([p-.031,y-.46,-.08],[p+.031,y-.46,-.08],[p+.031,y+.94,-1.31],[p-.031,y+.94,-1.31],IRON);
      }
      if (k===6) continue;
      const at=(h,z,dx=0)=>[t+1.063-h*2.126+dx,y+h*PITCH,z];
      for (const f of light?[-1.087]:[-1.087,-.407]) {
        g.quad(at(0,f,-.072),at(0,f,.072),at(1,f,.072),at(1,f,-.072),IRON);
        if (!light) {
          const rail=(q,z)=>{const p=at(q,z);p[1]+=.897;return p;};
          g.rod(rail(0,f),rail(1,f),.035,.035,IRON,4,false);
        }
      }
      if (!light) {
        for (let j=1;j<12;j++) {
          const u=j/12;
          g.quad(at(u,-1.104,-.059),at(u,-1.104,.059),at(u,-.393,.059),at(u,-.393,-.059),IRON);
        }
      }
    }
  }
}

function entrances(g,light) {
  const box=(x,y,z,w,h,d,c)=>g.box([x,y,z],[w,h,d],c);
  // The Oglesby entrance opens at pavement level with a straight stone lintel.
  const side=elevation(g,[0,D/2+2.13],[0,D/2-2.13]);
  side.panel(2.13,0,4.26,BELT,0,GRANITE);
  side.panel(2.13,0,3.64,3.61,.02,SASH);
  side.ledge(3.56,.352,.449,BEDFORD);
  side.ledge(4.692,.245,.255,SILL);
  for (const s of BOTH) {
    box(.093,1.774,D/2+s*1.816,.496,3.548,.464,STONE);
    side.panel(2.13+s*.739,.614,1.257,1.901,.047,IRON,'#687078');
    side.panel(2.13+s*.739,2.72,1.257,.58,.047,IRON);
  }
  // The middle of the north face has a round-headed portal over four steps.
  box(ENTRY,BELT/2,0,2*WIDTH,BELT,.062,STONE);
  box(ENTRY,1.714,-.054,2.944,3.426,.07,SASH);
  const spring=3.039, radius=1.378;
  const arch=(k,r,d)=>[ENTRY+r*Math.cos(Math.PI*k/16),spring+r*Math.sin(Math.PI*k/16),-d];
  for(let k=0;k<16;k++) {
    g.tri([ENTRY,spring,-.113],arch(k,radius,.113),arch(k+1,radius,.113),'#3b4140');
    g.quad(arch(k,radius,.223),arch(k,radius+.347,.223),arch(k+1,radius+.347,.223),
      arch(k+1,radius,.223),k%2?BEDFORD:STONE);
    if (!light) {
      g.quad(arch(k,radius,.103),arch(k+1,radius,.103),arch(k+1,radius,.22),arch(k,radius,.22),GRANITE);
      if(k%2) g.rod([ENTRY,spring,-.135],arch(k,radius,.135),.029,.029,SASH,5,false);
    }
  }
  for(const s of BOTH) {
    const x=ENTRY+s*.673;
    box(x,2.158,-.107,1.18,1.44,.03,IRON);
    box(x,1.046,-.109,1.081,.447,.068,'#462f22');
    box(ENTRY+s*1.575,spring/2,-.119,.382,spring,.304,BEDFORD);
    box(ENTRY+s*1.567,spring,-.201,.478,.151,.252,SILL);
    if(!light) {
      box(ENTRY+s*.111,1.68,-.173,.055,.325,.12,'#b3873f');
      box(x,2.093,-.133,.069,1.441,.032,SASH);
    }
  }
  for(let i=0;i<steps.length;i++) {
    const [a,h]=steps[i],b=steps[i+1]?.[0]??FLIGHT;
    box(ENTRY,h/2,(a+b)/2-FLIGHT,2*WIDTH,h,b-a,STONE);
    if (!light) box(ENTRY,h-.034,a-FLIGHT,2*WIDTH,.069,.091,BEDFORD);
  }
  // Iron fence along the narrow sunken strip beside the 62nd Street walk.
  for(const [a,b] of [[-W,ENTRY-WIDTH],[ENTRY+WIDTH,0]]) {
    const count=Math.ceil((b-a)/2.45);
    box((a+b)/2,.11,-1.472,b-a,.225,.212,GRANITE);
    box((a+b)/2,1.154,-1.472,b-a,.061,.067,IRON);
    for(let j=0;j<=count;j++) {
      const v=a+j*(b-a)/count;
      box(v,.642,-1.472,.074,1.276,.076,IRON);
      if (!light) {
        g.rod([v,1.249,-1.472],[v,1.445,-1.472],.086,0,IRON,5,false);
        if (j<count) for(let i=1;i<8;i++) {
          const m=v+i*(b-a)/count/8;
          g.quad([m-.018,.21,-1.466],[m+.018,.21,-1.466],[m+.018,1.147,-1.466],[m-.018,1.147,-1.466],IRON);
        }
      }
    }
  }
  // Continue the street pavement around the corner, keeping the steps and
  // the return entrance connected. The relief is only the paving thickness.
  const span=(l,r,b,t,c)=>g.quad([l,.035,b],[r,.035,b],[r,.035,t],[l,.035,t],c);
  const n=light?20:44;
  for(let j=0;j<n;j++) {
    const c=j%3?'#bcb09a':'#b9ac96';
    span(-W+(W+2.37)*j/n,-W+(W+2.37)*(j+1)/n,-1.576,-4.01,c);
    span(-.01,2.37,-1.576+(D+1.576)*(j+1)/n,-1.576+(D+1.576)*j/n,c);
  }
  span(2.37,4.02,D/2+1.98,D/2-1.98,'#bbad94');
  for(const t of [1.24,8.63,18.74,D-1]) {
    const a=3.277;
    g.rod([a,.02,t],[a,2.86,t],.069,.042,IRON,6,false);
    g.rod([a,.01,t],[a,.616,t],.146,.102,IRON,6,false);
    g.rod([a,2.826,t],[a,3.229,t],.13,.204,'#eedfb6',6,false);
    g.rod([a,3.227,t],[a,3.434,t],.24,.028,IRON,6,false);
    if (!light) for (const u of BOTH) for(const v of BOTH) {
      g.rod([a+.086*u,2.819,t+.086*v],[a+.136*u,3.231,t+.136*v],.014,.014,IRON,4,false);
    }
  }
}

export function vendomeHotel(doc,ground,confidence,light,pieces,footprints,decks) {
  // Use the same Oglesby axis as the address readings two blocks south.
  const [e,n,u,v]=doc.batches.find(b=>b.id==='streets').rows.find(
    r=>r[4]==='oglesby_south' && Math.abs(r[1]+11615.83)<.1);
  const yaw=Math.atan2(u-e,n-v), c=Math.cos(yaw), s=Math.sin(yaw);
  const point=(a,b)=>[e+(a-9.67)*c+(b+9.41)*s,n+(a-9.67)*s-(b+9.41)*c];
  const [east,north]=point(0,0), y=ground(east,north);
  const record={id:'vendome_club_hotel_1893',label:'Vendome Club Hotel',confidence:'reconstructed',
    source_ids:['flinn_1893_official_guide','sanborn_1895_woodlawn_volume16','raymond_whitcomb_jackson_park_1893'],
    note:'The eight-storey Vendome stood at 62nd and Oglesby. Flinn’s 1893 guide describes refreshments on its roof garden. A March 1894 report describes the hotel as vacant since the fair. The footprint follows an 1895 insurance plan. The windows, colours, stairs and roof details are reconstructed.'};
  const footprint={id:record.id,top:y+TOP+1.86,pts:[point(0,-1.58),point(ENTRY+WIDTH,-1.58),
    point(ENTRY+WIDTH,-FLIGHT),point(ENTRY-WIDTH,-FLIGHT),point(ENTRY-WIDTH,-1.58),point(-W,-1.58),
    point(-W,D),point(0,D)]};
  exteriorStairs(decks,footprint,y,(x,z)=>point(ENTRY+x,z-FLIGHT),
    {left:-WIDTH,right:WIDTH,end:FLIGHT-.13,treads:steps});
  footprints.push(footprint);
  const near=sculpture(),far=sculpture(),rows=[];
  walls(near,light,false,rows);
  entrances(near,light);
  escapes(near,light);
  walls(far,true,true);
  const a=finish(near,rows), b=finish(far);
  const map=masonry();
  map.needsUpdate=true;
  const material=new THREE.MeshStandardMaterial({map,vertexColors:true,side:THREE.DoubleSide,roughness:.94});
  material.addEventListener('dispose',()=>map.dispose());
  confidence?.patch(material);
  const geometry=mergeGeometries([a,b]), mesh=new THREE.Mesh(geometry,material);
  mesh.name='context:fair:vendome_1893';
  mesh.receiveShadow=true;
  mesh.castShadow=!light;
  mesh.position.set(east,y,-north);
  mesh.rotation.y=yaw;
  pieces.push({mesh,owner:record});
  const split=a.index.count, tail=b.index.count;
  geometry.setDrawRange(0,split);
  return eye=>{
    const distant=mesh.position.distanceToSquared(eye)>(light?242:386)**2;
    geometry.setDrawRange(distant?split:0,distant?tail:split);
  };
}
