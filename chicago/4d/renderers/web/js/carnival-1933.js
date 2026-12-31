// T-4663. Map 70, Official Guide pp. 103, 218 and the Koss panorama.
// Stage and aisle on the axis facing Belgium. See CARNIVAL.md for limits.
import * as T from 'three';
import { applyFairFinish } from './fair-materials-1933.js';
import { signWriter } from './exhibition-signs-1933.js';

const id='ap_carnival_1933';
const record={
  id, label:'A & P Carnival', confidence:'reconstructed',
  source_ids:['century_of_progress_1933_official_guide','koss_century_progress_panorama_1933'],
  note:'Opposite Belgian Village visitors could enter this garden free. The fair guide advertised music, marionettes and tea dances under lanterns, with an experimental kitchen to the north. The map shows a projecting stage and curved seating. The arrangement here is approximate and shows only part of the advertised seating. The July 1 program is unknown.'
};
const cream=0xffedcf, red=0xb2362c, gold=0xf4b045, teal=0x177175, dark=0x243d44;
const wood=0xbf8150, pale=0xe5b87e, blue=0x336181;

// All elevations above this level terrace. Dimensions along east and north.
// A single selectable mesh keeps the small fittings out of the draw list.
export function carnival(ground,confidence,detail,furnishings) {
  const light=detail==='light', datum=ground(2151,-3959.8);
  const positions=[], colors=[], color=new T.Color(), footprints=[];
  const unit=new T.BoxGeometry().toNonIndexed().attributes.position;
  function vertex([e,n],y,tint) {
    positions.push(e,y,-n);
    color.set(tint);
    colors.push(color.r,color.g,color.b);
  }
  function xy(e,n,x,z,angle) {
    const c=Math.cos(angle),s=Math.sin(angle);
    return [e+x*c-z*s,n+x*s+z*c];
  }
  function box(e,n,y,w,d,h,tint,a=0) {
    for(let i=0;i<unit.count;i++)
      vertex(xy(e,n,w*unit.getX(i),-d*unit.getZ(i),a),datum+y+h*unit.getY(i),tint);
  }
  // No top or bottom caps where the uprights meet a horizontal member.
  function upright(e,n,y,w,d,h,tint,a=0){
    for(let i=0;i<unit.count;i++)if(i<12||i>=24)
      vertex(xy(e,n,w*unit.getX(i),-d*unit.getZ(i),a),datum+y+h*unit.getY(i),tint);
  }
  function stop(e,n,w,d,h,a=0) {
    const pts=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,z])=>xy(e,n,x*w/2,z*d/2,a));
    footprints.push({id:id+':'+footprints.length,pts,top:datum+h});
  }
  const axis=-3959.8;
  // T-shaped platform with a projecting apron and side stairs.
  // A two-metre projection keeps the fountain viewpoint clear of the apron.
  for(const [e,w,d] of [[2151,6,12],[2147,2,3.6]]) {
    box(e,axis,.545,w,d,1.11,teal);
    box(e,axis,1.14,w,d+.08,.08,pale);
    box(e,axis,.91,w+.01,d+.02,.09,cream);
    stop(e,axis,w,d,1.18);
    if(!light) for(let i=.25;i<w;i+=.25) box(e-w/2+i,axis,1.182,.012,d,.004,wood);
  }
  box(2153.75,axis,3.59,.45,12,4.82,blue);
  for(let i=0;i<5;i++) box(2153.45-.09*i,axis,1.9,.095,9-i*1.35,1.58+i*1.22,i%2?cream:teal);
  for(const side of [-1,1]){
    const n=axis+side*5.55;
    for(const x of [2148.22,2153.32])box(x,n,3.6,.29,.3,4.9,red);
    for(let i=0;i<6;i++){
      const x=2147.82-i*.34,h=(6-i)*1.18/7;
      box(x,axis+side*4,h/2,.34,1.6,h,wood);
      box(x,axis+side*4,h,.35,1.62,.035,pale);
    }
    stop(2146.97,axis+side*4,2.06,1.62,1.05);
    for(let i=0;i<4;i++) box(2148.35+i*.19,n-side*.25,3.33,.19,.27,4.3,i%2?red:0x862427);
  }
  box(2150.43,axis,6.08,7.75,12.8,.26,cream);
  box(2146.54,axis,5.87,.19,12.85,.71,red);
  box(2146.45,axis,5.48,.14,12.9,.08,gold);
  box(2146.66,axis,6.42,.21,6.9,.45,red);
  const write=signWriter(datum,{light,vertex});
  const glyphs={'&':[[[.93,.06],[.28,.68],[.27,.84],[.38,.97],[.57,.98],[.7,.86],[.7,.72],
    [.13,.34],[.1,.17],[.23,.04],[.52,.04],[.89,.52]]]};
  write({xy:(x,z)=>[2146.35-z,axis-x]},'A&P',-1.02,5.68,.77,cream,
    {width:2.04,glyphs,gap:.12,radius:.058,inlay:true,depth:.012});
  // Broken fan of plank benches. The west aisle stays open. Preserve the
  // planted court, umbrella seats, drinking point and public walk margins.
  const occupied=furnishings.filter(([,e,n])=>e>2124&&e<2155&&n> -3986&&n< -3935);
  for(let i=0;i<10;i++) {
    const r=11.3+.99*i, span=2.43;
    for(const sign of [-1,1])for(let j=0;j<10;j++){
      const theta=(3.32+j*2.49+(j>=3?1.75:0))/r;
      if(theta>1.24)break;
      const e=2151-r*Math.cos(theta),n=axis+sign*r*Math.sin(theta);
      if(e<2131||occupied.some(([kind,x,z])=>Math.hypot(e-x,n-z)<
          (kind==='flowerbed'?6:kind==='umbrella'?4:kind==='deciduous'?2.1:1.95)))continue;
      const a=-sign*theta;
      box(e,n,.456,.42,span,.084,i%2?wood:pale,a);
      for(const z of [-.86,.86])upright(...xy(e,n,0,z,a),.202,.31,.088,.43,dark,a);
      if(!light){
        box(...xy(e,n,-.21,0,a),.79,.064,span,.2,teal,a);
        for(const z of [-.86,.86])upright(...xy(e,n,-.24,z,a),.63,.047,.055,.47,dark,a);
      }
      stop(e,n,.52,span,.89,a);
    }
  }
  // Lantern walk. The plank surface sits below the walker's step limit.
  const promenade=axis+3.9;
  box(2165,promenade,.014,5.5,39,.06,wood);
  if(!light)for(let j=0;j<156;j++){
    const n=promenade-19.375+j*.25;
    for(const [x,z] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]])
      vertex([2165+x*2.745,n+z*.118],datum+.05,j%3?pale:0xd3a16b);
  }
  for(let j=0;j<10;j++){
    const n=promenade-17.55+j*3.9;
    for(const side of [-1,1]){
      const x=2165+side*2.47;
      upright(x,n,1.88,.128,.13,3.75,cream);
      box(x,n,.31,.235,.24,.57,teal);
      stop(x,n,.24,.24,3.8);
    }
    box(2165,n,3.59,5.41,.13,.14,teal);
    box(2165,n,3.34,.032,.032,.39,dark);
    const lantern=[red,gold,teal][j%3];
    box(2165,n,2.99,.39,.39,.4,lantern,Math.PI/4);
    for(const y of [2.76,3.22])box(2165,n,y,.23,.23,.09,dark,Math.PI/4);
    for(let k=0;k<6;k++){
      const z=n-1.625+k*.65,tint=k%2?cream:red;
      box(2165,z,3.76,5.79,.65,.12,tint);
      for(const x of [2162.15,2167.85])box(x,z,3.57,.09,.65,.29,tint);
    }
  }
  // A public demonstration counter faces the garden, a separate delivery
  // door faces the path on the north. The guide gives no appliance list.
  const k=-3936.55;
  box(2148,k,.075,10,4,.18,teal);
  box(2148,k+1.9,1.72,10,.19,3.13,cream);
  for(const e of [2143.11,2152.89])box(e,k,1.72,.22,3.8,3.13,teal);
  box(2148,k,3.35,10.55,4.61,.18,red);
  box(2148,k-1.71,.58,9.6,.55,.96,teal);
  box(2148,k-1.71,1.11,9.7,.73,.1,cream);
  box(2148,k-2.15,2.81,10.39,.93,.15,cream);
  box(2148,k-2.57,2.65,10.39,.095,.2,red);
  box(2148,k+1.52,.65,9.53,.55,.98,wood);
  box(2148,k+1.48,1.18,9.59,.67,.09,cream);
  const round=new T.CylinderGeometry(.5,.5,1,light?6:10).toNonIndexed().attributes.position;
  function tin(e,n,y,width,h,tint) {
    if(light&&width<.26){box(e,n,y,width,width,h,tint);return;}
    for(let i=0;i<round.count;i++)vertex([e+width*round.getX(i),n-width*round.getZ(i)],
      datum+y+h*round.getY(i),tint);
  }
  const enamel=0xf2f1dc,metal=0xa9b2ac;
  // Display goods, kitchen cupboard and demonstration work space.
  for(const sign of [-1,1]){
    const x=2148+sign*3.18;
    for(const y of [1.92,2.38])box(x,k+1.58,y,2.76,.42,.06,wood);
    for(let i=0;i<7;i++){
      const e=x+(i-3)*.365;
      const h=[.23,.31,.28][i%3];
      box(e,k+1.5,1.95+h/2,.25,.27,h,i<3?red:blue);
      box(e,k+1.36,2.08,.19,.017,.067,cream);
      tin(e,k+1.47,1.394,.24,.335,i<4?teal:gold);
      tin(e,k+1.47,1.568,.251,.025,metal);
      if(!light)tin(e,k+1.47,1.384,.246,.068,cream);
    }
    for(const side of [-1,1]){
      const e=2148+sign*.995+side*.474;
      box(e,k+1.69,2.06,.925,.2,1.1,teal);
      box(e,k+1.58,2.06,.82,.03,.99,enamel);
      box(e-side*.351,k+1.53,1.85,.026,.08,.159,metal);
    }
    box(2148+sign*2.66,k-1.72,1.95,.084,.084,1.6,cream);
    box(2148+sign*2.66,k-1.72,.6,.113,.58,.94,cream);
    // Pots on the demonstration ledge and a short stack of dishes.
    const e=2148+sign*1.57,n=k-1.71;
    tin(e,n,1.317,.435,.315,sign<0?red:blue);
    tin(e,n,1.494,.467,.04,enamel);
    tin(e,n,1.549,.09,.077,dark);
    for(const side of [-1,1])box(e+side*.26,n,1.408,.12,.07,.043,dark);
    for(let i=0;i<4;i++)tin(e+sign*.62,n,1.184+i*.046,.293,.045,i%2?enamel:metal);
  }
  box(2144,k+2,1.14,1.29,.09,2.19,blue);
  box(2144.43,k+2.08,1.11,.054,.085,.23,cream);
  stop(2148,k,10,4.13,3.44);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setAttribute('_confidence',new T.BufferAttribute(new Float32Array(positions.length/3).fill(.5),1));
  g.computeVertexNormals();
  const material=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide});
  applyFairFinish(g,material,id);
  confidence?.patch(material);
  const mesh=new T.Mesh(g,material);
  mesh.name='context:fair:'+id;
  mesh.castShadow=mesh.receiveShadow=true;
  return {mesh,record,footprints};
}
