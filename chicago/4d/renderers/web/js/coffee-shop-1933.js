/** T-4663. Koss's coffee shop and the guide's mainland walk, p. 217.
 * The scale, lettering and fit-out are estimates. See COFFEE-SHOP.md.
 * The front follows the 17 east, 18 south leg of the diorama path. */
import * as T from 'three';
import { signWriter } from './exhibition-signs-1933.js';
import { applyFairFinish } from './fair-materials-1933.js';

const id='maxwell_house_coffee_1933';
const record={
  id, label:'Maxwell House Coffee Shop', confidence:'reconstructed',
  source_ids:['century_of_progress_1933_official_guide','koss_century_progress_panorama_1933'],
  note:'Visitors coming off the Venetian Bridge passed Maxwell House coffee and Mayflower doughnuts on their right, opposite the funnels of the Streets of Paris. A panorama names the shop but leaves much of its front hidden. The exact site, dimensions, signs, fittings and July 1 service are uncertain.'
};
const length=Math.hypot(17,18), u=17/length, v=18/length;
// x increases toward the bridge, z toward the customer.
const xy=(x,z)=>[2173.9+u*x-v*z,-3776.7-v*x-u*z];

export function coffeeShop(ground,confidence,detail) {
  const light=detail==='light', datum=ground(...xy(0,0))+.082;
  const positions=[], colors=[], color=new T.Color();
  function vertex([e,n],y,tint) {
    positions.push(e,y,-n);
    color.set(tint);
    colors.push(color.r,color.g,color.b);
  }
  const unit=new T.BoxGeometry().toNonIndexed().attributes.position;
  function box(x,y,z,w,h,d,tint,shape=unit) {
    for(let i=0;i<shape.count;i++)
      vertex(xy(x+w*shape.getX(i),z+d*shape.getZ(i)),datum+y+h*shape.getY(i),tint);
  }
  const sides=light?8:16;
  const round=new T.CylinderGeometry(.5,.5,1,sides).toNonIndexed().attributes.position;
  const tube=(x,y,z,d,h,tint)=>box(x,y,z,d,h,d,tint,round);
  const cream=0xffeed2, plaster=0xeadac2, red=0x9f4333, blue=0x27455a, chrome=0xbfc8c5;
  const dark=0x453a31, tile=0x987d69, white=0xfff6e1;

  // A continuous low roof, stepped screen toward the bridge, and a deep
  // shadow line beneath the light fascia. The side legend faces arrivals.
  box(0,-.07,-2.1,17.4,.18,4.2,tile);
  box(0,1.53,-4.13,17.4,3.04,.14,plaster);
  box(-8.62,1.53,-2.05,.16,3.04,4.02,plaster);
  // A short return under the sign lets arriving visitors see the counter
  // end-on. Carry the sill and its two metal bands round the corner.
  for(const z of [-.31,-3.79]) box(8.62,1.53,z,.16,3.04,.54,plaster);
  box(8.62,2.825,-2.05,.16,.45,2.94,plaster);
  box(8.33,.49,-2.05,.74,.94,2.94,blue);
  box(8.34,.99,-2.05,.84,.09,3,cream);
  for(const y of [.19,.89]) box(8.72,y,-2.05,.05,.046,2.94,chrome);
  tube(8.57,1.816,-2.05,.093,1.564,chrome);
  box(9,2.66,-2.05,.88,.12,3.46,dark);
  box(9.42,2.71,-2.05,.09,.22,3.46,red);
  for(const z of [-.66,-3.44]) box(9,2.58,z,.72,.04,.043,chrome);
  box(0,3.12,-2.05,17.46,.19,4.17,0x787c78);
  box(0,3.43,-.19,17.42,.63,.44,cream);
  box(0,3.77,-.19,17.48,.08,.49,red);
  box(7.92,3.75,-2.03,1.56,1.24,4.05,cream);
  box(8.71,3.72,-2.03,.09,1.08,4.08,blue);
  box(8.25,4.49,-2.03,.92,.24,3.69,red);
  box(0,2.76,.55,17.9,.14,1.48,dark);
  box(0,2.86,1.26,17.93,.35,.14,cream);
  box(0,2.74,1.34,17.94,.055,.038,red);
  const write=signWriter(datum,{light,vertex});
  const glyphs={X:[[[.04,.98],[.87,.02]],[[.87,.98],[.04,.02]]]};
  const sign=(face,name,x,y,width,height,tint)=>write(face,name,x,y,height,tint,
    {width,glyphs,gap:.09,depth:.023,radius:.067,inlay:true});
  sign({xy:(x,z)=>xy(x,.045+z)},'MAXWELL HOUSE COFFEE',-7.1,3.21,12.7,.44,blue);
  sign({xy:(x,z)=>xy(x,1.345+z)},'MAYFLOWER DOUGHNUTS',.34,2.81,7.16,.18,red);
  sign({xy:(x,z)=>xy(8.76+z,-2.03-x)},'COFFEE',-1.65,3.4,3.3,.59,cream);

  box(9.48,2.7,-2.05,.048,.07,3.48,cream);

  // The entire serving ledge is a barrier. The shaded shop has a work
  // aisle between the public counter and the cabinet against the back wall.
  box(0,.49,-.44,17.16,.94,.84,blue);
  box(0,.99,-.43,17.16,.09,1,cream);
  box(0,.19,.001,17.15,.065,.06,chrome);
  box(0,.89,.001,17.15,.045,.06,chrome);
  for(let j=-3;j<=3;j++){
    const x=j*2.4;
    tube(x,1.874,-.15,.093,1.68,chrome);
    box(x,.53,.001,.038,.64,.05,plaster);
    box(x,2.64,-1.66,.52,.075,.24,0xfaedcf);
  }
  box(-.55,.51,-3.65,15.6,1,.74,red);
  box(-.55,1.05,-3.65,15.7,.09,.79,cream);
  box(-.55,1.75,-3.87,15.68,.055,.35,dark);
  for(let i=0;i<22;i++)box(-7.63+i*.665,1.96,-3.87,.51,.36,.27,[cream,blue,red][i%3]);
  // Back service door with a high light and a metal pull.
  box(7.88,1.09,-4.13,1.06,2.16,.18,blue);
  box(7.88,1.66,-4.13,.86,.69,.21,0x75929e);
  box(8.24,1.01,-4.13,.045,.22,.28,chrome);

  // A pair of urns in front and another facing the bridge.
  for(const [x,z,side] of [[-4.5,-.54,false],[-3.72,-.54,false],[8.36,-2.78,true]]){
    const at=d=>side?[x+d,z]:[x,z+d];
    tube(x,1.12,z,.52,.17,dark);
    tube(x,1.56,z,.46,.73,chrome);
    tube(x,1.95,z,.51,.06,blue);
    tube(x,2.016,z,.092,.08,dark);
    const [a,b]=at(.237), [c,d]=at(.311), [e,n]=at(.37);
    box(a,1.58,b,side?.023:.047,.4,side?.047:.023,blue);
    box(c,1.301,d,side?.19:.04,.045,side?.04:.19,dark);
    tube(e,1.268,n,.034,.08,chrome);
    tube(e,1.094,n,.105,.118,white);
  }
  const ring=new T.TorusGeometry(.042,.018,light?4:6,light?8:12)
    .rotateX(Math.PI/2).toNonIndexed().attributes.position;
  for(const x of [.96,3.36]){
    box(x,1.06,-.3,1.08,.05,.48,chrome);
    for(let i=0;i<6;i++) for(let j=0;j<(light?1:2);j++)
      box(x-.415+i*.166,1.104,-.193-j*.197,1,1,1,i%2?0xbd7238:0xe1a455,ring);
  }
  box(8.42,1.06,-1.31,.48,.05,1.08,chrome);
  for(let i=0;i<6;i++) for(let j=0;j<(light?1:2);j++)
    box(8.51-j*.19,1.104,-1.725+i*.166,1,1,1,i%2?0xe1a455:0xbd7238,ring);
  if(!light) for(let i=0;i<6;i++) {
    const x=-2.02+i*.205;
    tube(x,1.047,-.23,.16,.024,white);
    tube(x,1.106,-.23,.11,.094,white);
    tube(x,1.155,-.23,.092,.004,dark);
  }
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
  const pts=[xy(-8.7,.07),xy(8.76,.07),xy(8.76,-4.22),xy(-8.7,-4.22)];
  return {mesh,record,footprint:{id,pts,top:datum+4.61}};
}
