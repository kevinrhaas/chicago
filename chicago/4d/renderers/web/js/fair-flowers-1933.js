import { walkBias } from './paving-depth-1933.js';
/** Century of Progress plantings. The Official Guide (1933), pp. 78–81
 * and 216, names beds and species, not a planting plan. The recorded
 * positions, dimensions and accent colours remain the furnishing rows'.
 * Pots on p. 125 show one setting. The turned rims and relief are studies. */
import * as THREE from 'three';
import { potSoil, fairPlantSeason, fairShoot, petalOffset, smoothFlowerFolds } from './fair-plant-season.js';
import { patchLeafLight } from './leaf-light.js';

const tau=2*Math.PI;
const radial=(p,a,r,h=0)=>[p[0]+r*Math.cos(a),p[1]+h,p[2]+r*Math.sin(a)];
const move=(p,v,k)=>[p[0]+v[0]*k,p[1]+v[1]*k,p[2]+v[2]*k];
const blend=(p,q,t)=>p.map((x,i)=>x+(q[i]-x)*t);
function random(seed) {
  let s=seed>>>0;
  return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0; return s/4294967296;};
}

// Keep the grain on the object as the visitor moves. One small, mipmapped
// surface modulates the clay, limestone, earth and plant pigments.
function gardenMaterial(confidence,light) {
  // Left tile is speckled mineral grain. Right tile adds a central
  // midrib and oblique secondary veins to each folded leaf.
  const size=256, data=new Uint8Array(2*size*size*4), rng=random(1933);
  for(let y=0;y<size;y++) for(let x=0;x<2*size;x++) {
    const i=4*(y*2*size+x);
    let value=220+34*rng()-(rng()<.052?48:0);
    // Layer fine pores over soft horizontal throwing marks in the clay.
    if(x<size) value+=7*Math.sin(.98*y+.5*Math.cos(x*.05))+4*Math.sin(y*.32+x*.008);
    if(x>=size) {
      const d=Math.abs(2*x/size-3), f=y/size;
      const rib=(f-.21*d+.058*d*d)*9;
      value=188+19*f+24*rng()+5*Math.sin(d*32+f*21);
      if(Math.abs(rib-Math.round(rib))<.049) value+=26*(1-d);
      if(d<.026-.018*f) value+=48;
    }
    data[i]=data[i+1]=data[i+2]=Math.min(255,value);
    data[i+3]=255;
  }
  const grain=new THREE.DataTexture(data,size*2,size);
  grain.magFilter=THREE.LinearFilter;
  grain.minFilter=THREE.LinearMipmapLinearFilter;
  grain.generateMipmaps=true;
  grain.needsUpdate=true;
  const mat=new THREE.MeshStandardMaterial({
    vertexColors:true,side:THREE.DoubleSide,map:grain,roughness:.89,...walkBias
  });
  mat.addEventListener('dispose',()=>grain.dispose());
  // Same instance colour mask as the painted stock of 1871. Each stem,
  // vessel and bed shares a draw with its flowers. Only the petals take
  // the recorded accent. Thin-leaf transmission skips opaque containers.
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='varying float vLeaf;\n'+shader.vertexShader
      .replace('#include <color_vertex>',THREE.ShaderChunk.color_vertex.replace(
        'vColor.rgb *= instanceColor.rgb;',
        'vColor.rgb *= mix(vec3(1.),instanceColor.rgb,garden.x);')+'\nvLeaf=min(1.,garden.y);');
    shader.fragmentShader='varying float vLeaf;\n'+shader.fragmentShader;
    fairPlantSeason(shader);
  };
  mat.customProgramCacheKey=()=>'fair-flowers-1933';
  patchLeafLight(mat,{mask:'vLeaf',lowSpec:light});
  confidence?.patch(mat);
  return mat;
}

function geometry(root = .08) {
  const fairPlant = [];
  // Non-indexed petals and blades share points by identity. Smooth just
  // those seams, keeping the stamens, facets and pot rims separate.
  const folds = new Map();
  let flower = 0, rank = 0, corolla = null, advance = 0;
  const xyz=[],rgb=[],garden=[],uv=[],palette=new Map();
  function vertex(p,tint,shade,bloom,thin) {
    if(!palette.has(tint)) palette.set(tint,new THREE.Color(tint));
    const c=palette.get(tint);
    if (thin || p.radial || p.soil) {
      if (!folds.has(p)) folds.set(p,[]);
      folds.get(p).push(xyz.length/3);
    }
    // Occlude the lower nodes inside the pot while leaving the outer
    // runners open to skylight. The turn of one blade stays legible.
    if (root===.559 && p.length===5) {
      const light=Math.max((p[1]-root)*2.81,Math.hypot(p[0],p[2])*2.6);
      shade*=.59+.43*Math.min(1,light);
    }
    xyz.push(p[0],p[1],p[2]); rgb.push(c.r*shade,c.g*shade,c.b*shade);
    // A six-value point supplies the flower plane and surface kind.
    // The same UVs sample the fine grain of the existing texture.
    garden.push(bloom,p[5]??thin);
    // Carry the blade coordinates of folded leaves in the same slots.
    if (p.length===5) garden.push(p[3]-2,p[4]);
    else petalOffset(garden,p,corolla,advance);
    const part = p[5]===6 ? 0 : flower || (bloom ? 3 : thin || tint === stem || greens.includes(tint) ? 1 : 0);
    fairPlant.push(part, Math.min(1, Math.abs(p[1]-root)/(1-root)));
    if(p.length===6) uv.push(.25+.121*p[3],.5+.21*p[4]);
    else if(p.length===5) uv.push(.75+.23*p[3],.04+.92*p[4]);
    else uv.push(.25+.255*(p[0]+.53*p[2]),.1+.71*p[1]+.14*p[2]);
  }
  function tri(a,b,c,tint,shade=1,bloom=0,thin=0) {
    vertex(a,tint,shade[0]??shade,bloom,thin);
    vertex(b,tint,shade[1]??shade,bloom,thin);
    vertex(c,tint,shade[2]??shade,bloom,thin);
  }
  function quad(a,b,c,d,tint,shade=1,...paint) {
    tri(a,b,c,tint,shade,...paint);
    tri(a,c,d,tint,Array.isArray(shade)?[shade[0],shade[2],shade[3]]:shade,...paint);
  }
  function finish() {
    const g=new THREE.BufferGeometry();
    for(const [k,a,n] of [['position',xyz,3],['color',rgb,3],['uv',uv,2],['garden',garden,4],['fairPlant',fairPlant,2]]) {
      g.setAttribute(k,new THREE.Float32BufferAttribute(a,n));
    }
    g.setAttribute('_confidence',new THREE.BufferAttribute(new Float32Array(xyz.length/3).fill(1),1));
    g.computeVertexNormals();
    smoothFlowerFolds(g.attributes.normal, folds);
    return g;
  }
  // Give every triangle of a head the same season, down to its pollen.
  return {tri,quad,finish,
    beginFlower(p,form) {
      corolla=p;
      flower = rank++ % 3 ? 3 : 2;
      // Approximate relative flushes within the fair's planting window.
      advance = form==='petunia' ? 31 : form==='peony' ? 21 : form==='rose' ? 6 : form==='trumpet' ? -7 : form==='dahlia' ? -17 : 0;
    },
    endFlower(){ corolla=null; flower = 0; }};

}

const stone='#e7d6b2', clay='#ad5b38', soil='#513427', stem='#6b893f';
function vessel(g,urn,near,light) {
  const {quad,tri}=g;
  const color=urn?stone:clay;
  // Heights and radii of successive rings. Shadowed quirks separate the
  // foot, fluted body and rolled lip. The last ring turns into the bowl.
  const profile=near ? (urn?[
    [0,.227],[.096,.227],[.105,.215],[.122,.215],[.135,.191],[.15,.138],
    [.236,.099],[.254,.14],[.274,.14],[.292,.126],[.333,.215],[.404,.288],
    [.491,.331],[.505,.329],[.517,.352],[.531,.352],[.538,.332],
    [.554,.366],[.578,.369],[.592,.356],[.592,.325],[.553,.315]
  ]:[
    // Fired clay. Press the relief into the wall itself, starting at
    // the foot ring and opening into broad lobes below the collar.
    // The last two columns give flute depth and shade in the groove.
    [0,.205],[.079,.216],[.098,.199],[.115,.213],[.134,.222],
    [.349,.273,.029,.52],[.46,.292,.007,.75],[.473,.305],
    [.494,.305],[.505,.291],[.519,.316],[.559,.318],
    [.579,.329],[.59,.324],[.59,.287],[.55,.281]
  ]) : (urn?[[0,.22],[.12,.22],[.14,.13],[.29,.12],[.48,.33],[.58,.366]]:
    [[0,.21],[.47,.29],[.51,.32],[.58,.32]]);
  // Two segments per flute on Light, three on full detail.
  const n=near?(light?32:48):10;
  let prev;
  for(const [y,r,depth=0,shadeAtRoot=1] of profile) {
    const ring=Array.from({length:n},(_,i)=>{
      if(near && !urn) {
        const groove=i%(n/16)===0;
        const p=radial([0,y,0],i*tau/n,r-(groove?depth:0));
        p.light=groove?shadeAtRoot:1;
        return p;
      }
      const flute=near && y>.31 && y<.50 ? .009*Math.cos(16*i*tau/n):0;
      return radial([0,y,0],i*tau/n,r+flute);
    });
    if(prev) for(let i=0;i<n;i++) {
      const j=(i+1)%n;
      if(near && !urn) {
        const band=y===.494 || y===.134;
        const shade=y===.115 || y===.519 ? .52 : y===.55 || y<.08 ? .67 : 1;
        const a=prev[i], b=ring[i], c=ring[j], d=prev[j];
        const low=shade*(band?.85:.97), high=shade*(band?1.19:1.03);
        quad(a,b,c,d,band?'#df9863':color,[low*a.light,high*b.light,high*c.light,low*d.light]);
        continue;
      }
      const groove=y===.135||y===.292||y===.538;
      const shade=(prev[i][1]>y?.52:groove?.55:y<.1?.77:1)*
        (1+.038*Math.cos(3*i*tau/n+y*13)+.029*Math.sin(7*i*tau/n));
      const band=y===.517||y===.274;
      quad(prev[i],ring[i],ring[j],prev[j],band?'#b89863':color,shade);
    }
    prev=ring;
  }
  potSoil(prev,.571,near&&!light,(a,b,c,k)=>tri(a,b,c,soil,k),
    (a,b,c)=>tri([...a,6],[...b,6],[...c,6],'#ffdab5',[.71,.95,1.1],.91));
  if(!near || light || !urn) return;
  // Repeated raised leaves, each with a central ridge between two facets.
  for(let i=0;i<16;i++) {
    const t=i*tau/16;
    const rim=(angle,r,y)=>radial([0,y,0],t+angle,r);
    const foot=rim(0,.214,.331);
    const mid=rim(0,.319,.411);
    const tip=rim(0,.342,.479);
    for(const s of [-1,1]) {
      const edge=rim(.106*s,.293,.409);
      tri(foot,edge,mid,color,[.78,.85,1.12]);
      tri(mid,edge,tip,color,[1.12,.86,1.3]);
      // Three overlapping facets give the flutes a fan-shaped crest.
      const root=rim(0,.321,.417);
      const cusp=rim(s*.144,.335,.473);
      tri(root,tip,cusp,color,1.13);
      tri(root,cusp,edge,color,.87);
    }
  }
}

// A narrow stalk with a triangular section. The second perpendicular
// axis keeps the cross section open even on pendant, sideways shoots.
function shoot(g,path,radii) {
  const light=i=>.71+.65*i/(path.length-1);
  fairShoot(path,radii,(a,b,c,d,i)=>g.quad(a,b,c,d,stem,[light(i-1),light(i-1),light(i),light(i)]));
}
function stalk(g,a,b,r,taper=1) {
  shoot(g,[a,b],[r,r*taper]);
}

const greens=['#45743a','#608737','#6e913f','#436a38','#829d45'];
function leaf(g,p,t,length,width,lift,tint,detail,shoulder=false) {
  const start=[...p,0,0];
  // Each blade cups and twists about its own midrib. The two halves
  // share a curved spine so face smoothing never rounds the silhouette.
  // A fractional tissue code carries one stable wear value across the
  // blade. Its angle, colour and missing edge stay together in the wind.
  const wear=.5+.5*Math.sin(p[0]*111+p[2]*67+t*4.3), tissue=1+.48*wear;
  const roll=Math.sin(t*7+p[1]*13);
  // Carry the curling tip into the spine instead of kinking only
  // the last segment. Each side twists around the attached midrib.
  const spineAt=f=>[...radial(p,t+.16*f*roll,length*f,
    lift*f+width*((.59-.21*roll)*Math.sin(Math.PI*f)+(.73-1.69*wear)*f*f)),0,f];
  const tip=spineAt(1);
  if(detail) {
    let last=start, edges=[start,start];
    const light=f=>.46+.71*Math.sqrt(f);
    const flank=(f,s)=>light(f)*(.89+.16*f+s*.08*roll);
    for(let i=1;i<=4;i++) {
      const f=i/5, arc=Math.sin(Math.PI*f);
      const spine=spineAt(f);
      const next=[];
      for(const s of [-1,1]) {
        const side=s>0?1:0;
        const w=arc**.62*(1.21-.23*f);
        const rim=.078*Math.sin(13*f+s*t)-.41*wear*f+.57*(f-.19)*roll*s;
        const edge=[...radial(spine,t+.16*f*roll+s*Math.PI/2,width*w*(1+.1*roll*s),width*w*(.16+rim)),s*w,f];
        next.push(edge);
        if(i===1) g.tri(start,edge,spine,tint,[light(0),flank(f,s),light(f)],0,tissue);
        else g.quad(last,edges[side],edge,spine,tint,[light(f-.2),flank(f-.2,s),flank(f,s),light(f)],0,tissue);
        if(i===4) g.tri(spine,edge,tip,tint,[light(f),flank(f,s),light(1)],0,tissue);
      }
      last=spine; edges=next;
    }
    return;
  }
  const mid=spineAt(.48);
  for(const s of [-1,1]) {
    const side=t+s*Math.PI/2, shade=1+.11*s*roll;
    if (shoulder) {
      const flank=(f,w)=>[...radial(spineAt(f),side+.16*f*roll,width*w,
        width*(.22-.43*f*wear+.56*roll*s*f)),s*w,f];
      const a=flank(.32,1.06), b=flank(.71,1.01);
      g.tri(start,a,mid,tint,[.46,.79*shade,.92],0,tissue);
      g.tri(mid,a,b,tint,[.92,.79*shade,1.01*shade],0,tissue);
      g.tri(mid,b,tip,tint,[.92,1.01*shade,1.18],0,tissue);
      continue;
    }
    // A generous corner lets the fragment outline round the shoulders
    // of the four-triangle leaves between flowers.
    const edge=[...radial(mid,side,width*1.82,width*(.79*roll*s-.31)),s*1.82,.48];
    g.tri(start,edge,mid,tint,[.47,shade*.94,.91],0,tissue);
    g.tri(mid,edge,tip,tint,[.91,shade*.94,1.15],0,tissue);
  }
}

// The whorls of a rose turn inward at the heart. Open petunias have
// a broad five-lobed trumpet, dahlias many narrow rays. Tilt the flower
// in its own plane so the blooms can look sideways over a container.
function bloom(g,p,r,t,tilt,form,light) {
  g.beginFlower(p,form);
  const rose=form==='rose', peony=form==='peony', double=rose||peony||form==='dahlia';
  // Vary each flower without consuming the bed's random stream.
  const open = light && form!=='petunia' ? 1 : .58+.42*Math.abs(Math.sin(p[0]*71+p[2]*67+t*3));
  r *= open;
  const spike = form==='trumpet';
  const count=double?(light?10:rose?18:peony?16:23):spike?6:5;
  const axis=[Math.cos(t)*Math.sin(tilt),Math.cos(tilt),Math.sin(t)*Math.sin(tilt)];
  const across=[-Math.sin(t),0,Math.cos(t)];
  const forward=[axis[1]*Math.cos(t),-Math.sin(tilt),axis[1]*Math.sin(t)];
  const pt=(a,len,y)=>move(move(move(p,axis,y*r),forward,r*len*Math.cos(a)),across,r*len*Math.sin(a));
  if(form==='petunia') {
    // A continuous trumpet with five rounded lobes. Ribs run from the
    // narrow throat to the scallops. A newly opened tube is still rolled.
    const turn=t+.36*Math.sin(p[1]*31);
    const throat=[],lip=[],rim=[], segments=light?5:15, sides=light?5:10;
    const rise=.44+.44*(1-open);
    // Pigment belongs to a point on the corolla. Use the same value
    // on both sides of each join, including the throat and its ribs.
    const tube=(a,len,y,shade)=>{
      const v=[...pt(a,len,y),len*Math.cos(a-turn),len*Math.sin(a-turn),3];
      v.shade=shade;
      return v;
    };
    const wall=(x,y,z)=>g.tri(x,y,z,'#fff6da',[x.shade,y.shade,z.shade],.97,1);
    const apex=pt(turn,0,.294);
    for(let i=0;i<sides;i++) throat.push(tube(turn+tau*i/sides,.171,.206,light?.42:i%2?.58:.41));
    for(let i=0;i<segments;i++) {
      const a=turn+tau*i/segments;
      if (!light) lip.push(tube(a,.456+.025*Math.cos(5*(a-turn)),rise+.045*Math.cos(3*a-t),i%3?.99:.76));
      for(let j=0;j<2;j++) {
        const u=a+j*Math.PI/segments;
        const fold=Math.cos(5*(u-turn)), bend=Math.sin(2*u+t);
        // Unfold the lobes independently around the throat. The lip
        // extends beyond its shader outline even on the smaller lobes.
        const twist=.028*Math.sin(3*u+turn);
        rim.push(tube(u+twist,(light?1.115:1.048)+.059*fold+.022*bend,
          rise+.04-.105*fold+.123*bend+.038*Math.cos(7*u+turn)+.9*(1-open),1.19-.073*fold));
      }
    }
    for(let i=0;i<sides;i++) {
      // Separate the ovary's plain tissue from the petal UVs.
      const a=throat[i].slice(0,3), b=throat[(i+1)%sides].slice(0,3);
      g.tri(p,a,b,greens[1],[.68,.87,.87],0,1);
      g.tri(a,apex,b,'#945e43',[.39,.89,.49],.56,1);
    }
    if (light) {
      // Five throat segments meet ten at the margin. One connected
      // tube and closed fruit take 25 faces in place of 26 separate
      // petal and fruit faces. The same veins and shedding run on both.
      for(let i=0;i<sides;i++) {
        const j=(i+1)%sides, a=throat[i], b=throat[j];
        const l=rim[2*i], m=rim[2*i+1], n=rim[2*j];
        wall(a,l,m); wall(a,m,b); wall(b,m,n);
      }
      g.endFlower();
      return;
    }
    for(let i=0;i<5;i++) {
      const a=throat[2*i], b=throat[2*i+1], c=throat[(2*i+2)%10];
      const l=lip[3*i], m=lip[3*i+1], n=lip[3*i+2], o=lip[(3*i+3)%segments];
      wall(a,l,m); wall(a,m,b); wall(b,m,n); wall(b,n,c); wall(c,n,o);
    }
    for(let i=0;i<segments;i++) {
      const j=(i+1)%segments, l=lip[i], m=lip[j];
      const c=rim[2*i], d=rim[2*i+1], e=rim[2*j];
      wall(l,c,d); wall(l,d,m); wall(m,d,e);
      if(i%3===0) {
        const u=turn+tau*i/segments;
        const h=.45+.043*Math.sin(i*3);
        const filament=pt(u+.14,.128,h);
        // Tissue 5 drops with the anthers. The ovary below survives.
        g.tri(pt(u,.115,.226),pt(u+.39,.114,.226),filament,'#ffe899',1.3,0,5);
        // A single triangular support encloses the rounded pollen sacs.
        const anther=(x,y)=>[...pt(u+.14+.39*x,.128+.017*y,h+.048*y),x,y,4];
        g.tri(anther(-1.8,-1),anther(1.8,-1),anther(0,2),'#ffb011',[1.2,.94,1.56],0,1);
        // Narrow green sepals clasp the tube just above the stem.
        g.tri(pt(u-.46,.064,-.04),pt(u+.46,.064,-.04),pt(u,.31,.367),stem,1.32,0,1);
      }
    }
    // One longer style ends in a pale, two-lobed stigma.
    const top=pt(t,.023,.57);
    g.tri(pt(t,.034,.063),pt(t+Math.PI,.034,.063),top,'#eff49b',1.15,0,5);
    for(const a of [t,t+Math.PI]) {
      g.tri(top,pt(a,.068,.626),pt(a+1.17,.047,.651),'#fffccc',1.31,0,5);
    }
    g.endFlower();
    return;
  }
  for(let i=0;i<count;i++) {
    const f=double?i/count:0, a=double?2.39996*i:i*tau/count;
    const end=1-f*.78+(spike?.127*Math.cos(a):0);
    const curl=(rose ? .41+.68*f : peony ? .56+.19*Math.sin(5*a) : .38+.22*f)
      + .89*(1-open)+.061*Math.sin(17*a+t*5);
    const w=rose ? .74 : peony ? .86 : double ? .325 : spike ? .71 : .79;
    // A petal has a narrow foot and a wider, curled lip. UVs stay local
    // to the petal so each whorl can overlap its neighbours naturally.
    const plane=(x,y)=>{
      const lip=Math.max(0,y-.58);
      const bend=.115*x*x+.071*Math.sin(a*14+t)*x*y
        -lip*lip*open*(1-f)*(.84+.25*Math.cos(4*a+t));
      // A hood above the gladiolus throat, recurved lower tepals
      // below it. Inner rose petals turn around one another.
      const lean=rose ? .58*f*y*y : .062*y*Math.sin(a*7+t);
      const hood=spike ? (.28-.23*Math.cos(a))*y : 0;
      return [...pt(a+w*x*.8+lean,end*y,curl*y+bend+hood),x,y,2];
    };
    const base=plane(0,0), heart=plane(0,.49);
    const l=plane(-1.25,.57), m=plane(0,1.08), u=plane(1.25,.57);
    const shade=1.18-.65*f+.07*Math.cos(a);
    g.tri(base,l,heart,'#fff6de',[.34,shade,.84*shade],1,1);
    g.tri(base,heart,u,'#fff0d5',[.34,.84*shade,shade],1,1);
    if(light) {
      g.tri(heart,l,m,'#fff9ec',shade,1,1);
      g.tri(heart,m,u,'#fff9ec',shade,1,1);
    } else if (spike) {
      // Alternate the overlap at the lip. The sixth tepal comes from
      // one saved triangle per blade.
      if (i%2) {
        const ll=plane(-1.02,1.08);
        g.tri(heart,l,ll,'#fff4ea',shade,1,1);
        g.tri(heart,ll,m,'#fffdeb',shade,1,1);
        g.tri(heart,m,u,'#fff9eb',shade,1,1);
      } else {
        const rr=plane(1.02,1.08);
        g.tri(heart,l,m,'#fff4ea',shade,1,1);
        g.tri(heart,m,rr,'#fffdeb',shade,1,1);
        g.tri(heart,rr,u,'#fff9eb',shade,1,1);
      }
    } else {
      const ll=plane(-1.02,1.08), rr=plane(1.02,1.08);
      const rim=peony ? .77 : rose ? .941 : .924;
      g.tri(heart,l,ll,'#fff4ea',shade,rim,1);
      g.tri(heart,ll,m,'#fffdeb',[.84*shade,shade,1.24*shade],.98,1);
      g.tri(heart,m,rr,'#fff9eb',shade,rim,1);
      g.tri(heart,rr,u,'#fff1e4',shade,.99,1);
    }
  }
  if(spike) {
    // Three arched filaments beneath the upper hood.
    for(let i=0;i<(light?1:3);i++) {
      const a=Math.PI+(i-(light?0:1))*.63, joint=pt(a,.139,.38);
      g.tri(p,pt(a+.34,.107,.33),joint,'#fff1c9',1.23,0,1);
      g.tri(joint,pt(a-.17,.29,.54),pt(a+.13,.27,.58),'#ffb531',1.46,0,1);
    }
  } else if(!rose) for(let i=0;i<6;i++) {
    const a=i*tau/6, b=(i+1)*tau/6;
    g.tri(pt(a,.226,.165),pt(b,.226,.165),pt(0,0,.298),'#ffcf58',1.12,0,1);
  }
  g.endFlower();
}

// Sepals rise around the rolled corolla. The whole bud responds to one season tag.
function bud(g,p,t,r,form) {
  g.beginFlower(p,form);
  const tip=radial(p,t,.42*r,1.36*r);
  const ring=Array.from({length:5},(_,i)=>radial(radial(p,t,.19*r),t+i*tau/5,.46*r,.63*r));
  const rolled=form==='petunia' && ring.map((_,i)=>radial(radial(p,t,.29*r),
    t+i*tau/5+.48,.31*r,(1.12+.071*Math.cos(i*4+t))*r));
  for(let i=0;i<5;i++) {
    const j=(i+1)%5, a=ring[i], b=ring[j];
    g.tri(p,a,b,greens[1],[.57,.89,1.08],0,1);
    if (rolled) {
      // A twisted rim closes over the upper half of an unopened lateral.
      g.tri(a,b,rolled[i],'#e6cabd',[.62,.86,.92],.79,1);
      g.tri(b,rolled[j],rolled[i],'#ffe8cd',[.86,1.03,.92],.87,1);
      g.tri(rolled[i],tip,rolled[j],'#fff4dc',[.92,1.28,1.03],.92,1);
    } else g.tri(a,tip,b,'#f9ecd5',[.79,1.19,.83],.82,1);
    g.tri(p,radial(a,t+i*tau/5,.057*r,.24*r),b,greens[0],[.53,1.34,.79],0,1);
  }
  g.endFlower();
}

function potModel(urn,near,light) {
  const g=geometry(.559), rng=random(urn?271:917);
  vessel(g,urn,near,light);
  const center=[0,.559,0], count=near?(light?18:25):12;
  for(let i=0;i<count;i++) {
    const t=i*2.39996, spread=Math.sqrt((i+.5)/count);
    // Lower spreading shoots alternate with longer, upright ones.
    // Extend the last internode sideways so spent capsules sit just
    // outside the leaves instead of a line of identical vertical pegs.
    const lean=Math.sin(t*5.3+.4), load=.5+.5*Math.cos(i*3.67);
    const p=radial(center,t,spread*.275);
    const tip=radial(p,t+.59*lean,.038+.074*rng()+.078*load,.413-.23*spread**3+.06*rng()-.104*load);
    if(near) {
      const bend=radial(blend(p,tip,.55),t+1.68,.045*Math.cos(7*t),.022+.026*load);
      const neck=radial(blend(bend,tip,.64),t+.47*lean,-.009,.016*load);
      if(light) stalk(g,p,tip,.0044,.48);
      else shoot(g,[p,bend,neck,tip],[.0044,.0034,.00267,.00193]);
      const leaves=light?6:8;
      for(let j=0;j<leaves;j++) {
        const f=(j+.7)/(leaves+.18+.32*load);
        const upper=(f-.55)/.45;
        const base=light?blend(p,tip,f):f<.55?blend(p,bend,f/.55):
          upper<.64?blend(bend,neck,upper/.64):blend(neck,tip,(upper-.64)/.36);
        const len=(.079+.073*rng())*(1-.37*f**3), lift=.083*rng()-.041-.024*load+.032*f;
        // Smaller tilted leaves at the tip, broad shaded ones lower down.
        const angle=t+j*2.4+.43*Math.sin(i+7*j);
        leaf(g,base,angle,len,len*(.33+.081*Math.cos(5*angle)),lift,
          greens[(i+j)%5],!light&&(j>4||(i>17&&j>=2)),!light);
        if(!light && j===5 && i%4===1) {
          // A lateral emerges at a leaf node.
          const end=radial(base,t+1.32,.098,.062);
          stalk(g,base,end,.003,.67);
          bud(g,end,t+1.32,.023,'petunia');
        }
      }
      bloom(g,tip,.047+rng()*.024,t+.48*lean,.12+spread*.81+.63*load,'petunia',light);
    } else {
      leaf(g,p,t+.87,.21,.134,tip[1]-.581,greens[i%5],false);
      simpleHead(g,tip,.074);
    }
  }
  // Flowering runners roll over the edge of the bowl and hang down.
  if(near) for(let i=0;i<6;i++) {
    const t=i*tau/6+.28*rng(), r=urn?.397:.35;
    const start=radial(center,t,r*.60,-.008), bend=radial(center,t,r,.074);
    const drop=.174+.172*rng();
    const runner=[start,bend], radii=[.0055,.0049];
    let p=bend;
    for(let j=0;j<8;j++) {
      const a=t+(j%2?1.18:-1.18)+.43*Math.sin(j*5+t);
      leaf(g,p,a,.108-.023*j/8,.044,-.039+.028*Math.cos(t+j*7),greens[(i+j)%5],!light && j%2===0,!light);
      if(j===1 || j===5) {
        const bud=radial(p,t,.047);
        stalk(g,p,bud,.004);
        bloom(g,bud,.046,a*.28+t*.72,1.42,'petunia',light);
      }
      const f=(j+1)/8;
      const next=radial(bend,t+.4*f,.046*Math.sin(f*3.7),-drop*f);
      runner.push(next); radii.push(.0049-.0024*f);
      p=next;
    }
    shoot(g,runner,radii);
    bloom(g,p,.046,t-.23,1.84,'petunia',light);
  }
  return g.finish();
}

function simpleHead(g,p,r) {
  g.beginFlower(p);
  for(let i=0;i<4;i++) {
    g.tri(radial(p,i*tau/4,r),radial(p,(i+1)*tau/4,r),radial(p,0,0,r*.65),'#fff1cf',1.04,1,1);
  }
  g.endFlower();
}

// A tuft occupies about half a metre along and across a planted row.
// Undulating leaf heights keep neighbouring tufts from forming a plane.
function tuft(form,light) {
  const g=geometry(), rng=random(6315+form.length);
  const tall=form==='gladiolus', simple=form==='annual';
  const base=[0,.08,0], count=tall?3:simple?5:3;
  const leaves=light?7:13;
  for(let i=0;i<leaves;i++) {
    const a=i*2.39996, p=radial(base,a,.09);
    leaf(g,p,a,.4+.19*rng(),tall?.06:.19,tall?.4+.42*rng():.23+.22*rng(),greens[i%5],false);
  }
  for(let i=0;i<count;i++) {
    const a=i*tau/count+.29*rng(), h=.59+.21*rng()+(i===0?.082:0);
    const root=radial(base,a,.13);
    const end=radial(root,a,.09+.19*rng(),h);
    const bend=blend(root,end,.52);
    if(tall||light) stalk(g,root,end,.012);
    else {
      bend[0]+=.092*Math.cos(a+1.92);
      bend[2]+=.092*Math.sin(a+1.92);
      stalk(g,root,bend,.012);
      stalk(g,bend,end,.009);
    }
    const along=f=>f<.52?blend(root,bend,f/.52):blend(bend,end,(f-.52)/.48);
    for(let j=0;j<(light?4:7);j++) {
      const p=along((j+.3)/(light?5:8));
      leaf(g,p,a+j*2.4,.23+.15*rng(),tall?.042:.112,tall?.17:.024+rng()*.14,greens[(i+j)%5],!light && j>=4);
    }
    if(tall) {
      const n=light?3:5;
      for(let j=0;j<n;j++) {
        const p=blend(root,end,.54+.43*j/n);
        bloom(g,p,.124-.047*j/n,a+(j%2?-.76:.76),1.1,'trumpet',light);
      }
      leaf(g,end,a,.033,.028,.072,'#b6b34d',false);
    } else {
      bloom(g,end,simple?.116:.173,a,.37+.69*rng(),form,light);
      if(!light && i===0) {
        const node=along(.61), tip=radial(node,a+1,.23,.186);
        stalk(g,node,tip,.009);
        bud(g,tip,a+1,.083);
      }
    }
  }
  return g.finish();
}

// Ramblers on the outer uprights. Coiled leaders, lateral shoots and
// drooping tips share the beds' wind, colour and seasonal bloom model.
function climber(near,light) {
  const g=geometry(0), rng=random(215);
  const steps=near&&!light?57:30;
  let p=[0,0,.14];
  for(let i=1;i<=steps;i++) {
    const t=i/steps, a=t*tau*2.9;
    const tip=[.16*Math.sin(a),t*6,.16*Math.cos(a)];
    stalk(g,p,tip,.019-.011*t);
    if(i%2===0) {
      const side=i%4?1:-1, reach=side*(.15+.36*rng());
      const end=[tip[0]+reach,tip[1]+.18+.15*rng(),tip[2]+.21];
      stalk(g,tip,end,.009);
      const count=near&&!light?7:4;
      for(let j=0;j<count;j++) {
        const base=blend(tip,end,j/(count-1));
        leaf(g,base,a+j*2.4,.13+.10*rng(),.077,.08-.16*rng(),greens[(i+j)%5],false);
      }
      if(i%6===0) {
        if(near) bloom(g,end,.068,a,.55,'rose',light);
        else simpleHead(g,end,.075);
      }
    }
    p=tip;
  }
  return g.finish();
}

function middlePlant() {
  const g=geometry();
  for(let i=0;i<7;i++) {
    const a=i*2.4,p=radial([0,.065,0],a,.08);
    leaf(g,p,a,.46,.226,.38+.062*i,greens[i%5],false);
    if(i%2===0) simpleHead(g,radial(p,a,.27,.63+.032*i),.159);
  }
  return g.finish();
}

function bedModel(far) {
  const g=geometry(), rng=random(831);
  const corner=(i,h)=>[[.5,h,-.5],[.5,h,.5],[-.5,h,.5],[-.5,h,-.5]][i%4];
  // Both views share the coping and its actual inside edge. Only the
  // planting above the soil changes with the distance and the season.
  const rim=[0,1,2,3].map(i=>corner(i,.126+.006*Math.sin(i*8)));
  for(let i=0;i<4;i++) {
    // A light coping returns at every short end of a planted bed.
    // Raise it above the paving even when only the soil remains.
    const lip=(j,y)=>{ const [x,,z]=corner(j,0);return [x*1.019,y,z*1.09]; };
    g.quad(lip(i,0),lip(i,.214),lip(i+1,.214),lip(i+1,0),'#b8a78e');
    g.quad(lip(i,.214),corner(i,.214),corner(i+1,.214),lip(i+1,.214),'#eadfc5');
    g.quad(corner(i,.214),rim[i],rim[(i+1)%4],corner(i+1,.214),soil,[1,.52,.52,1]);
  }
  potSoil(rim,.14,true,(a,b,c,k)=>g.tri(a,b,c,soil,k));
  if(!far) return g.finish();
  // Share the canopy edges between distant clumps. Only the outer
  // leaves need to reach down inside the coping. All the green faces
  // belong to the seasonal planting, including those below the blooms.
  const rows=Array.from({length:4},(_,j)=>Array.from({length:15},(_,i)=>{
    const edge=!j || j===3 || !i || i===14;
    const x=i*.068-.476+.042*(rng()-.5), z=(j-1.5)*.295+.10*(rng()-.5);
    return [x,(edge?.29:.54)+.34*rng(),z];
  }));
  const foot=([x,,z])=>[x,.08,z];
  const shade=p=>.36+.96*p[1]+.21*Math.sin(33*p[0]+19*p[2]);
  const skirt=(u,v)=>g.quad(u,foot(u),foot(v),v,greens[0],[shade(u),.42,.42,shade(v)]);
  for(let j=0;j<3;j++) for(let i=0;i<14;i++) {
    const a=rows[j][i], b=rows[j+1][i], c=rows[j+1][i+1], d=rows[j][i+1];
    g.quad(a,b,c,d,greens[0],[shade(a),shade(b),shade(c),shade(d)]);
    if(i===0) skirt(a,b);
    if(i===13) skirt(c,d);
    if(j===0) skirt(d,a);
    if(j===2) skirt(b,c);
    // Centre each accent along a shared diagonal, then vary its
    // angle and spread to avoid repeated ranks of identical heads.
    const p=blend(a,c,.26+.48*rng()), angle=tau*rng(), r=.65+.47*rng();
    const edge=k=>[p[0]+.035*r*Math.cos(angle+k*tau/4),p[1]-.033,
      p[2]+.13*r*Math.sin(angle+k*tau/4)];
    const tip=[p[0],p[1]+.19*r,p[2]];
    for(let k=0;k<4;k++) g.tri(edge(k),tip,edge(k+1),'#ffecc8',[.59,1.16,.83],1,1);
  }
  return g.finish();
}

// Guide p. 78 places gladioli on the Science–Religion walk and at both
// bridge approaches. Pages 80–81 and 216 describe roses in the gardens
// at Horticulture. The varieties and allocation to individual beds are
// inferred. The smaller double flowers by Lincoln stand in for peonies.
function planting(e,n) {
  if((e<2010 && n<-3210 && n>-3490) || (n>-2950 && n<-2900)) return 'gladiolus';
  if(e>2300 && n<-3430 && n>-3580) return 'rose';
  if(n<-4590 && n>-4770) return 'peony';
  return n<-4770 && n>-4950?'dahlia':'annual';
}

function transform(e,y,n,angle,w,h,d) {
  const c=Math.cos(angle), s=Math.sin(angle);
  return new THREE.Matrix4().set(
    c*w,0,-s*d,e, 0,h,0,y, s*w,0,c*d,-n, 0,0,0,1);
}

// Compact instance buffers on camera moves. A site always has one
// furnishing instance, including before the first camera update. Only
// nearby beds emit individual plants, in separate shared batches.
export function createFairFlowers(rows,ground,confidence,detail,raised=[]) {
  const light=detail==='light', sites=[], batches=new Map(), meshes=[];
  const selected=rows.filter(([kind])=>kind==='planter'||kind==='urn'||kind==='flowerbed');
  for (const row of raised) if(row[0]==='vine'||row[0]==='flowerbed') selected.push(row);
  if(!selected.length) return {meshes,update(){}};
  const material=gardenMaterial(confidence,light);
  const depth = light ? null : new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking});
  const distance = light ? null : new THREE.MeshDistanceMaterial();
  for (const shadow of light ? [] : [depth, distance]) {
    shadow.onBeforeCompile = shader => fairPlantSeason(shader, {shadow:true});
    material.addEventListener('dispose', () => shadow.dispose());
  }
  function batch(name,model,amount=1) {
    if(!batches.has(name)) batches.set(name,{name,model,capacity:0});
    const b=batches.get(name);
    b.capacity+=amount;
    return b;
  }
  for(const [kind,e,n,h,yaw,tint,width,depth,base] of selected) {
    if(kind==='vine') {
      sites.push({e,n,reach:h,matrix:transform(e,base,n,yaw*Math.PI/180,1,h/6,1),
        color:new THREE.Color(tint),far:batch('vine',()=>climber(false,light)),
        near:batch('vine:rose',()=>climber(true,light))});
      continue;
    }
    const bed=kind==='flowerbed', angle=yaw*Math.PI/180;
    // A turn by whole flutes varies the orientation of the flower
    // heads between neighbouring pots without moving their relief.
    const spin=bed ? 0 : Math.round(e*13+n*21)%16*tau/16;
    const matrix=transform(e,base??(ground(e,n)-.012),n,angle+spin,bed?width:h,h,bed?depth:h);
    const color=new THREE.Color(tint??'#c94a43');
    if(!bed) color.multiplyScalar(.96+.115*Math.cos(e*2.052+n*1.491));
    const site={matrix,color,e,n,reach:bed?Math.hypot(width,depth)*.5:h};
    if(bed) {
      site.far=batch('flowerbed',()=>bedModel(true));
      site.near=batch('flowerbed:soil',()=>bedModel(false));
      const type=base===undefined?planting(e,n):'annual';
      const nx=Math.max(1,Math.round(width/.51)), nz=Math.max(1,Math.round(depth/.48));
      site.middle=batch('plants:middle',middlePlant,nx*nz);
      site.close=batch('plants:'+type,()=>tuft(type,light),nx*nz);
      const rng=random(Math.round(e*1183+n*2141));
      const col=width/nx, row=depth/nz, interval=Math.min(col,row);
      const c=Math.cos(angle),s=Math.sin(angle);
      site.plants=[];
      for(let j=0;j<nz;j++) for(let i=0;i<nx;i++) {
        const x=(i+.42+.16*rng())*col-width/2, z=(j+.42+.16*rng())*row-depth/2;
        const u=e+c*x-s*z, v=n-s*x-c*z, r=interval*(.95+.26*rng());
        const pose=transform(u,matrix.elements[13],v,tau*rng(),r,h*(.87+.18*rng()),r);
        const tone=color.clone().multiplyScalar(.79+.41*rng());
        site.plants.push({e:u,n:v,matrix:pose,color:tone});
      }
    } else {
      const urn=kind==='urn'||(e>2300 && n<-2980 && n>-3230)||(n<-3750 && n>-3850);
      site.far=batch(kind+(urn?':pedestal':''),()=>potModel(urn,false,light));
      site.near=batch(kind+(urn?':bowl':':clay'),()=>potModel(urn,true,light));
    }
    sites.push(site);
  }
  for(const b of batches.values()) {
    const mesh=new THREE.InstancedMesh(b.model(),material,b.capacity);
    mesh.name='context:fair:furnishing:'+b.name;
    mesh.count=0;
    mesh.receiveShadow=true;
    mesh.castShadow=!light && /:(bowl|clay|annual|gladiolus|dahlia|rose|peony)$/.test(b.name);
    if (mesh.castShadow) {
      mesh.customDepthMaterial = depth;
      mesh.customDistanceMaterial = distance;
    }
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    b.mesh=mesh;
    meshes.push(mesh);
  }
  function append({mesh},{matrix,color}) {
    mesh.setMatrixAt(mesh.count,matrix);
    mesh.setColorAt(mesh.count++,color);
  }
  function finish() {
    for(const mesh of meshes) {
      mesh.visible=mesh.count>0;
      if(!mesh.visible) continue;
      for(const attr of [mesh.instanceMatrix,mesh.instanceColor]) {
        attr.clearUpdateRanges();
        attr.addUpdateRange(0,mesh.count*attr.itemSize);
        attr.needsUpdate=true;
      }
      mesh.computeBoundingSphere();
    }
  }
  for(const site of sites) append(site.far,site);
  finish();
  let lastE=Infinity,lastN=Infinity,lastY=Infinity;
  function update(dt,camera) {
    if(!camera?.position) return;
    const e=camera.position.x,n=-camera.position.z;
    const y=camera.position.y??0;
    if((lastE-e)**2+(lastN-n)**2+(lastY-y)**2<2.25) return;
    lastE=e; lastN=n; lastY=y;
    for(const mesh of meshes) mesh.count=0;
    for(const site of sites) {
      const dy2=(site.matrix.elements[13]-y)**2;
      const d=(site.e-e)**2+(site.n-n)**2+dy2;
      if(d>((light?115:175)+site.reach)**2) continue;
      const near=d<((light?11:18)+site.reach)**2;
      append(near?site.near:site.far,site);
      if(near && site.plants) for(const p of site.plants) {
        append((p.e-e)**2+(p.n-n)**2+dy2<(light?4:6)**2?site.close:site.middle,p);
      }
    }
    finish();
  }
  return {meshes,update};
}
