// Official Guide pp. 143–144, 195. Local +x points toward the tractor,
// +y to the driver's left. Distances and paint are estimates from the plate.
import * as THREE from 'three';
import { signWriter } from './exhibition-signs-1933.js';

const navy='#183655', blue='#335b81', ivory='#fff3d5', silver='#c5c6bb',
  iron='#34373a', tyre='#1b1d20', glass='#183042', leather='#8d4937';

function builder(light) {
  const xyz=[], rgb=[], colors=new Map();
  function point([x,y,z],c) {
    if (!colors.has(c)) colors.set(c,new THREE.Color(c));
    xyz.push(x,z,-y);
    colors.get(c).toArray(rgb,rgb.length);
  }
  function tri(a,b,c,tint) { for(const p of [a,b,c]) point(p,tint); }
  function quad(a,b,c,d,tint) { tri(a,b,c,tint); tri(c,d,a,tint); }
  const word=signWriter(0,{light,vertex:([x,y],z,c)=>point([x,y,z],c)});
  // Connect transverse sections. The middle two points on each side of
  // the coach roof turn the canvas down over the open passenger bays.
  function hull(rows,tint,edge) {
    for(let r=0;r<rows.length;r++) {
      const a=rows[r],b=rows[r+1];
      for(let i=0;i<a.length;i++) {
        const j=(i+1)%a.length;
        if(b) quad(a[i],a[j],b[j],b[i],edge?.(r,i) ?? tint);
        if(i>0 && j && (!r || !b)) tri(a[0],a[b?j:i],a[b?i:j],tint);
      }
    }
  }
  function box(x,y,z,l,w,h,c) {
    hull([-1,1].map(k=>[[-1,1],[-1,-1],[1,-1],[1,1]].map(([u,v])=>
      [x+k*l/2,y+u*w/2,z+v*h/2])),c);
  }
  function body(c,rows,edge) {
    hull(rows.map(([x,w,z,h,r])=>[[-w+r,h],[-w,h-r],[-w,z],[w,z],[w,h-r],[w-r,h]].map(([u,v])=>[x,u,v])),c,edge);
  }
  function disc(x,y,z,r,d,c,front=false) {
    const steps=r<.2 ? (light?8:10) : (light?10:16);
    const ring=offset=>Array.from({length:steps},(_,i)=>{
      const t=i*2*Math.PI/steps, u=r*Math.sin(t), v=r*Math.cos(t);
      return front ? [x+offset,y-u,z+v] : [x+u,y+offset,z+v];
    });
    hull([ring(-d/2),ring(d/2)],c);
  }
  function coach() {
    box(-1.5,0,.39,11.56,2.41,.29,navy);
    box(-1.5,0,.56,11.62,2.44,.08,'#ad8765');
    box(-1.5,0,1.15,10.82,.22,.85,leather);
    for(const k of [-1,1]) {
      box(-1.5,.33*k,.97,10.84,.48,.16,'#b26745');
      box(-1.5,.29*k,.76,10.63,.19,.27,iron);
    }
    box(-1.5,0,1.59,10.85,.25,.052,silver);
    box(-1.5,0,2.27,10.92,.09,.115,silver);
    if(!light) for(const x of [-5.3,-1.5,2.3]) box(x,0,1.92,.058,.058,.74,silver);
    // Tapered fairings at both ends shelter the first and last benches.
    for(const k of [-1,1]) {
      const x=-1.5+k*5.59;
      body(ivory,[[x-.14,1.24,.54,2.61,.26],[x+.14,1.24,.54,2.61,.26]]);
      box(x,0,1.24,.31,2.5,.068,navy);
      if (!light) box(x,0,.72,.32,2.5,.038,blue);
    }
    box(-7.24,0,.91,.065,2.46,.18,blue);
    for(const k of [-1,1]) {
      disc(-7.284,k*.98,.91,.069,.048,'#a2392d',true);
      box(-1.5,.96*k,2.23,10.9,.045,.055,silver);
      for(const x of [-3.49,.49]) {
        box(x,1.08*k,.32,1.32,.48,.105,iron);
        box(x,1.08*k,.388,1.33,.5,.03,silver);
      }
    }
    const roof=Array.from({length:37},(_,i)=>-7.28+11.56*i/36);
    hull(roof.map(x=>[[-1,2.68],[-1.18,2.64],[-1.28,2.53],[-1.3,2.33],
      [1.3,2.33],[1.28,2.53],[1.18,2.64],[1,2.68]].map(([u,v])=>[x,u,v])),
      ivory,(i,j)=>j===3?'#c9b591':i%2 && j!==7 ? blue : ivory);
    // Low saloon sides with open step wells and paired hounds.
    for(const k of [-1,1]) for(const x of [-5.48,-1.5,2.48]) {
      const y=1.19*k;
      box(x,y,.79,2.59,.096,.44,blue);
      box(x,y,1.22,2.59,.1,.43,ivory);
      box(x,y,1.45,2.65,.115,.05,navy);
      for(const s of [-1,1]) {
        box(x+1.29*s,y,1.46,.055,.064,1.82,silver);
        const a=x+.62*s, mark=(u,v)=>[a+u*s,k*1.249,1.22+v];
        function flash(ax,az,bx,bz,cx,cz,dx,dz) {
          const p=[mark(ax,az),mark(bx,bz),mark(cx,cz),mark(dx,dz)];
          quad(...(s*k<0?p:p.reverse()),navy);
        }
        flash(-.28,-.045,.15,-.062,.27,.014,-.22,.115);
        flash(-.57,.085,-.5,.055,-.21,.024,-.22,.095);
        flash(.04,.026,.35,.055,.33,.14,.22,.136);
        flash(.29,.069,.48,.05,.49,.087,.34,.13);
        flash(-.48,-.14,-.4,-.14,-.11,.009,-.23,.085);
        flash(.12,-.049,.44,-.118,.43,-.08,.19,-.008);
      }
    }
    // Front power unit. Split swept windscreen, round bonnet vents,
    // upright radiator and individual bezels on either side.
    body(blue,[[4.29,.72,.29,.87,.14],[4.77,1.09,.24,1.27,.20],
      [5.47,1.15,.23,1.41,.15],[6.79,1.04,.22,1.29,.18],[7.42,.72,.31,1.2,.19]]);
    body(ivory,[[4.47,.82,1.06,1.74,.22],[4.91,.94,1.22,2.04,.13],
      [5.42,.92,1.32,2.07,.09],[6.15,.89,1.32,1.43,.04]],
      (i,j)=>j!==2 && (i===2 || (i===1 && (j===1 || j===3))) ? glass : ivory);
    for(const j of [-1,0,1]) {
      const y=.804*j;
      quad([6.16,y-.032,1.435],[6.16,y+.032,1.435],[5.41,y+.032,2.09],[5.41,y-.032,2.09],silver);
    }
    box(4.38,0,.48,.72,1.06,.25,iron);
    box(7.43,0,.79,.071,.72,.83,silver);
    box(7.475,0,.79,.04,.65,.77,tyre);
    if(!light) for(let i=-4;i<=4;i++) box(7.502,i*.066,.79,.02,.022,.73,silver);
    box(7.48,0,.34,.14,1.82,.09,silver);
    for(const k of [-1,1]) {
      disc(7.405,k*.57,.86,.136,.125,silver,true);
      disc(7.48,k*.57,.86,.102,.035,'#ffebaf',true);
      if (!light) for(let i=0;i<3;i++) disc(6.02+i*.294,k*(1.116-i*.024),1.023,.08,.072,tyre);
      for(const x of [-5.51,3.44,6.38]) {
        const r=x===6.38?.475:.383;
        disc(x,k*1.118,r,r,.25,tyre);
        disc(x,k*1.25,r,r*.58,.054,silver);
        disc(x,k*1.287,r,r*.35,.041,navy);
        if(!light) disc(x,k*1.316,r,r*.23,.035,silver);
      }
    }
  }
  function loading(label,side) {
    const y=side*3.46;
    // The destination boards are interpretive. Both faces are readable.
    const x=-5.8;
    box(x,y,1.75,.105,.105,1.23,navy);
    box(x,y,2.54,.14,2.42,.79,ivory);
    box(x,y,2.54,.154,2.34,.71,navy);
    for(const k of [-1,1]) for(const [line,z,h,w] of [[label,2.56,.24,2.08],['BUS 10C',2.29,.17,1.14]])
      word({xy:(u,d)=>[x+k*(.078+d),y+k*u]},line,-w/2,z,h,ivory,{inlay:true,depth:.012,width:w,gap:.038});
    // Dime turnstile and rope queue. Leave both ends of the queue open.
    box(x,y,.57,.31,.27,1.14,blue);
    box(x,y,1.14,.33,.31,.08,silver);
    box(x,y,1.25,.16,.18,.18,iron);
    for(const k of [-1,1]) {
      box(x+.56*k,y,.94,1.12,.047,.052,silver);
      box(x,y+.56*k,.94,.053,1.12,.048,silver);
    }
    for(let i=0;i<=4;i++) {
      const t=-3.2+i*2;
      box(t,y,.035,.3,.3,.07,iron);
      box(t,y,.54,.058,.058,1.04,navy);
      box(t,y,1.09,.084,.084,.082,silver);
      if(i) for(const s of [-1,1]) {
        const a=t-1,b=a+s;
        hull([[a,.86],[b,1.04]].sort(([p],[q])=>p-q).map(([u,v])=>
          [[u,y-.021,v+.019],[u,y-.021,v-.019],[u,y+.021,v-.019],[u,y+.021,v+.019]]),iron);
      }
    }
  }
  function fence(length) {
    const m=Math.ceil(length/3);
    for(let i=0;i<=m;i++) box((i/m-.5)*length,0,.54,.085,.085,1.08,iron);
    for(const z of [.33,.66,1]) box(0,0,z,length,.06,.048,silver);
  }
  function finish() {
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
    g.setAttribute('_confidence',new THREE.Float32BufferAttribute(new Float32Array(xyz.length/3).fill(1),1));
    g.computeVertexNormals();
    return g;
  }
  return {coach,loading,fence,finish};
}

export function addFairBuses(result,ground,confidence,detail) {
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.65});
  confidence?.patch(material);
  const cache=new Map(), sites=[];
  function place(id,label,note,e,n,b,shape,args,rects) {
    const key=[shape,...args].join(':');
    if(!cache.has(key)) {
      const draw=builder(detail==='light');
      draw[shape](...args);
      cache.set(key,draw.finish());
    }
    const piece=new THREE.Mesh(cache.get(key),material), a=b*Math.PI/180;
    const z=ground(e,n)+.082;
    piece.position.set(e,z,-n);
    piece.rotation.y=Math.PI/2-a;
    piece.castShadow=piece.receiveShadow=true;
    piece.name='greyhound_'+id;
    const site={id:piece.name,label,note,confidence:'reconstructed',
      source_ids:['century_of_progress_1933_official_guide','sanborn_1933_century_progress','century_progress_visitor_guide_june_1933']};
    sites.push(site);
    result.pieces.push({piece,pick:()=>site});
    rects.forEach(([x,y,w,d,h],i)=>{
      const pts=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([p,q])=>{
        const t=x+p*w/2,u=y+q*d/2;
        return [e+t*Math.sin(a)-u*Math.cos(a), n+t*Math.cos(a)+u*Math.sin(a)];
      });
      result.footprints.push({id:site.id+':'+i,pts,top:z+h});
    });
  }
  const fleet='The fair guide describes 60 specially built Greyhound auto-liners, each carrying up to 100 people. Passengers sat lengthwise facing out. The striped canopy and hounds follow the guide photograph. Paint colors, dimensions and vehicle positions are estimates.';
  const gate='In June the fair told visitors to use dime turnstiles. Southbound buses loaded to the right of the North Entrance. The island line departed to the east and ran by Adler Planetarium to the island end of Venetian Bridge. Signs, turnstile design and queue layout are interpretations.';
  for(const [id,e,n,b,route,side] of [
    ['terminal',1912.89,-2310.64,297,'SOUTH GATE',1],
    ['loop',1883,-2342,180,'SOUTH GATE'],
    ['bridge',2035,-2288.85,88.04,'ISLAND',1],
    ['adler',2492,-2335,234.3,'ISLAND'],
    ['venetian',2356,-3646,4.45,'NORTH GATE',1],
    ['stadium',1879.8,-2611,178.44,'SOUTH GATE'],
    ['transfer',2394,-5168,181.4,'SOUTH GATE',1],
    ['south',2846.23,-6360.89,333.4,'NORTH GATE',1]
  ]) {
    place(id,'Greyhound auto-liner · '+route,fleet,e,n,b,'coach',[],[[0,0,15.1,2.68,2.68]]);
    if(side) place(id+'_stop','Greyhound boarding · '+route,gate,e,n,b,'loading',[route,side],
      [[-5.8,side*3.46,2.24,2.42,2.94],[.8,side*3.46,8.3,.3,1.14]]);
  }
  // Breaks at cross paths and beside existing lamps and benches.
  for(const [n,length] of [[-2552,19],[-2614,27],[-2676,31],[-2738,38]]) {
    const b=n<-2702?181:178.44;
    const center=1883.7+(n+2701.87)*(b===181?.0172:-.02726);
    for(const k of [-1,1]) place('rail_'+(-n)+'_'+k,'Greyhound through lane',
      'The guide describes a fenced speed lane with intermediate stops between the North and South entrances. These sections follow the rapid transit lane on the April map. The railing profile is estimated.',
      center+4.14*k,n,b,'fence',[length],[[0,0,length+.1,.1,1.08]]);
  }
  return sites;
}
