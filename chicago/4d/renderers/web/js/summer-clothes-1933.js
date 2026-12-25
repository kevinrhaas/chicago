// SPDX-License-Identifier: GPL-3.0-or-later
// July day clothes. The short jackets, light shirts, high-waisted trousers,
// patterned skirts and handbags follow the Midway photograph (LOC 2017658565).
// The individual outfits, colours and job-specific trims are reconstructions.
import * as THREE from 'three';

const ivory=0xf5ebd6, linen=0xe7ddd0, bone=0xe9e5db, coal=0x22222a, oxblood=0x502c26,
  welt=0x382c27, brass=0xc69c57, snow=0xfff9e9;
const mix=(a,b,f)=>new THREE.Color(a).lerp(new THREE.Color(b),f).getHex();

// The batched renderer takes the same pieces for every figure. Build in
// metres, +Z forward, with the left of the wearer at positive X.
export function summerClothes({part,role,sex,child,variant,skin,cloth,accent,light}){
  // 'usher' is the information guide in the June visitor account.
  // 'guide' is the Enchanted Island wooden soldier in the official guide.
  const police=role==='police',soldier=role==='guide',usher=role==='usher';
  if(soldier||police)cloth=0xb6332a;
  if(usher)cloth=0x535f67;
  const female=sex==='f', visitor=role==='visitor', food=role==='vendor'||role==='waiter',
    work=role==='grounds', formal=police||soldier||usher||role==='operator'||role==='ticket',
    jacket=(!female||police||soldier) && !child && (formal || role==='waiter' ||
      (visitor && [0,1,3,5,6,8,10].includes(variant))),
    dress=female&&!work&&!police&&!soldier, print=dress&&visitor&&variant%3===1,
    short=child||(!jacket&&(dress||food||work||variant%3!==0)),
    trouser=police||soldier||role==='waiter'?coal:role==='vendor'?0x3a4149:
      visitor&&jacket&&variant===6?linen:cloth,
    blouse=work?mix(cloth,ivory,.32):(!female&&visitor&&!jacket?[ivory,0xc8d4dd,bone][variant%3]:cloth),
    trim=police?0x18395d:accent, piped=light?6:10,
    shoes=(work || formal)?coal:variant%3===0?oxblood:variant%3===1&&visitor?linen:female&&visitor?0x9a7350:0x302829,
    hose=mix(skin,0xb98261,.22);
  const batches=new Map(), materials=new Map();
  // Build a single indexed surface per colour on each moving piece.
  let group;
  function on(name) {
    if(!batches.has(name))batches.set(name,new Map());
    group=batches.get(name);
  }
  function mesh(c){
    if(!group.has(c))group.set(c,{p:[],i:[]});
    return group.get(c);
  }
  function face(c,points){
    const {p,i}=mesh(c), start=p.length/3;
    for(const v of points)p.push(...v);
    for(let j=2;j<points.length;j++)i.push(start,start+j-1,start+j);
  }
  // Rows run from top to bottom. Duplicate the end caps so shoulders,
  // turned cuffs and soles retain their edges under smooth shading.
  function shell(c,rings){
    const {p,i}=mesh(c), n=rings[0].length;
    for(let k=0;k<rings.length;k++){
      const start=p.length/3;
      for(const v of rings[k])p.push(...v);
      if(k)for(let j=0;j<n;j++){
        const a=start+j, b=start+(j+1)%n;
        i.push(a-n,a,b,b,b-n,a-n);
      }
    }
    face(c,rings[0]);
    face(c,rings.at(-1).slice().reverse());
  }
  // [height, half width, half depth, centre X, centre Z]. Record
  // the profile for the separate pieces of cloth sewn over the front.
  function cut(c,rows,n=piped,shape){
    const rings=rows.map(([h,w,r,x=0,z=0],k)=>Array.from({length:n},(_,j)=>{
      const a=j*Math.PI*2/n;
      const p=[x+w*Math.sin(a),h,z+r*Math.cos(a)];
      return shape?shape(p,a,k):p;
    }));
    shell(c,rings);
    return rings;
  }
  // Interpolate trim on the garment profile, including on the light tier.
  function front(rings,x,y,lift=.003){
    const dir=x<0?-1:1,n=rings[0].length;
    let r=1;
    while(r+1<rings.length && rings[r][0][1]>y)r++;
    const a=rings[r-1], b=rings[r],t=Math.max(0,Math.min(1,(a[0][1]-y)/(a[0][1]-b[0][1])));
    const edge=j=>a[j][0]+(b[j][0]-a[j][0])*t;
    let j=0, k=(n+dir)%n;
    for(let l=1;l<n/4 && Math.abs(edge(k))<Math.abs(x);l++) {j=k;k=(k+n+dir)%n;}
    const u=Math.max(0,Math.min(1,(x-edge(j))/(edge(k)-edge(j))||0));
    const z=(a[j][2]+(a[k][2]-a[j][2])*u)*(1-t)+(b[j][2]+(b[k][2]-b[j][2])*u)*t;
    return [x,y,z+lift];
  }
  // A rectangular panel crossing an arched surface needs intermediate
  // points, otherwise its corners stand proud but the middle sinks in.
  function panel(rings,c,rows,lift=.003){
    const n=Math.ceil(Math.max(...rows.map(([,a,b])=>Math.abs(b-a)))/.048);
    for(let j=0;j<n;j++){
      const pair=([y,a,b])=>[j,j+1].map(k=>front(rings,a+(b-a)*k/n,y,lift));
      let [a,b]=pair(rows[0]);
      for(const row of rows.slice(1)){
        const [d,e]=pair(row);
        face(c,[a,d,e,b]);a=d;b=e;
      }
    }
  }
  function stud(c,[x,y,z],r){
    face(c,[[x-r,y,z],[x,y-r,z],[x+r,y,z],[x,y+r,z]]);
  }
  // Block-printed sprigs. Use the two local fabric directions so even
  // the print along a pleat lies flat and follows the cut of the skirt.
  function flowers(rings,spacing){
    const n=rings[0].length, petal=mix(ivory,cloth,.18);
    for(let i=1;i<rings.length;i++){
      const a=rings[i-1],b=rings[i],count=Math.round((a[0][1]-b[0][1])/spacing);
      for(let j=0;j<n;j++){
        const k=(j+1)%n;
        for(let l=0;l<count;l++){
          const t=(l+((i+j)%2 ? .7:.3))/count;
          const f=(i+j+l)%2 ? .3:.7;
          const centre=b[j].map((v,m)=>(1-f)*(v*t+a[j][m]*(1-t))+f*(b[k][m]*t+a[k][m]*(1-t)));
          const a0=(j+.5)*Math.PI*2/n;
          const point=(u,v)=>[centre[0]+.003*Math.sin(a0)+u*Math.cos(a0),centre[1]+v,
            centre[2]+.003*Math.cos(a0)-u*Math.sin(a0)];
          face(petal,[point(-.005,.003),point(-.004,-.005),point(.006,-.001),point(.002,.006)]);
          if(!light)face(trim,[point(.001,-.006),point(.004,-.01),point(.009,-.007)]);
        }
      }
    }
  }

  on('torso');
  cut(skin,[[1.546,.058,.061,0,.012],[1.478,.061,.063,0,.009],[1.413,.079,.074]],piped);
  const tw=dress ? .14:.159, td=dress ? .105:.124, chest=dress ? .173:.192;
  const top=cut(blouse,[
    [1.481,.071,.071,0,.009],[1.457,.123,.082],[1.427,chest,.097],
    [1.393,chest+.011,.116],[1.326,chest+.009,dress ? .138:.133,0,.01],
    [1.253,chest,.136,0,.009],[1.158,tw+.012,td+.006,0,.007],
    [1.08,tw+.007,td+.007,0,.006],[1.042,tw,td,0,.006],
    ...(jacket?[[.974,.19,.146],[.907,.206,.154,0,-.007],[.866,.209,.161,0,-.01]]:
      [[1.028,tw+.005,td+.003,0,.004]])],light?12:18);
  if(print)flowers(top.slice(2,-1),light ? .097:.049);
  const neckwear=food||child;
  const tie=!soldier&&!work&&!dress&&!neckwear&&(formal||variant%4!==3);
  const lapel=mix(blouse,coal,.25);
  if(jacket&&!soldier){
    panel(top,police?0xaacadd:ivory,[[1.473,-.072,.072],[1.437,-.082,.082],[1.394,-.073,.073],
      [1.326,-.058,.058],[1.253,-.039,.039],[1.18,-.006,.006]],.004);
    for(const s of [-1,1]){
      const left=(a,b)=>s>0?[a,b]:[-b,-a];
      panel(top,lapel,[[1.458,...left(.058,.093)],[1.411,...left(.061,.139)],
        [1.389,...left(.062,.096)],[1.372,...left(.057,.139)],
        [1.326,...left(.05,.112)],[1.253,...left(.034,.07)],[1.154,...left(0,.004)]],.007);
      panel(top,mix(blouse,coal,.42),[[1.026,...left(.074,.156)],[1.003,...left(.074,.156)]],.011);
    }
    for(const h of [1.148,1.065,.98])stud(formal?brass:coal,front(top,.006,h,.008),.01);
    if(!light){
      panel(top,lapel,[[1.154,-.002,.002],[1.042,-.002,.002],[.974,-.002,.002],[.866,-.002,.002]]);
      if(!formal)panel(top,ivory,[[1.324,.112,.146],[1.302,.089,.148]],.014);
      if(!formal)panel(top,lapel,[[1.306,.084,.154],[1.285,.087,.154]],.016);
    }
  } else if(!light && !dress&&!soldier) {
    panel(top,mix(blouse,coal,.15),[[1.39,-.002,.002],[1.326,-.002,.002],[1.253,-.002,.002],
      [1.158,-.002,.002],[1.075,-.002,.002]]);
    panel(top,mix(blouse,coal,.12),[[1.321,.068,.136],[1.255,.069,.133],[1.238,.091,.105]],.01);
    for(const h of [1.355,1.285,1.215,1.145,1.075])stud(ivory,front(top,.003,h,.007),.006);
  }
  // A contrasting turned collar and an actual knotted four-in-hand.
  const collar=food?ivory:police?0xbad5e8:soldier?brass:ivory;
  cut(collar,[[1.498,.071,.079,0,.011],[1.475,.097,.088,0,.008],
    [1.464,.118,.094,0,.008]],light?10:14);
  if(!soldier)for(const s of [-1,1]){
    const left=(a,b)=>s>0?[a,b]:[-b,-a];
    panel(top,collar,[[1.473,...left(.003,.068)],[1.44,...left(.024,dress ? .097:.081)],
      [1.416,...left(.039,dress ? .116:.088)],[dress?1.385:1.404,...left(.048,.05)]],.011);
  }
  if(tie){
    panel(top,trim,[[1.463,-.022,.022],[1.433,-.013,.013],[1.423,-.011,.011],
      [1.393,-.012,.012],[1.326,-.017,.017],[1.253,-.021,.021],
      ...(jacket?[[1.18,-.004,.004]]:[[1.158,-.028,.028],[1.097,-.032,.032],[1.068,-.002,.002]])],.008);
  } else if(neckwear || (dress && !work && variant%2===0)){
    for(const s of [-1,1]){
      const bow=[[0,1.437],[.053,1.46],[.06,1.408],[0,1.421]].map(([x,y])=>front(top,x*s,y,.013));
      face(trim,s>0?bow.reverse():bow);
    }
    stud(mix(trim,coal,.24),front(top,0,1.428,.017),.016);
  }
  if(!jacket){
    const belt=food?snow:dress?accent:welt;
    cut(belt,[[1.06,tw+.014,td+.017,0,.006],[1.023,tw+.015,td+.016,0,.006]],light?12:20);
    if(!dress)cut(trouser,[[1.025,.164,.127,0,.005],[.979,.176,.122],
      [.92,.18,.12,0,-.003],[.875,.165,.106,0,-.009],[.814,.092,.08,0,-.011]],light?10:16);
    if(!food) {
      const z=td+.025;
      face(brass,[[-.022,1.056,z],[-.022,1.028,z],[.022,1.028,z],[.022,1.056,z]]);
      face(belt,[[-.016,1.051,z+.002],[-.016,1.033,z+.002],[.016,1.033,z+.002],[.016,1.051,z+.002]]);
    }
  }
  if(police){
    // Lohr pp. 193–194. Sam Browne waist and shoulder straps.
    const leather=0x66402c;
    cut(leather,[[1.088,.177,.139,0,.006],[1.027,.183,.149,0,.006]],light?12:20);
    const latch=front(top,0,1.058,.027);
    stud(brass,latch,.027);
    const edges=[[1.453,.092],[1.427,.105],[1.39,.09],[1.325,.062],[1.25,.017],[1.156,-.05],[1.069,-.105]];
    panel(top,leather,edges.map(([h,x])=>[h,x-.02,x+.02]),.014);
    const back=edges.map(([h,x])=>[h,x-.02,x+.02]);
    for(let j=1;j<back.length;j++){
      const points=([h,a,b])=>[a,b].map(x=>[x,h,-front(top,x,h,.004)[2]]);
      face(leather,[...points(back[j-1]),...points(back[j]).reverse()]);
    }
    const [x,y,z]=front(top,.116,1.281,.009);
    for(const sign of [-1,1]){
      face(brass,[[x,y+.024*sign,z],[x-.021*sign,y-.012*sign,z+.012*sign],[x+.021*sign,y-.012*sign,z-.012*sign]]);
    }
  }else if(soldier){
    for(const y of [1.372,1.307,1.241,1.175,1.109]){
      for(const s of [-1,1]){
        panel(top,brass,[[y+.005,Math.min(0,s*.084),Math.max(0,s*.084)],
          [y-.005,Math.min(0,s*.084),Math.max(0,s*.084)]],.013);
        stud(ivory,front(top,s*.084,y,.016),.011);
      }
    }
    cut(ivory,[[1.073,.177,.139,0,.006],[1.025,.186,.15,0,.006]],light?12:20);
    stud(brass,front(top,0,1.052,.028),.024);
  }else if(formal){
    const p=front(top,.111,1.278,.013);
    stud(brass,p,.021);stud(0x264064,[p[0],p[1],p[2]+.002],.013);
  }

  if(role==='vendor'&&!dress){
    // The apron hangs in front of both legs. Give it the same support
    // and motion as a dress hem, with a straight bound lower edge.
    on('skirt');
    const apron=[[1.04,.147,.157],[.944,.169,.154],[.823,.177,.145],
      [.667,.179,.139],[.554,.18,.143],[.538,.18,.142]];
    const n=light?6:12;
    const point=([h,w,z],i)=>{
      const t=i*2/n-1;
      return [w*t,h,z-.053*t*t+.004*Math.sin(t*9)];
    };
    for(let j=1;j<apron.length;j++){
      const a=apron[j-1],b=apron[j];
      for(let i=0;i<n;i++)face(j===apron.length-1?linen:snow,
        [point(a,i),point(b,i),point(b,i+1),point(a,i+1)]);
    }
  }
  const hem=child ? .493:.312+(variant%3)*.026;
  if(dress){
    on('skirt');
    const skirt=cut(cloth,[[1.04,.141,.106,0,.006],[.97,.177,.137],
      [.886,.195,.148,0,-.01],[.769,.2,.153,0,-.01],[.596,.201,.171],
      [hem+.037,.223,.213],[hem,.226,.22]],light?14:32,
      ([x,y,z],a)=>{
        const flare=(1.04-y)*.027*Math.cos(a*(light?5:9));
        return [x+Math.sin(a)*flare,y,z+Math.cos(a)*flare];
      });
    if(print)flowers(skirt,light ? .096:.063);
    if(food){
      // White apron over the front gore and a bound edge.
      const rows=[[1.037,-.12,.12],[.97,-.166,.166],[.886,-.18,.18],
        [.769,-.185,.185],[.596,-.181,.181],[hem+.091,-.195,.195]];
      for(let j=0;j<10;j++)panel(skirt,snow,rows.map(([h,a,b])=>[h,a+(b-a)*j/10,a+(b-a)*(j+1)/10]),.016);
    }
  }
  for(const s of [-1,1]){
    const side=s===1?'L':'R',x=s*.095;
    on('thigh'+side);
    if(dress){
      cut(child?skin:hose,[[.79,.07,.069,x],[.544,.055,.058,x,.008],[.471,.049,.045,x,.009]],light?5:8);
    } else {
      // Deep pleats at the high waist lead into wide trouser legs.
      cut(trouser,[[1.035,.081,.096,x*.81],[.928,.094,.107,x*.87,-.007],[.798,.096,.116,x*.94,-.013],
        [.71,.091,.105,x,-.007],[.582,.083,.093,x,.006],
        [child ? .551:.46,.082,.087,x,.009]],light?8:12,([px,y,z],a)=>[px,y,z+(a===0 ? .006:0)]);
      if(child)cut(skin,[[.57,.055,.056,x],[.461,.05,.051,x,.009]],light?6:8);
      if(police){
        const edges=[[.91,.082,-.007],[.797,.094,-.013],[.71,.093,-.007],[.582,.086,.006],[.463,.085,.009]];
        for(let j=1;j<edges.length;j++){
          const ends=([h,w,z])=>[[x+w*s,h,z-.011*s],[x+w*s,h,z+.011*s]];
          face(0xffc539,[...ends(edges[j-1]),...ends(edges[j]).reverse()]);
        }
      }
    }
    on('calf'+side);
    if(dress||child){
      cut(child?skin:hose,[[.516,.05,.051,x,.007],[.456,.052,.056,x],
        [.37,.056,.067,x,-.018],[.295,.047,.055,x,-.022],
        [.151,.029,.036,x,-.016],[.063,.032,.044,x,-.008]],light?6:10);
      if(child)cut(ivory,[[.236,.047,.057,x,-.02],[.206,.044,.051,x,-.018],[.152,.035,.04,x,-.016],[.07,.037,.047,x,-.008]],light?6:10);
    } else {
      cut(trouser,[[.528,.081,.086,x,.01],[.466,.082,.09,x,.006],[.372,.079,.089,x],
        [.206,.076,.083,x,-.01],[.154,.081,.083,x,.002],[.1,.078,.087,x,.012]],light?8:12);
      cut(mix(trouser,coal,.15),[[.142,.083,.091,x,.005],[.099,.084,.093,x,.012]],light?8:12);
      if(police){
        const edges=[[.51,.083,.009],[.36,.081,0],[.19,.079,-.004],[.144,.085,.006],[.1,.086,.012]];
        for(let j=1;j<edges.length;j++){
          const ends=([h,w,z])=>[[x+w*s,h,z-.011*s],[x+w*s,h,z+.011*s]];
          face(0xffc539,[...ends(edges[j-1]),...ends(edges[j]).reverse()]);
        }
      }
    }
    // Narrow heel and turned-out toe. Insoles and welt are distinct
    // from the leather upper so there is a readable sole at ground.
    const foot=(c,rows)=>cut(c,rows.map(([y,w,z,r])=>[y,w,r,x,z]),light?8:12,
      ([a,y,b])=>[a+s*.073*b,y,b]);
    if(dress)foot(welt,[[.056,.034,-.021,.04],[0,.029,-.024,.034]]);
    foot(welt,[[dress ? .049:.036,.049,.05,.125],[.016,.046,.07,.108]]);
    foot(welt,[[.02,.05,.111,.076],[.001,.047,.11,.073]]);
    if(!dress)foot(welt,[[.041,.042,-.014,.062],[.001,.039,-.018,.054]]);
    foot(shoes,[[dress ? .079:.124,.036,-.005,.054],[.076,.046,.02,.089],
      [.063,.048,.047,.116],[.049,.052,.057,.127],[.018,.051,.061,.125]]);
    if(!light){
      const toecap=mix(shoes,coal,.18);
      foot(toecap,[[.061,.041,.125,.036],[.042,.05,.123,.063],[.025,.048,.122,.064]]);
      if(dress){
        foot(shoes,[[.135,.033,-.014,.041],[.123,.034,-.014,.043]]);
      }else for(let i=0;i<3;i++){
        const z=.054+i*.016, y=.115-i*.012;
        face(welt,[[x-.017,y,z],[x-.016,y-.004,z+.004],[x+.027,y-.004,z+.004],[x+.026,y,z]]);
      }
    }
    on('upperArm'+side);
    // Rounded sleeve heads overlap the shoulder at the arm joint.
    const arm=(c,rows,n=piped)=>cut(c,rows.map(([y,w,r,cx,z])=>{
      const lift=Math.max(0,Math.min(1,(y-1.12)/.27));
      return [y,w*(1-(dress ? .13:.06)*lift),r,(cx-lift*(dress ? .025:.007))*s,z];
    }),n);
    const livery=soldier||police||usher;
    arm(blouse,[[1.434,.022,.037,.178],[1.422,.046,.061,.185],[1.404,.06,.075,.192],
      [1.36,.062,.072,.202],[1.286,.056,.066,.216],
      [short?1.23:1.152,.051,.059,.227,-.008],
      [short?1.214:1.073,.048,.056,.233,-.011]]);
    if(short){
      arm(dress?collar:mix(blouse,ivory,.24),[[1.245,.057,.068,.227,-.006],[1.208,.055,.065,.231,-.009]]);
      arm(skin,[[1.237,.042,.046,.229,-.008],[1.122,.04,.043,.234,-.012],[1.078,.036,.039,.235,-.008]]);
    }
    if(usher){
      // The fair guides wore a red arrow pointing down from the shoulder.
      const stripe=[[1.419,.013,.236],[1.397,.013,.247],[1.366,.013,.256],[1.311,.013,.263],
        [1.309,.034,.263],[1.266,.002,.269]];
      const edge=([y,w,d])=>[[s*d,y,-s*w],[s*d,y,s*w]];
      for(let j=1;j<stripe.length;j++)face(0xb92721,[...edge(stripe[j-1]),...edge(stripe[j]).reverse()]);
    }
    on('forearm'+side);
    arm(short?skin:blouse,[[1.132,.038,.046,.235,-.012],[1.08,.043,.049,.235,-.009],
      [.994,.043,.049,.241],[.925,.035,.044,.246,.005],[.865,.032,.036,.251,.009]]);
    if(!short){
      arm(livery?brass:blouse,[[.908,.046,.051,.248,.004],[.875,.043,.048,.25,.009]]);
      arm(ivory,[[.887,.038,.042,.249,.005],[.853,.036,.041,.252,.011]]);
    }
    // A thumb on the leading edge, a cupped palm, fingers in repose.
    arm(skin,[[.88,.026,.033,.252,.01],[.824,.029,.042,.252,.014],
      [.783,.023,.044,.253,.016],[light ? .72:.758,.019,.036,.251,.015]],light?6:8);
    arm(skin,[[.836,.012,.015,.24,.036],[.796,.015,.017,.235,.057],
      [.767,.009,.01,.228,.058]],light?5:6);
    if(!light)for(let j=0;j<4;j++){
      const z=.045-j*.019,end=[.71,.701,.708,.723][j];
      arm(skin,[[.78,.014,.011,.254,z],[end+.025,.011,.01,.252,z],
        [end+.005,.009,.009,.241,z],[end,.005,.007,.234,z]],6);
    }
    if(dress&&visitor&&!child&&variant%3!==0&&side==='L'){
      const leather=variant%2?oxblood:coal;
      for(const t of [-1,1]){
        arm(leather,[[.769,.008,.009,.269,.012],[.727,.008,.009,.281,.068*t],
          [.646,.009,.01,.284,.098*t]],light?5:7);
      }
      arm(leather,[[.668,.018,.106,.286],[.637,.044,.122,.294],
        [.551,.052,.141,.299],[.52,.04,.119,.3]]);
      arm(brass,[[.675,.021,.107,.286],[.66,.024,.11,.286]],6);
    }
  }
  for(const [name,colors] of batches)for(const [color,{p,i}] of colors){
    // The portable rig's head pitches at 1.504 m. Roll clothing
    // away from its chin, retaining full width at the shoulder seam.
    if(name==='torso' && color!==skin)for(let j=0;j<p.length;j+=3){
      const y=p[j+1],x=Math.abs(p[j]);
      p[j+1]-=.023*THREE.MathUtils.smoothstep(y,1.335,1.477)*
        (1-THREE.MathUtils.smoothstep(x,.092,.168));
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
    g.setIndex(i);
    g.computeVertexNormals();
    if(!materials.has(color))materials.set(color,new THREE.MeshStandardMaterial({color,roughness:.81}));
    part(name).add(new THREE.Mesh(g,materials.get(color)));
  }
}
