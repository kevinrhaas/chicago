import { walkBias } from './paving-depth-1933.js';
/** The two southern Illinois Central crossings and the park inlet.
 * Coordinates, registration limits and reconstructed grades in SOUTH-ACCESS.md.
 * Stations are local east, north, rise over the inland road and optional support. */
import * as T from 'three';
import { applyFairFinish } from './fair-materials-1933.js';

const chart='us_lake_survey_chicago_harbor_july_1933';
const plan='sanborn_1933_century_progress';
const guide='century_of_progress_1933_official_guide';
const street='East 31st Street';
const oak='Oakwood Boulevard';
const spans=[
  {id:'31st',label:street+' viaduct',sources:[chart,plan,guide],
    note:'Sanborn shows a separate walk over the drive and steps beside the 31st Street ticket booths. The alignment between the city and fair surveys, the heights and the stair count are estimates.',
    path:[[2067.3,-5361.8,0],[2092,-5361.8,1.7,1],[2114,-5361.8,4.3,1],
      [2137,-5359,7.2,1],[2154,-5355,9.2,1],[2180,-5344,9.6],
      [2203,-5334,9.6],[2229,-5326,9.2,1],[2247.6,-5325.6,8,1],
      [2274,-5325.3,6.2,1],[2304.35,-5322.8,4.72,1],[2314.35,-5322.8,-.08]],
    half:3,steps:30,streetCrossing:3},
  {id:'oakwood',label:oak+' viaduct',sources:[chart,'rand_mcnally_century_progress_road_map_1933'],
    note:'The lake survey shows Oakwood Boulevard curving across the Illinois Central toward the lakeside turn. The grade, supports, parapets and road width are reconstructed.',
    path:[[2737.74,-6982.84,0],[2780,-6962.46,1.8,1],[2810,-6947.97,3.7,1],
      [2836.08,-6935.38,5.5,1],[2866.73,-6920.39,7.6,1],[2907,-6901.1,9.6,1],
      [2929.31,-6890.42,9.6],[2980.36,-6869.25,9.6,1],[3015.94,-6873.36,7.1,1],
      [3045.07,-6888.85,4.2,1],[3078.09,-6894.21,1.8,1],[3116.37,-6879.28,0]],half:5.25},
  {id:'park',label:'South Entrance approach',sources:[chart,plan,'century_progress_visitor_guide_june_1933'],
    note:'This approach links the South Entrance with the lakeside turn at Oakwood. The chart shows a crossing at the inlet. Width, deck level and the connections to the gate and turn are estimates.',
    path:[[2893.45,-6429.725,0],[2899.84,-6463.25,0],[2921.03,-6514.25,0],
      [2959.83,-6588.27,0],[2996.14,-6657.19,0],[3036.38,-6712.16,.72,1],
      [3066.46,-6764.51,.72,1],[3091.6,-6800.29,0],[3104.17,-6818.19,0],
      [3118.17,-6817.03,0],[3128.47,-6801.87,0]],half:5.25}
];

// Suppress the flat bands under these ramps. Their source readings stay intact.
export function gradeStreet(row,at){
  const id=row[at.route_id], e=row[at.e0];
  return !(id==='east_31st_west_grid'&&e>=2067.3 ||
    id==='oakwood_39th_grid'&&e>=2737.74 || id==='oakwood_lakeside_approach'&&e<3116.37);
}

export function southAccess(ground,confidence,detail){
  const concrete=0xbdb6a6, pavement=0x938b7c, limestone=0xe0dacf;
  const steel=0x453a31, enamel=0x81969e, bronze=0xa38462;
  const material=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,...walkBias});
  const decks=[],rails=[],streets=[],pieces=[];
  const tint=new T.Color(), sides=[-1,1];
  const mix=(a,b,t)=>a.clone().lerp(b,t);
  const en=p=>[p.x,-p.z];
  for(const {id,label,note,path,sources,half,steps,streetCrossing} of spans){
    const pos=[],rgb=[];
    const name='south_access_'+id;
    // The park landing meets Inner Drive at grade. Set its deck just
    // below the carriageway instead of sharing the same plane.
    const datum=ground(...path[0].slice(0,2))+(id==='park' ? .077 : .08);
    const xyz=path.map(([e,n,h])=>new T.Vector3(e,datum+h,-n));
    const normals=xyz.slice(1).map((b,i)=>{
      const a=xyz[i];
      return new T.Vector3(a.z-b.z,0,b.x-a.x).normalize();
    });
    const section=xyz.map((point,i)=>{
      const prev=normals[i-1]??normals[i],next=normals[i]??prev;
      const cross=prev.clone().add(next).divideScalar(1+prev.dot(next));
      return (x,h=0)=>point.clone().addScaledVector(cross,x).setY(point.y+h);
    });
    function quad(a,b,c,d,color){
      tint.set(color);
      for(const p of [a,b,c,a,c,d]){
        pos.push(p.x,p.y,p.z);
        rgb.push(tint.r,tint.g,tint.b);
      }
    }
    function block(a,b,x,w,h,d,color){
      const corners=f=>[f(x-w/2,h),f(x+w/2,h),f(x+w/2,h+d),f(x-w/2,h+d)];
      const p=corners(a), q=corners(b);
      quad(...p,color);
      quad(...q.reverse(),color);
      q.reverse();
      for(let j=0;j<4;j++){
        const k=(j+1)%4;
        quad(p[j],q[j],q[k],p[k],color);
      }
    }
    // Each sloping face supplies its own plane, including on mitered corners.
    function walk(a,b,c,allowUnder){
      const plane=new T.Plane().setFromCoplanarPoints(a,b,c), v=plane.normal;
      const surface={id:name+':deck:'+decks.length,kind:'bridge',pts:[en(a),en(b),en(c)],noFall:true,allowUnder,
        y:a.y,heightAt:(e,n)=>(v.z*n-v.x*e-plane.constant)/v.y};
      decks.push(surface);
      return surface;
    }
    const sectionAt=(a,b,t)=>(x,h)=>mix(a(x,h),b(x,h),t);
    for(let i=1;i<section.length;i++){
      const a=section[i-1], b=section[i], length=a(0).distanceTo(b(0));
      const flight=steps&&i===section.length-1;
      const raised=path[i][2]>0||path[i-1][2]>0;
      streets.push({a:en(a(0)),b:en(b(0)),width_m:2*half,name:label});
      let left,right;
      if(flight){
        for(let j=0;j<steps;j++){
          const high=sectionAt(a,b,j/steps), low=sectionAt(a,b,(j+1)/steps);
          const y=high(0).y, finish=(x,h=0)=>low(x).setY(y+h);
          block(high,finish,0,half*2,-.24,.24,j%3?concrete:0xb0a999);
          decks.push({id:name+':step:'+j,kind:'step',noFall:true,y,
            pts:[high(-half),high(half),finish(half),finish(-half)].map(en)});
        }
      }else{
        const p=a(-half),q=a(half),r=b(half),s=b(-half);
        quad(p,q,r,s,id==='31st'?concrete:pavement);
        // Lake Park Avenue passes below the two spans adjoining the crossing.
        // Bind each guard to its own inclined face so it stops only deck traffic.
        const overStreet=i===streetCrossing||i-1===streetCrossing;
        right=walk(p,q,r,overStreet);
        left=walk(p,r,s,overStreet);
        if(raised)quad(a(-half,-.36),b(-half,-.36),b(half,-.36),a(half,-.36),concrete);
      }
      for(const sign of sides){
        const x=sign*(half-.15);
        if(id!=='31st'){
          // Light sidewalk edging on both sides of the carriageway.
          const u=sign*(half-1.14);
          quad(a(u,.012),a(x,.012),b(x,.012),b(u,.012),concrete);
        }
        if(!raised)continue;
        block(a,b,x,.31,-.48,.58,concrete);
        block(a,b,x,.36,-.41,.092,steel);
        block(a,b,x,.115,.99,.105,bronze);
        block(a,b,x,.072,.52,.078,enamel);
        const count=Math.ceil(length/(detail==='light'?4:2.2)),h=.052/length;
        for(let k=0;k<count;k++){
          const u=k/count;
          block(sectionAt(a,b,u),sectionAt(a,b,u+2*h),x,.11,0,1.07,enamel);
        }
        const rail={id:name+':rail:'+rails.length,top:Math.max(a(0).y,b(0).y)+1.1,
          pts:[a(x-.12),a(x+.12),b(x+.12),b(x-.12)].map(en)};
        const deck=sign>0?right:left;
        if(deck?.allowUnder)rail.guardDeck=deck;
        rails.push(rail);
        if(!flight)block(a,b,x*.69,.21,-.89,.56,steel);
      }
      if(path[i][3]){
        const near=sectionAt(a,b,1-1.08/length);
        block(near,b,0,half*1.88,-1.15,.79,concrete);
        for(const sign of sides){
          const x=sign*half*.63;
          const floor=ground(...en(b(x)))-b(0).y-.1;
          block(near,b,x,.83,floor,-1.1-floor,concrete);
          block(near,b,x,1.1,-1.56,.44,limestone);
        }
      }
    }
    // T-4434: lamp standards along the Oakwood viaduct and the approach to the South Entrance,
    // staggered every 24 m, on the parapet where it is raised and at the walk's edge where it is
    // not, as on the other viaducts (surroundings-1933.js). Their form and spacing are estimates.
    if(id!=='31st'){
      const lengths=section.slice(1).map((b,i)=>section[i](0).distanceTo(b(0)));
      let s0=0,k=0;
      for(let i=1;i<section.length;i++){
        const L=lengths[i-1], a=section[i-1], b=section[i];
        for(let u=12+k*24-s0;u<L;u+=24,k++){
          const side=k%2?1:-1, x=side*(half-.15), d=.16/L;
          const p=sectionAt(a,b,u/L), q=sectionAt(a,b,Math.min(1,u/L+d));
          const base=path[i][2]>0||path[i-1][2]>0?.1:0;
          block(p,q,x,.34,base,.5,concrete);
          block(p,q,x,.14,base+.5,5.1,steel);
          block(p,q,x,.5,base+5.6,.6,0xe8e1cc);
          block(p,q,x,.62,base+6.2,.15,steel);
        }
        s0+=L;
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    g.setAttribute('_confidence',new T.BufferAttribute(new Float32Array(pos.length/3).fill(.5),1));
    g.computeVertexNormals();
    applyFairFinish(g,material,'south_access_1933');
    const mesh=new T.Mesh(g,material);
    mesh.name='context:fair:'+name;
    mesh.castShadow=mesh.receiveShadow=true;
    pieces.push({mesh,record:{id:name,label,note,source_ids:sources,confidence:'reconstructed'}});
  }
  confidence?.patch(material);
  return {decks,rails,streets,pieces};
}
