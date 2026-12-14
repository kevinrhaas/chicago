// Sanborn image 3, games and stalls from the bus station to the Lincoln
// Group. See STALLS.md for the Florida Show and stockade kiosk comparisons.
import { facadeFrame } from './exhibition-facades-1933.js';
import { signWriter } from './exhibition-signs-1933.js';

const ivory='#ffebc2', blue='#286372', red='#bf4936', gold='#e8aa40';
const wood='#865038', dark='#443331', shadow='#24252a', sill='#854632';
const mix=(a,b,t)=>a.map((v,i)=>v+t*(b[i]-v));

export function drawStalls(record,datum,bottom,api) {
  const {light,vertex,strip,slab,peak}=api;
  const frame=facadeFrame(datum,api), word=signWriter(datum,api);
  const y=h=>datum+h;
  // All twelve traces run clockwise. The display sides face the drive
  // except where the paired buildings turn in towards the game lanes.
  const walls=(p,draw)=>p.forEach((b,i)=>draw(frame(p[(i+1)%4],b),i));
  const course=(p,lo,hi,col)=>walls(p,f=>f.panel(0,f.w,lo,hi,col,0));
  const atGrade=bottom-datum;

  // A small blue-grey pyramid beside the log gateway on NBY 417270.
  function stockade(p) {
    const c=mix(p[0],p[2],.5);
    walls(p,({w,panel,ledge},j)=>{
      panel(0,w,atGrade,2.7,wood,0);
      const n=light?12:34;
      for(let i=0;i<n;i++)
        panel(w*i/n,w*(i+.95)/n,0,2.68,i%4?'#a8764c':'#bc895e',.024);
      if (j===0 || j===3) {
        panel(.7,w-.7,1,2.19,shadow,.047);
        panel(w/2-.06,w/2+.06,1,2.23,wood,.056);
        ledge(.52,w-.52,.91,1,dark,.08);
      }
    });
    const eaves=p.map(a=>mix(a,c,-.045));
    course(eaves,2.58,2.7,dark);
    peak([...eaves].reverse(),y(2.7),c,y(4.15),'#718d92');
  }

  // Front of the Florida Show. The ridge length and the little canopies
  // are estimates from a single photograph printed on two cards.
  function florida(p) {
    const f=frame(p[1],p[0]), {w,xy,panel,ledge}=f;
    const c=w/2, thatch='#99652d', straw='#ddaf63';
    course(p,atGrade,2.65,'#64422d');
    panel(.28,w-.28,.04,2.58,shadow,.04);
    for (const x of [.42,2.4,c-2.23,c+2.23,w-2.4,w-.42])
      ledge(x-.075,x+.075,.03,2.61,wood,.17);
    const mid=mix(p[0],p[2],.5);
    const base=p.map(v=>mix(v,mid,-.085));
    const ridge=[xy(c+1.58,-2.36),xy(c-1.58,-2.36)];
    const h=t=>y(2.65+3.16*t);
    for (let j=0;j<4;j++) {
      const a=base[(j+1)%4], b=base[j];
      const L=ridge[j===0||j===1?1:0], R=ridge[j===1||j===2?1:0];
      const edge=frame(a,b);
      const n=Math.ceil(edge.w/(light ? .52 : .121));
      for(let i=0;i<n;i++) {
        const u=i/n,v=(i+1)/n,col=[thatch,'#936531','#b78747','#bf914e','#a8793f'][i%5];
        const l=mix(a,b,u),r=mix(a,b,v);
        if (L===R) {
          vertex(l,h(0),col);vertex(r,h(0),col);vertex(L,h(1),col);
        } else strip(l,r,h(0),h(1),col,mix(L,R,v),mix(L,R,u));
        edge.panel(u*edge.w,v*edge.w,2.32-.035*(i%4),2.65,col,0);
      }
      for(const t of [.19,.4,.61,.82])
        strip(mix(a,L,t),mix(b,R,t),h(t)+.04,h(t)+.122,straw,mix(b,R,t+.026),mix(a,L,t+.026));
    }
    // Palm trunks rest against the wall. Fronds reach over the eaves.
    for (const s of [-1,1]) {
      const height=s>0?5.36:5.97;
      const stem=(t,j)=>{
        const r=.13-.071*t,a=j*Math.PI/3;
        return xy(c+s*(c-.38-1.04*t*t)+r*Math.cos(a),.21+.24*t+r*Math.sin(a));
      };
      for(let j=0;j<8;j++) {
        const a=j/8,b=(j+1)/8;
        for(let k=0;k<6;k++)
          strip(stem(a,k+1),stem(a,k),y(height*a),y(height*b),j%2?dark:wood,stem(b,k),stem(b,k+1));
      }
      for(let j=0;j<(light?5:11);j++) {
        const a=j*2.4, len=1.65+.28*(j%3);
        const point=(t,d)=>xy(c+s*(c-1.42)+t*len*Math.cos(a)-d*Math.sin(a),
          .45+t*len*Math.sin(a)+d*Math.cos(a));
        const high=t=>y(height+t*(1.7-3.05*t+.31*(j%4)));
        for(let k=0;k<5;k++) {
          const a=k/5,b=(k+1)/5;
          const size=t=>.08+.19*Math.sin(Math.PI*t)-.055*t;
          const col=['#445d31','#4e632e','#718141'][j%3];
          for(const side of [-1,1]) {
            const al=point(a,size(a)*side),ar=point(a,-size(a)*side);
            const bl=point(b,size(b)*side),br=point(b,-size(b)*side);
            strip(al,ar,high(a),high(b),col,br,bl);
          }
        }
      }
    }
    // The two lower flares flank the waist-high enclosure.
    for(const x of [c-3.52,c+3.52]) {
      const lip=[xy(x-1.05,.77),xy(x+1.05,.77),xy(x+1.05,-1),xy(x-1.05,-1)];
      peak(lip,y(2.07),xy(x,.32),y(2.66),straw);
      course([...lip].reverse(),1.9,2.07,thatch);
      ledge(x-.94,x+.94,.08,.94,'#645331',.32,wood);
      if (!light) for(let k=0;k<21;k++) {
        const d=x+k*.1;
        panel(d-1.05,d-.98,1.85-.045*(k%3),2.07,straw,.78);
        panel(d-1.04,d-.99,.16,.87+.037*(k%4),wood,.34);
      }
      ledge(x-.086,x+.086,.06,2.09,wood,.27);
    }
    for(const z of [.18,.89]) ledge(c-2.26,c+2.26,z,z+.09,straw,.29);
    for(let i=-2;i<=2;i++) {
      const x=c+i*1.1;
      panel(x-.045,x+.045,.1,1,dark,.31);
    }
    const sign=frame(xy(c-2.13,-1.25),xy(c+2.13,-1.25));
    sign.ledge(0,4.26,4.69,5.72,dark,.097);
    word(sign,'FLORIDA SHOW',.16,light?5.05:5.18,.31,ivory);
    if(!light) word(sign,'ALLIGATOR WRESTLING',.17,4.84,.194,ivory);
    const staff=frame(xy(c-.044,-2.36),xy(c+.044,-2.36));
    staff.ledge(0,.088,5.78,7.71,dark,.085);
    const flag=[xy(c-1.25,-2.41),xy(c-.69,-2.24),xy(c,-2.32)];
    for(let i=0;i<2;i++) {
      const level=y(7.1);
      strip(flag[i],flag[i+1],level,level+.49,blue);
      strip(flag[i+1],flag[i],level,level+.49,blue);
    }
  }

  function comfort({w,panel,ledge,...face},h,front) {
    panel(0,w,.02,.39,blue,.045);
    ledge(0,w,h-.17,h,ivory,.15,blue);
    const n=Math.floor(w/2.43);
    for(let i=0;i<n;i++) {
      const x=w*(i+.5)/n;
      if(front&&(i===1||i===n-2)) {
        panel(x-.93,x+.93,.01,2.43,blue,.08);
        panel(x-.76,x+.76,.03,2.24,shadow,.101);
        ledge(x-1.16,x+1.16,2.43,2.55,ivory,.61,blue);
      } else {
        panel(x-.78,x+.78,1.81,2.36,blue,.052);
        for(let k=0;k<(light?1:3);k++) {
          const z=1.85+k*.16;
          panel(x-.73,x+.73,z,z+.08,ivory,.069);
        }
      }
    }
    if(front) word(face,'TOILETS',w/2-1.62,2.74,.44,blue);
  }

  // The stripes, open counters and trim follow the small stands visible
  // in the southward street view. They do not identify individual tenants.
  function counter(f,h,tint,games,centre) {
    const {w,xy,ledge,panel}=f;
    const n=Math.max(2,Math.round(w/3.27)), step=w/n;
    const head=h-.74;
    panel(0,w,atGrade,1,tint,0);
    panel(0,w,1,head,shadow,-.48);
    panel(0,w,head,h,ivory,0);
    strip(xy(0),xy(0,-.48),y(1),y(head),wood);
    strip(xy(w,-.48),xy(w),y(1),y(head),wood);
    slab([xy(0),xy(w),xy(w,-.48),xy(0,-.48)],y(1),dark);
    strip(xy(w),xy(0),y(head),y(head),dark,xy(0,-.48),xy(w,-.48));
    ledge(0,w,.9,1,ivory,.22,sill);
    ledge(0,w,h-.12,h,tint,.14,dark);
    for(let i=0;i<n;i++) {
      const x=i*step;
      ledge(x,x+.105,.02,head,tint,.062);
      panel(x+.18,x+step-.18,.15,.79,ivory,.05);
      panel(x+.23,x+step-.23,.2,.74,tint,.069);
      const bands=light ? 2 : 6;
      for(let k=0;k<bands;k++) {
        const a=x+step*k/bands, b=x+step*(k+1)/bands;
        const c=k%2?ivory:tint;
        strip(xy(a,.68),xy(b,.68),y(head-.12),y(head+.31),c,xy(b),xy(a));
        panel(a,b,head-.27,head-.12,c,.68);
      }
      if (light && games) continue;
      if (!games) {
        panel(x+.2,x+step-.19,1.41,head-.16,'#435762',-.412);
        if(light) continue;
        for(const t of [.27,.5,.73]) {
          const u=x+step*t;
          panel(u-.023,u+.023,1.4,head-.14,ivory,-.39);
        }
        panel(x+.19,x+step-.18,head-.49,head-.44,ivory,-.36);
        panel(x+.29,x+.92,1.6,2.19,ivory,-.33);
        for(let k=0;k<4;k++)
          panel(x+.36,x+.85,1.68+k*.12,1.72+k*.12,tint,-.31);
        continue;
      }
      // Narrow prize shelves and painted hoops on the backs of the stalls.
      const mid=x+step/2;
      for (let k=-1;k<=1;k++) {
        const u=mid+k*.64;
        const col=[red,ivory,gold][(i+k+1)%3];
        const t=1.14+.17*((k+i+1)%3);
        panel(u-.17,u+.17,1,t,col,-.129);
        strip(xy(u-.17,-.26),xy(u-.17,-.129),y(1),y(t),sill);
        strip(xy(u+.17,-.129),xy(u+.17,-.26),y(1),y(t),sill);
        slab([xy(u-.17,-.129),xy(u+.17,-.129),xy(u+.17,-.26),xy(u-.17,-.26)],y(t),ivory);
        if (centre) {
          panel(u-.22,u+.22,1.79,2.22,col,-.38);
          panel(u-.15,u+.15,1.85,2.16,ivory,-.34);
        } else {
          const pt=(j,r)=>[xy(u+r*Math.cos(j*Math.PI/6),-.36),y(2+r*Math.sin(j*Math.PI/6))];
          for(let j=0;j<12;j++)
            for (const [l,r] of [[j,.26],[j+1,.26],[j,.21],[j,.21],[j+1,.26],[j+1,.21]])
              vertex(...pt(l,r),col);
        }
      }
    }
    ledge(w-.105,w,.02,head,tint,.062);
  }

  const games=record.id==='midway_games', lincoln=record.id==='lincoln_drive_booths';
  const wash=record.id==='midway_washrooms';
  for (const [i,{pts:p,height_m:h,wall,roof}] of record.parts.entries()) {
    if(lincoln&&i===4) { stockade(p); continue; }
    if(lincoln&&i===0) { florida(p); continue; }
    const tint=(games?[red,blue,'#9d3a33']:[blue,red,'#337262',red])[i];
    slab(p,y(h),roof);
    walls(p,(f,j)=>{
      const {w,panel,ledge}=f;
      const display=games ? (j===0&&i!==2)||(j===2&&i!==0) : j===(lincoln&&i===3?2:0);
      if (!wash&&display) {
        counter(f,h,tint,games,i===1);
        return;
      }
      panel(0,w,atGrade,h,wall,0);
      if(wash) { comfort(f,h,j===0); return; }
      ledge(0,w,h-.12,h,tint,.14,dark);
      panel(0,w,.04,.32,tint,.046);
      if (games&&j===3) {
        const n=Math.floor(w/1.57);
        for (let k=0;k<n;k++) {
          const x=w*(k+.5)/n;
          panel(x-.57,x+.57,.48,h-1.26,tint,.065);
          panel(x-.52,x+.52,.53,h-1.31,ivory,.082);
          panel(x-.41,x+.41,.68,h-1.46,k%2?blue:red,.098);
          panel(x-.32,x+.32,.92,h-1.7,gold,.112);
        }
        ledge(.17,w-.17,h-1.13,h-.18,tint,.087);
        if (i!==1) word(f,'GAMES',w/2-1.49,h-.94,.58,ivory);
        if(i===1) panel(.53,w-.53,h-.69,h-.56,ivory,.115);
      } else if (w>4) {
        panel(w/2-.52,w/2+.52,.03,2.09,sill,.047);
        panel(w/2-.405,w/2+.405,.16,1.95,tint,.063);
      }
    });
  }
}
