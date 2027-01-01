/** Lagoon traffic, July 1933. Guide pp. 53, 56, 124, 144, 184, 195, 207.
 * Berths and cruising tracks are estimates. See WATER-TRANSPORT.md.
 * Local x follows the berth, z runs out from the bank, y above water. */
import * as T from 'three';
import { signWriter } from './exhibition-signs-1933.js';
import { applyFairFinish } from './fair-materials-1933.js';
import { launchService } from './launch-service-1933.js';
import { reducedMotion } from './motion.js';
import { lagoonShore } from './shore-1933.js';

const level=-.589, cream=0xf2e6c5, red=0xb7462b, iron=0x453a31, brass=0xb7924e;
const wood=0x8b5a38, oak=0xbd9261, dark=0x202c30, white=0xf9f5e6, teal=0x206066;
const sides=[-1,1], rad=Math.PI/180;
const sites=[
  ['north','North Entrance',2111.7,-2304,90],
  ['federal','Federal Building',2304,-2741,285],
  ['science','Hall of Science',2092,-3000,72],
  ['enchanted','Enchanted Island',2341.5,-3340,270],
  ['venetian','Venetian Bridge, west end',2203,-3770,54],
  // The guide separately describes the landing below the red pylons.
  ['gate','Electrical Building Water Gate',2302,-3125.7,270],
];

export function lagoonBoats(ground,confidence,detail,flags) {
  const full=detail!=='light', pieces=[], decks=[], rails=[];
  const material=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide});
  const unit=new T.BoxGeometry().toNonIndexed();
  const pipe=new T.CylinderGeometry(.5,.5,1,full?8:5).toNonIndexed();
  const vec=a=>new T.Vector3(...a), up=vec([0,1,0]), tint=new T.Color(), v=new T.Vector3();
  let positions=[],colors=[];
  function put(p,c) {
    positions.push(...p);
    tint.set(c);
    colors.push(tint.r,tint.g,tint.b);
  }
  function face(a,b,c,d,color) {
    for(const p of [a,b,c,a,c,d])put(p,color);
  }
  const word=signWriter(0,{light:!full,vertex:([x,z],y,c)=>put([x,y,z],c)});
  function solid(g,x,y,z,w,h,d,c,q) {
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      v.fromBufferAttribute(p,i).set(v.x*w,v.y*h,v.z*d);
      if(q)v.applyQuaternion(q);
      put([v.x+x,v.y+y,v.z+z],c);
    }
  }
  const box=(...a)=>solid(unit,...a);
  function spar(a,b,w,c,round=false){
    const dir=vec(b).sub(vec(a)), mid=vec(a).lerp(vec(b),.5);
    solid(round?pipe:unit,...mid,w,dir.length(),w,c,new T.Quaternion().setFromUnitVectors(up,dir.normalize()));
  }
  function geometry(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    g.setAttribute('_confidence',new T.BufferAttribute(new Float32Array(positions.length/3).fill(.5),1));
    g.computeVertexNormals();
    applyFairFinish(g,material,'lagoon_landing_1933');
    positions=[]; colors=[];
    return g;
  }
  // T-4434: what was put down since `mark`, taken out into a geometry of its own about `o`.
  function apart(mark,o){
    const keep=[positions,colors];
    positions=positions.slice(mark).map((v,i)=>v-o[i%3]); colors=colors.slice(mark);
    keep[0].length=keep[1].length=mark;
    const g=geometry();
    [positions,colors]=keep;
    return g;
  }
  function place(id,label,note,e,n,a,g=geometry(),hulls=[]){
    const mesh=new T.Mesh(g,material);
    mesh.name='context:fair:'+id;
    mesh.position.set(e,level,-n);
    mesh.rotation.y=Math.PI-a;
    mesh.castShadow=mesh.receiveShadow=true;
    const record={id,label,note,confidence:'reconstructed',
      source_ids:['century_of_progress_1933_official_guide','sanborn_1933_century_progress']};
    if(id==='lagoon_landing_enchanted')record.source_ids.push('century_of_progress_1933_official_view_book');
    pieces.push({mesh,record,hulls});
    return mesh;
  }

  // Loft the waterline, flared sides and sheer together. The last
  // stations gather at the bow. A continuous rail follows the gunwale.
  const along=(a,b,t)=>a.map((v,i)=>v+t*(b[i]-v));
  // T-4772. Fair the small craft between their existing sections.
  // Use a monotone Hermite midpoint, keeping the old stations and the flat
  // boarding run. A zero slope at an extremum prevents any extra beam.
  function fairSections(rows,ferry){
    const out=[rows[0]];
    for(let i=1;i<rows.length;i++){
      const a=rows[i-1],b=rows[i];
      if(a[1]!==b[1] && (full || (!ferry && i===1) || i===4 || i===5)){
        const mid=[(a[0]+b[0])/2];
        for(const k of [1,2]){
          const slope=(p,q)=>(q[k]-p[k])/(q[0]-p[0]);
          const tangent=j=>{
            if(!j||j===rows.length-1)return slope(a,b);
            const l=slope(rows[j-1],rows[j]),r=slope(rows[j],rows[j+1]);
            return l*r>0 ? 2*l*r/(l+r) : 0;
          };
          mid.push((a[k]+b[k])/2+(b[0]-a[0])*(tangent(i-1)-tangent(i))/8);
        }
        out.push(mid);
      }
      out.push(b);
    }
    return out;
  }
  function hull(z,l,w,h,c,deck,profile='launch',stripe){
    const ferry=profile==='launch', ship=profile==='barque';
    const boards=ship?[deck]:ferry?[0xb38859,oak,0xc69c6c,oak,0xb38859,oak,0xc69c6c]:
      [wood,0x784d32,0x936544,wood,0x784d32];
    const stations=[[-1,profile==='gondola' ? .04 : .6,1.18],[-.79,.92,1.02],[-.48,1,1],[.39,1,1],[.7,.83,1.06],[.91,.37,1.21],[1,.026,1.34]];
    const rows=ship?stations:fairSections(stations,ferry);
    const pt=([x,r,t],s,low)=>[x*l*(low ? .93 : 1),low?-.24:t*h,z+s*r*w*(low ? .73 : 1)];
    for(let i=1;i<rows.length;i++){
      const a=rows[i-1], b=rows[i];
      const p=pt(a,-1),q=pt(a,1),r=pt(b,1),u=pt(b,-1);
      // Lay the planks into the loft itself. They narrow towards the
      // stem and share the walking surface, with no overlays to shimmer.
      for(let j=0;j<boards.length;j++){
        const t=j/boards.length, v=(j+1)/boards.length;
        face(along(p,q,t),along(p,q,v),along(u,r,v),along(u,r,t),boards[j]);
      }
      for(const s of sides){
        const left=pt(a,s),right=pt(b,s), l0=pt(a,s,1), r0=pt(b,s,1);
        if(ship)face(left,right,r0,l0,c);
        else{
          // The stripe turns with the flare, including the pointed bow.
          const a=along(left,l0,.09),b=along(right,r0,.09);
          const d=along(left,l0,.15),e=along(right,r0,.15);
          face(left,right,b,a,c);
          face(a,b,e,d,stripe);
          // A darker boot topping sits just above the waterline.
          const boot=(p,q)=>along(p,q,(p[1]-.083)/(p[1]+.24));
          const f=boot(left,l0),g=boot(right,r0);
          face(d,e,g,f,c);
          face(f,g,r0,l0,ferry?0x203944:0x131b20);
        }
        if(ship)spar(left,right,.065*h+.025,wood);
        else{
          // A fitted cap in place of separate box spars. The joins follow
          // the curve without square ends poking out or gaps between them.
          const half=(.065*h+.025)/2;
          const edge=(p,side,rise)=>[p[0],p[1]+half*rise,p[2]+s*side*Math.min(half,.8*Math.abs(p[2]-z))];
          const band=(u,v,r,t,color)=>face(edge(left,u,v),edge(right,u,v),
            edge(right,r,t),edge(left,r,t),color);
          band(0,0,-1,1,wood);
          band(-1,1,1,1,oak);
          band(1,1,0,0,wood);
          if(i===1||i===rows.length-1){
            const p=i===1?left:right;
            for(const corner of [p,edge(p,-1,1),edge(p,1,1)])put(corner,wood);
          }
        }
        if(profile==='barque'){
          // The barque's sheer rises at both ends. Carry the bright
          // rail and hull rubbing strip round the bow with the deck.
          const rail=p=>[p[0],p[1]+.88,p[2]];
          const strip=(p,q)=>p.map((x,k)=>.83*x+.17*q[k]);
          spar(strip(left,l0),strip(right,r0),.124,oak);
          if(s<0&&left[0]<-3.25&&right[0]>-.75){
            // Open a gate the width of the central visitor gangway.
            for(const [p,x] of [[left,-3.25],[right,-.75]]){
              const pivot=[x,h,-w];
              spar(rail(p),rail(pivot),.081,cream);
              spar(pivot,rail(pivot),.093,cream);
            }
          }else spar(rail(left),rail(right),.081,cream);
          spar(left,rail(left),.093,cream);
          if(i===rows.length-1)spar(right,rail(right),.093,cream);
        }
      }
    }
    for(const a of [rows[0],rows.at(-1)])face(pt(a,-1),pt(a,1),pt(a,1,1),pt(a,-1,1),c);
  }
  function launch(z,c,covered,moored=false){
    // The low striped awnings on the through boats fit beneath Science
    // Bridge. Give the fixed Water Gate transfer deck standing headroom.
    const drop=moored ? 0 : .64;
    const length=11.4,width=2.68,height=.6;
    let wheel=null;
    hull(z,length/2,width/2,height,covered?c:cream,oak,'launch',covered?cream:c);
    // Engine access cover on the after deck, clear of the boarding aisle.
    box(-3.84,.657,z,1.74,.112,1.08,wood);
    box(-3.84,.717,z,1.58,.025,.95,oak);
    if(full)for(const s of sides){
      box(-3.84+s*.54,.737,z,.079,.019,.99,brass);
      for(let j=1;j<=3;j++){
        const x=-3.84+s*j*.122;
        face([x,.731,z-.32],[x+.038,.731,z-.32],[x+.038,.731,z+.32],[x,.731,z+.32],iron);
      }
    }
    for(const s of sides){
      for(const t of sides){
        // Leave the central boarding aisle open. Tuck the last seat
        // under the canopy post where the bow begins to narrow.
        // Two trestles instead of the solid block below each seat.
        // Their ends are buried in the deck and seat. Inset the outside
        // one so its foot stays on the planks as the bow narrows.
        for(const x of [1.38,3.53]){
          const post=(dx,dz,top)=>[s*x+dx*.054,top ? .81 : .59,z+t*.86+dz*(top ? .18 : .13)];
          for(const side of sides){
            face(post(side,-1,0),post(side,1,0),post(side,1,1),post(side,-1,1),wood);
            face(post(-1,side,0),post(1,side,0),post(1,side,1),post(-1,side,1),wood);
          }
        }
        box(s*2.45,.85,z+t*.86,2.7,.1,.46,oak);
        box(s*2.45,1.07,z+t*1.06,2.7,.43,.083,c);
        if(full)box(s*2.45,1.29,z+t*1.06,2.74,.065,.098,wood);
      }
      if(!covered)continue;
      for(const x of [-3.75,-1.32,1.32,3.75]){
        spar([x,.57,z+s*1.07],[x,2.74-drop,z+s*1.07],.058,brass,full);
        spar([x,2.70-drop,z+s*1.3],[x,2.89-drop,z],.06,wood);
      }
      // Estimated canvas awning, with a free edge below the frame.
      for(let i=0;i<11;i++){
        // Two hoods over the seats leave standing room over the aisle.
        if(!moored&&i>=4&&i<=6)continue;
        const x=i*.8-4.4, edge=z+s*1.3, cloth=i%2?cream:c;
        face([x,2.92-drop,z],[x,2.73-drop,edge],[x+.8,2.73-drop,edge],[x+.8,2.92-drop,z],cloth);
        const hem=[[0,2.59],[.19,2.51],[.4,2.48],[.61,2.51],[.8,2.59]];
        const step=full?1:4;
        for(let j=step;j<hem.length;j+=step){
          const [a,b]=hem[j-step], [u,v]=hem[j];
          face([x+a,2.73-drop,edge],[x+u,2.73-drop,edge],[x+u,v-drop,edge],[x+a,b-drop,edge],cloth);
        }
      }
    }
    box(3.75,1.02,z,.74,.81,1.19,wood);
    const screen=covered ? .5 : .27;
    // Leave the clear portion of the windscreen open. An opaque blue
    // sheet here hid the view ahead from the low passenger eye.
    box(4,1.42+screen,z,.08,.055,1.23,brass);
    for(const s of sides){
      box(4,1.42+screen/2,z+s*.6,.084,screen,.04,brass);
      face([4,1.42,z+s*.58],[4,1.42,z+s*.48],
        [4,1.42+screen,z+s*.54],[4,1.42+screen,z+s*.58],0x456271);
    }
    if(full){
      // A small circular dial alongside the wheel, a facing and pointer.
      const dial=(i,r,x)=>[x,1.22+r*Math.sin(i*Math.PI/6),z+.395+r*Math.cos(i*Math.PI/6)];
      for(let i=0;i<12;i++){
        face(dial(i,.114,3.375),dial(i+1,.114,3.375),
          dial(i+1,.093,3.375),dial(i,.093,3.375),brass);
        for(const p of [dial(i,.093,3.375),dial(i+1,.093,3.375),dial(i,0,3.375)])put(p,cream);
      }
      box(3.145,1.22,z,.072,.084,.084,brass);
      for(const p of [dial(0,.012,3.372),dial(6,.012,3.372),dial(4,.085,3.372)])put(p,iron);
      for(const s of sides)for(const t of sides)for(const r of sides){
        const seam=(x,d)=>[s*2.45+x, .902, z+t*.86+r*.079+d];
        face(seam(-1.34,0),seam(1.34,0),seam(1.34,.009),seam(-1.34,.009),wood);
      }
      // Wheel and shaft against the after face of the helm.
      spar([3.16,1.22,z],[3.4,1.22,z],.056,brass);
      // T-4434: the rim and spokes are their own mesh, turned on the shaft by the pilot (boat-crew.js).
      const mark=positions.length;
      const rim=i=>[3.16,1.22+.2*Math.sin(i*Math.PI/6),z+.2*Math.cos(i*Math.PI/6)];
      for(let i=0;i<12;i++){
        spar(rim(i),rim(i+1),.039,dark);
        if(i%3===0)spar([3.16,1.22,z],rim(i),.029,brass);
      }
      wheel={at:[3.16,1.22,z],geometry:apart(mark,[3.16,1.22,z])};
    }
    if(covered)for(const x of [-3,3])for(const s of sides){
      solid(pipe,x,.39,z+s*1.38,.22,.56,.22,cream);
      spar([x,.65,z+s*1.38],[x,.87,z+s*1.06],.037,iron);
    }
    return {z,length,width,height,canopy:covered?2.92-drop:0,wheel};
  }
  function gondola(z){
    hull(z,5.3,.73,.4,dark,wood,'gondola',brass);
    spar([-5.2,.47,z],[-5.45,1.18,z],.1,dark);
    for(const s of sides){
      box(s*1.62,.67,z,.52,.26,1.17,red);
      box(s*1.87,.84,z,.1,.84,1.18,dark);
      box(s*1.79,1.006,z,.08,.425,1.08,0x8a3020);
      // Padded back, divided by narrow welts, with a curved top rail.
      for(let j=-2;j<=2;j++){
        const u=z+j*.18;
        face([s*1.747,.8,u-.007],[s*1.747,.8,u+.007],
          [s*1.747,1.21,u+.007],[s*1.747,1.21,u-.007],red);
      }
      const crest=j=>[s*1.87,1.26+.088*Math.cos(j*Math.PI/4),z+j*.304];
      for(let j=-2;j<2;j++){
        const a=crest(j),b=crest(j+1);
        face(a,b,[b[0],1.23,b[2]],[a[0],1.23,a[2]],dark);
        spar(a,b,.045,brass);
      }
    }
    // The oar pivots in this fork at the quarter, beyond the seats.
    // T-4425: a gondola's fork (forcola) stands about half a metre off
    // her deck, so the man at the oar works it at his waist.
    spar([-2.81,.39,z+.71],[-2.81,.9,z+.71],.09,wood);
    for(const s of sides)spar([-2.81,.81,z+.71],[-2.81+s*.125,1.03,z+.71],.05,wood);

    // The ferro sweeps back over the stem. Root each of its six teeth
    // in the curved blade so the comb stays connected from either side.
    const silver=0x9aaeb2, stem=y=>5.23+.26*(y-.48);
    const blade=[[.48,5.17,5.29],[1.13,stem(1.13)-.06,stem(1.13)+.06],
      [1.19,5.26,5.47],[1.32,5.1,5.46],[1.37,5.04,5.33],[1.39,5.18,5.25]];
    for(let j=1;j<blade.length;j++){
      const [y,l,r]=blade[j-1],[h,a,b]=blade[j];
      for(const side of sides){
        const u=z+side*.036;
        face([l,y,u],[r,y,u],[b,h,u],[a,h,u],silver);
        const x=side<0?l:r,v=side<0?a:b;
        face([x,y,z-.036],[x,y,z+.036],[v,h,z+.036],[v,h,z-.036],0x667779);
      }
    }
    const [y,l,r]=blade.at(-1);
    face([l,y,z-.036],[r,y,z-.036],[r,y,z+.036],[l,y,z+.036],silver);
    for(let i=0;i<6;i++){
      const y=.675+i*.08;
      box(stem(y)+.129,y,z,.245,.035,.052,silver);
    }
    box(stem(1.075)-.114,1.075,z,.223,.035,.052,silver);
    return {z,length:10.6,width:1.46,height:.4,canopy:0};
  }
  // T-4917. Fit the boards and their darker joints edge to edge on the
  // walking surface. The light gangways spend only one quad per board.
  function planks(start,end,count,gap,seed,strip){
    const tones=[0xb78859,0xd0aa7b,0xaa7e52,0xc59b6c,0xb68c5e,0xa97d54,oak];
    let edge=start;
    for(let i=0;i<count;i++){
      const cut=start+(end-start)*(i+1)/count;
      const stop=i===count-1?end:cut-gap/2;
      strip(edge,stop,tones[(seed+5*i+Math.floor(i/3))%tones.length]);
      if(gap && i<count-1)strip(stop,cut+gap/2,0x674832);
      edge=cut+gap/2;
    }
  }
  function access(id,e,n,a,x0=0,start=-8,end=6.4,low=.58,sign=1){
    const co=Math.cos(a), si=Math.sin(a);
    const point=(x,z)=>[e-sign*x*co+z*si,n+sign*x*si+z*co];
    const ring=(x,u,z,w)=>[point(x,z),point(u,z),point(u,w),point(x,w)];
    const floor=(pts,h,heightAt)=>decks.push({id:id+':'+decks.length,kind:heightAt?'gangway':'float',noFall:true,pts,y:level+h,heightAt});
    function guard(x,u,z,w,h=1.6){
      rails.push({id:id+':rail:'+rails.length,pts:ring(x,u,z,w),top:level+h});
    }
    // Reconstructed Water Gate lower apron, 3 m above water less 2.24 m.
    const top=id==='lagoon_gate' ? .77 : Math.max(...sides.map(s=>ground(...point(x0+s*1.25,start))))-level+.105;
    const grade=z=>top+(low-top)*(z-start)/(end-start);
    floor(ring(x0-1.25,x0+1.25,start,end),top,(x,y)=>level+grade((x-e)*si+(y-n)*co));
    const tread=(x,z)=>[x0+x,grade(z),z];
    planks(start,end,full?60:24,full?.012:0,Math.abs(Math.round(e)),(b,d,c)=>{
      face(tread(-1.25,b),tread(-1.25,d),tread(1.25,d),tread(1.25,b),c);
    });
    // Keep the whole end beam under the tread on steep approaches.
    for(const z of [start,end])box(x0,Math.min(grade(z-.07),grade(z+.07))-.11,z,2.45,.21,.14,wood);
    for(const s of sides){
      const x=x0+s*1.2;
      guard(x-.06,x+.06,start,end,top+1);
      for(const h of [-.08,.54,1])spar([x,top+h,start],[x,low+h,end],.086,h<0?wood:cream);
      const steps=Math.ceil((end-start)/2.4);
      for(let j=0;j<=steps;j++){
        const z=start+j*(end-start)/steps;
        box(x,grade(z)+.47,z,.115,1.19,.115,cream);
        if(full){
          box(x,grade(z)+.055,z,.148,.13,.147,iron);
          box(x,grade(z)+1.07,z,.143,.04,.144,wood);
        }
        if(j>0){
          const b=z-(end-start)/steps;
          spar([x,grade(b)-.13,b],[x,grade(z)-.13,z],.168,wood);
          if(id==='lagoon_byrd_1933'){
            // The truss below the handrail is visible in the guide, p. 124.
            spar([x,grade(b)+.09,b],[x,grade(z)+.91,z],.065,cream);
            spar([x,grade(b)+.91,b],[x,grade(z)+.09,z],.065,cream);
          }
        }
      }
    }
    return {ring,guard,floor,point};
  }

  // T-4685. The Official View Book, scan n54, depicts a low striped
  // shelter on the Enchanted Island float. Keep the estimated framing
  // on the existing rail and bollard lines and leave the aisle open.
  function islandShade(guard){
    const width=14.4, edge=2.99, ridge=3.43, center=8.4;
    for(const side of sides){
      const z=center+side*2.16;
      for(let j=0;j<28;j++){
        const x=width*(j/28-.5), b=x+width/28, color=j%2?red:cream;
        face([x,ridge,center],[b,ridge,center],[b,edge,z],[x,edge,z],color);
        face([x,edge,z],[b,edge,z],[b,edge-.14,z],[x,edge-.14,z],color);
      }
      const post=center+side*1.67;
      box(0,edge+.05,post,width,.09,.08,teal);
      for(const x of [-6.66,-1.29,1.29,6.66]){
        box(x,1.81,post,.085,2.46,.085,teal);
        if(side>0)guard(x-.044,x+.044,post-.044,post+.044,edge+.05);
        spar([x,edge-.042,z],[x,ridge-.042,center],.084,teal);
      }
      // A red fascia along the outer edge, broken at the boarding brow.
      box(4*side,.33,10.409,6.28,.44,.025,red);
    }
    box(0,ridge-.04,center,width,.08,.08,teal);
    box(0,3.91,center,.048,1.08,.048,wood);
    put([0,4.42,center],red);
    put([.98,4.19,center+.12],red);
    put([0,4.04,center],red);
  }

  function boardingBoard(gate,name){
    // Guide p. 195 quotes 15 cents per stop. The Water Gate appears
    // separately on p. 53 and is not named in that five-stop tariff.
    // Wording, sign shape, position and the evening lamps are estimates.
    for(const x of [-3.84,-1.76])box(x,1.67,6.72,.089,2.2,.091,teal);
    box(-2.8,2.2,6.72,2.48,1.04,.096,teal);
    box(-2.8,2.72,6.72,2.57,.055,.136,cream);
    box(-2.8,1.68,6.72,2.57,.055,.136,cream);
    const front={xy:(u,d)=>[-2.8-u,6.67-d]};
    const paint={inlay:true,depth:.008,gap:.056,width:1.78};
    word(front,gate?'BOATS':'SHUTTLE',-.89,2.21,.344,cream,paint);
    const glyphs={
      '5':[[[.78,.95],[.15,.95],[.11,.54],[.43,.63],[.64,.59],[.79,.43],[.77,.21],[.6,.06],[.31,.03],[.1,.16]]],
      '¢':[[[.75,.75],[.51,.85],[.26,.79],[.12,.59],[.12,.38],[.26,.2],[.51,.14],[.75,.25]],[[.53,1],[.38,0]]],
    };
    word(front,gate?'GONDOLAS':'15¢ PER STOP',-1.07,1.84,.22,white,
      {...paint,width:2.14,gap:.036,space:.094,glyphs});
    if(gate)return;
    // Read the landing name from an arriving launch. The two faces
    // share the same board. No sign projects into the queue.
    const back={xy:(u,d)=>[-2.8+u,6.77+d]};
    const rows=name==='Hall of Science'?['HALL OF','SCIENCE']:
      name==='Venetian Bridge, west end'?['VENETIAN','BRIDGE WEST']:name.toUpperCase().split(' ');
    rows.forEach((line,i)=>{
      const width=Math.min(2.16,line.length*.305);
      word(back,line,-width/2,2.26-i*.44,.30,cream,{...paint,width,gap:.046,space:.11});
    });
  }

  const boats=[];
  // The wake shortens at low speed and disappears at the float. Scale
  // about the transom instead of letting it run back under the seats.
  // T-4842. Replace the two rigid strips with broken crests and a
  // little airborne spray, sharing the same 24 triangles and material
  // across all eight launches. All distances are in transom coordinates.
  const drops=[];
  // A tilted, outward-facing triangle. Vary its scale, retaining the
  // normal computed once for the shared, finished material.
  const glint=[[1,-.6,.6],[-1,-.6,.6],[-.56,.6,-.6]];
  for(const s of sides){
    const edge=(x,w)=>[-x,.042,s*(1.13+x*.205+w)];
    for(let i=0;i<4;i++){
      const x=i*2.36, span=2.2-.18*i, width=.24-.032*i;
      face(edge(x,0),edge(x+.32,width),edge(x+span,.06),edge(x+span-.44,-.06),i%2?0x8cb2ad:0xc6d6c7);
    }
    for(let i=0;i<4;i++){
      const t=i*1.72+s*.63;
      drops.push({start:positions.length/3, s, phase:t, flight:.41+.08*Math.sin(t), drift:1.3+.36*Math.cos(t)});
      for(const [x,y,z] of glint)put([x,y,s*z],0xe2ecea);
    }
  }
  const foam=geometry(), spray=foam.attributes.position;
  spray.setUsage(T.DynamicDrawUsage);
  let seconds=0;
  function wash(dt){
    seconds+=dt;
    // The lamp paths share the spray clock. Rendering a held photograph
    // or an extra view must not advance the waves.
    shore.streaks.material.uniforms.uShimmer.value=(seconds*.9)%(Math.PI*200);
    for(const {start,s,phase,flight,drift} of drops){
      // A droplet falls back on the surface under gravity. Taper
      // each glint to a point on release and re-entry.
      const u=(seconds/flight+phase+1)%1, t=u*flight;
      const x=-t*3.9, y=.032+4.905*t*(flight-t), z=s*(1.02+drift*t);
      const r=.4*u*(1-u);
      for(let i=0;i<3;i++){
        const [dx,dy,dz]=glint[i];
        spray.setXYZ(start+i,x+r*dx,y+r*dy,z+s*r*dz);
      }
    }
    spray.needsUpdate=true;
    // Both the pilot and the timetable already scale x by way on.
    for(const b of boats)if(b.wake)b.wake.scale.y=Math.max(.14,b.wake.scale.x);
  }
  function vessel(id,name,mesh,hull,gate=false){
    const car={id,name,
      word:gate?'gondola':'launch',seated:true,halfWidth:hull.width/2,
      y:level+hull.height,height:hull.canopy||(gate?1.12:1.72),
      body:{length:hull.length,y:level+hull.height}};
    if(gate)return {mesh,car};
    const wake=new T.Mesh(foam,material);
    wake.position.x=-5.65;
    mesh.add(wake);
    // T-4434: her wheel, turned about its shaft (x) as she turns.
    let wheel=null;
    if(hull.wheel){
      wheel=new T.Mesh(hull.wheel.geometry,material);
      wheel.name=id+':wheel';
      wheel.position.set(...hull.wheel.at);
      mesh.add(wheel);
    }
    return {mesh,car,wake,wheel};
  }
  for(const [i,[key,name,e,n,deg]] of sites.entries()){
    const gate=key==='gate', id=gate?'lagoon_gate':'lagoon_landing_'+key, a=deg*rad;
    const {ring,guard,floor,point}=access(id,e,n,a,0,gate?-.04:-8);
    for(const s of sides){
      for(const z of [6.74,10.1]){
        solid(pipe,7*s,.37,z,.29,2.34,.29,wood);
        solid(pipe,7*s,1.47,z,.31,.21,.31,cream);
        solid(pipe,5*s,.74,z,.18,.34,.18,iron);
        solid(pipe,5*s,.91,z,.28,.07,.28,iron);
      }
      // Coil and cleat stay on the float when a shuttle leaves.
      box(4.6*s,.72,10.19,.24,.17,.114,brass);
      spar([5*s,.91,10.1],[4.6*s,.79,10.19],.042,iron);
      // Bed the toe board into the float while keeping its top at .78.
      box(s*7.03,.67,8.4,.12,.22,3.96,cream);
      guard(s*7.03-.09,s*7.03+.09,6.4,10.4);
      box(7*s,1.39,8.4,.082,.086,3.48,cream);
      box(4.12*s,1.39,6.73,5.7,.086,.082,cream);
      for(const x of [1.29,4.12])box(x*s,.98,6.73,.086,.86,.089,cream);
      box(s*7,1.64,6.74,.29,.15,.29,iron);
      solid(pipe,s*7,1.83,6.74,.274,.28,.274,0xf7edd2);
      solid(pipe,s*7,2,6.74,.36,.072,.36,iron);
      guard(s*4.12-2.84,s*4.12+2.84,6.67,6.79);
      guard(s*2.8-1.8,s*2.8+1.8,10.4,13.4);
      for(const z of [6.63,10.21])guard(s*7-.22,s*7+.22,z-.28,z+.28);
    }
    boardingBoard(gate,name);
    if(key==='enchanted')islandShade(guard);
    // A locker for the mooring gear against the shoreward rail.
    box(-3,.92,7.14,2.13,.68,.74,teal);
    box(-3,1.26,7.14,2.21,.09,.8,cream);
    box(-3,1.12,7.53,.29,.09,.07,brass);
    guard(-4.08,-1.92,6.75,7.55);
    // The boards form the lid. A second surface just below them used
    // to break through at a distance. Return the four sides to the lid.
    const base=[[-7.2,-.136,10.4],[7.2,-.136,10.4],[7.2,-.136,6.4],[-7.2,-.136,6.4]];
    face(...base.slice().reverse(),wood);
    for(const [j,p] of base.entries()){
      const q=base[(j+1)%4];
      face(p,q,[q[0],.58,q[2]],[p[0],.58,p[2]],wood);
    }
    planks(-7.2,7.2,full?48:24,.008,i,(x,b,c)=>{
      face([x,.58,6.4],[x,.58,10.4],[b,.58,10.4],[b,.58,6.4],c);
    });
    floor(ring(-7.2,7.2,6.4,10.4),.58);
    // The upper boarding point remains part of the float while a
    // shuttle is away. A short distance above the boards, the brow
    // crosses the joint at its root.
    box(0,.64,10.83,1.72,.115,1.1,oak);
    floor(ring(-.86,.86,10.28,11.38),.6975);
    floor(ring(-1,1,11.3,13.42),.6);
    guard(-1,1,13.37,13.49);
    const hulls=[];
    if(gate){
      // The Water Gate has both motorboats and gondolas. Keep the
      // walkable launch tied up as the transfer point for the skiff.
      hulls.push(launch(12.11,red,true,true));
      box(0,.56,13.88,1.74,.12,1,oak);
    } else {
      box(0,.24,11.9,2,.72,3.04,wood);
      for(const sign of sides){
        box(sign*.99,.78,11.9,.06,.36,3.04,cream);
        box(sign*.99,.98,11.9,.09,.05,3.04,brass);
        for(const z of [10.44,13.36])box(sign*.99,1.23,z,.068,.52,.068,teal);
        box(sign*.99,1.51,11.9,.084,.067,3.04,cream);
      }
    }
    place(id,gate ? name : name+' boat landing',gate ?
      'The guide describes motor launches and gondolas at the red pylons. The craft, sign and berth are estimates.' :
      'The shuttle cost 15 cents per stop. Separate round trips cost 35 cents in the afternoon and 50 cents in the evening. Children paid 15 and 25 cents respectively. '+
      (key==='enchanted'?'The View Book illustrates a striped shelter. Its size and July 1 presence are uncertain. ':'')+
      'The sign, berth and boarding float are estimates.',
      e,n,a,geometry(),hulls);

    const [east,north]=point(0,15.22), [footE,footN]=point(0,12.48);
    const stop={id,name,e:footE,n:footN,y:level+.6};
    // Guide p. 56 shows the light open type.
    // The precise mix and the assignment to particular berths are unknown.
    const open=key==='federal'||key==='enchanted';
    const hull=gate ? gondola(0) : launch(0,[teal,red,0x274c67,0xb66928,teal][i],!open);
    const carId='lagoon_shuttle_'+key;
    const title=gate ? 'Water Gate gondola' :
      (open?'Open lagoon launch':'Covered lagoon launch');
    const mesh=place(carId,title,gate ?
      'Gondola hire cost $2 per person per hour, with a 50-cent minimum. The short circuit illustrates a trip from the red pylons.' :
      'The official guide lists five shuttle landings at 15 cents per stop. The mix of open and covered boats, their routes and departure times are estimates. The model passes through an inferred opening beneath Science Bridge.',
      east,north,a,geometry(),[hull]);
    const boat={key,stop,e:east,n:north,yaw:Math.PI-a,...vessel(carId,title,mesh,hull,gate)};
    if(gate){
      // Keep the shaft centred on the fork pivot. The flared blade
      // dips on the power stroke and clears the surface on recovery.
      // T-4425: from the raised fork the shaft falls more steeply (boat-crew.js OAR_1933).
      const blade=(t,w)=>[1.41*t+.77*w,-.9*t,1.69*t-.64*w];
      spar(blade(-.57,0),blade(.88,0),.06,oak);
      spar(blade(-.57,0),blade(-.43,0),.068,wood);
      for(const [a,b,u,v] of [[.86,.96,.03,.105],[.96,1.084,.105,.081]]){
        face(blade(a,-u),blade(a,u),blade(b,v),blade(b,-v),wood);
        spar(blade(a,0),blade(b,0),.026,oak);
      }
      boat.oar=new T.Mesh(geometry(),material);
      boat.oar.position.set(-2.81,.9,.71);
      mesh.add(boat.oar);
    }
    boats.push(boat);
  }

  // Guide p. 124. Three masts with bare yards, stays, a raised stern
  // house and a long bowsprit. Sanborn 2 places the bow towards Havoline.
  const byrd='lagoon_byrd_1933', ship=[2113.51,-3641.56,61.743*rad];
  const gangway=access(byrd,...ship,-2,-27.2,-4.28,2.82,-1);
  gangway.floor(gangway.ring(-5,1,-4.72,3),2.68);
  gangway.guard(-5,1,2.94,3.04,3.95);
  hull(0,23.25,4.72,2.68,cream,oak,'barque');
  box(-14,3.93,0,9,2.45,6,white);
  box(-14,5.18,0,9.4,.22,6.5,wood);
  box(5,3.38,0,7,1.45,4.6,cream);
  for(const s of sides){
    for(let i=0;i<7;i++){
      const x=-17.77+i*1.25;
      box(x,4.18,s*3,.79,.82,.07,0x26405a);
      if(full){
        box(x,3.76,s*3.05,.94,.07,.155,wood);
        box(x,4.18,s*3.045,.06,.82,.07,cream);
      }
    }
    for(const x of [-17,-12,-6,4,10,15])spar([x,2.68,s*3],[x,3.73,s*3],.11,cream);
    const x=-2+s*3;
    gangway.guard(x-.05,x+.05,-4.66,3,3.95);
    spar([x,3.73,-4.66],[x,3.73,3],.08,cream);
    for(const z of [-4.66,-1,3])box(x,3.2,z,.11,1.14,.11,cream);
    spar([x,3.73,-4.66],[-2+s*1.25,3.73,-4.66],.08,cream);
    gangway.guard(x-s*.84-.87,x-s*.84+.87,-4.72,-4.6,3.95);
    const ends=s<0?[[-17,-5],[1,15]]:[[-17,15]];
    for(const [a,b] of ends)spar([a,3.73,s*3],[b,3.73,s*3],.09,wood);
  }
  spar([-13,8,0],[-19,11,0],.145,wood);
  flags?.fly(gangway.point(-19,0),level+11,2.48,1.32,white,{sheet:1});
  spar([15.7,2.82,0],[33,7.4,0],.39,wood);
  spar([21.8,2,0],[32.8,7.29,0],.071,iron);
  spar([20.2,3.12,0],[28,6.06,0],.18,wood);
  spar([22.61,3.37,0],[22.61,4.68,0],.24,wood);
  for(const [x,h] of [[-13,21],[2,29],[11,31]]){
    spar([x,2.5,0],[x,h,0],.36,wood,true);
    // On the side view the low platforms project below the paired
    // topsail yards. The main shrouds land ahead of the visitor deck.
    const spread=x<0 ? 1.34 : 1.86, lower=2.68, top=x<0 ? 11.3 : 2.68+(h-2.68)*.36;
    const offset=x===2 ? 1.08 : 0;
    box(x,top,0,1.38,.16,2.13,wood);
    for(const s of sides){
      const line=(k,t)=>[x+(offset+spread*k)*(1-t),lower+t*(top-lower),s*(3.53-2.79*t)];
      for(const k of full?[-1,0,1]:sides){
        spar(line(k,0),line(k,1),.053,dark);
      }
      if(full)for(let j=1;j<18;j++){
        const u=j/19;
        spar(line(-1,u),line(1,u),.035,dark);
      }
      spar(line(0,1),[x,h*.78,0],.046,dark);
    }
    // Guide plate, p. 124. Attach small signal flags to the after stays.
    const foot=x<0?-20:x-8.2;
    spar([foot,lower,0],[x,h,0],.038,dark);
    for(let j=1;j<=5;j++){
      const u=j/6;
      flags?.fly(gangway.point(foot+u*(x-foot),0),level+lower+(h-lower)*u,1,.61,[red,teal,cream,brass][j%4]);
    }
    if(x>=0){
      // Scale the visible levels by the height from deck to masthead.
      // The photograph shows two closely spaced yards in mid-rig.
      for(const [k,w] of [[.29,8.15],[.43,6.65],[.47,6.49],[.73,5.18],[1,1.13]]){
        const y=2.68+(h-2.68)*k;
        spar([x,y,-w],[x,y,w],k===1 ? .1 : .21,wood,true);
        if(full&&k<1)for(const s of sides)spar([x,y,s*w*.93],[x,y+3,0],.038,dark);
      }
    }
  }
  for(const [a,b] of [[[-13,21,0],[2,29,0]],[[2,29,0],[11,31,0]],[[11,31,0],[33,7.4,0]],[[11,21,0],[32,7.1,0]]])spar(a,b,.043,iron);
  for(const x of [-14,14]){
    spar([x,2.8,-4],[x,.66,-10],.095,iron);
    solid(pipe,x,.03,-10,.62,2.3,.62,wood);
  }
  place(byrd,'City of New York','Admiral Byrd’s Antarctic ship was exhibited on the west shore of the South Lagoon near the Venetian Bridge. The 1933 guide lists admission at 25 cents. The precise mooring and rig are inferred.',...ship).scale.x=-1;

  // The small launch in the Electrical Building view (guide p. 56)
  // has exposed seating, light sides and a low twin wake.
  // T-4436: three of the guide's open launches work the round trip, not two.
  // The fleet size is unknown; the count is illustrative.
  const cruising=launch(0,teal,false), moving=geometry();
  for(let i=0;i<3;i++){
    const id='lagoon_launch_'+i, name='Lagoon excursion launch';
    const mesh=place(id,name,
      'The guide describes round trips through both lagoons in the afternoon and evening. In the model these launches also call at the five shuttle stops. The timetable is illustrative.',
      0,0,0,moving,[cruising]);
    boats.push(vessel(id,name,mesh,cruising));
  }
  // T-4575 (round-7 audit: "the lagoon is nearly empty"): five of the hired gondolas (guide
  // p. 195: $2 a person an hour) out on the water, three in the South Lagoon and two in the
  // north, each on a closed round between the launches' lines (launch-service-1933.js
  // gondolaRounds). How many gondolas the fair had is not recorded; the number and the
  // rounds are illustrative (L-1933-lagoon-gondolas-4575).
  const first=boats.find(b=>b.car.word==='gondola');
  if(first){
    const skiff=gondola(0), rowed=geometry();
    for(const [i,key] of ['south','south','south','north','north'].entries()){
      const id='lagoon_gondola_'+i, name='Hired gondola';
      const mesh=place(id,name,
        'Gondola hire cost $2 per person per hour, with a 50-cent minimum for 15 minutes. This boat is out on a round of the lagoon. The number of gondolas and their rounds are illustrative.',
        0,0,0,rowed,[skiff]);
      const boat={round:key,...vessel(id,name,mesh,skiff,true)};
      boat.oar=new T.Mesh(first.oar.geometry,material);
      boat.oar.position.copy(first.oar.position);
      mesh.add(boat.oar);
      boats.push(boat);
    }
  }
  unit.dispose(); pipe.dispose();
  confidence?.patch(material);
  // T-4598: the lagoon's banks (the island's low wall, the mainland's fringe of tall grass) and
  // the lamps' streaks on its water, drawn by shore-1933.js along the terrain's own waterline.
  // The landings' corner lamps (above, 1.83 m over the water at x ±7, z 6.74) lie on it too.
  const lamps=sites.flatMap(([, ,e,n,deg])=>sides.map(s=>{
    const co=Math.cos(deg*rad), si=Math.sin(deg*rad);
    return {e:e-7*s*co+6.74*si,n:n+7*s*si+6.74*co,h:1.9,w:.26,rgb:[.7,.6,.42]};
  }));
  const shore=lagoonShore(ground,confidence,detail,lamps);
  pieces.push(...shore.pieces);
  const fairService=launchService(boats);
  const sail=fairService.update;
  fairService.update=(dt=0)=>{
    sail(dt);
    if(dt>0 && Number.isFinite(dt) && !reducedMotion())wash(dt);
  };
  wash(0);
  const update=(dt=0)=>{if(!dt||!reducedMotion())fairService.update(dt);};
  // T-4413 boats: lagoon-helm-1933.js takes these at the helm.
  return {pieces,rails,decks,update,fairService,boats,shore};
}
