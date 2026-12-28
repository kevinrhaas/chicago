// SPDX-License-Identifier: GPL-3.0-or-later
// T-4712. See FIRE-PROTECTION.md. Unit models face local -Z.
// These are physical street alarms, separate from the city's dispatch zones.
const red='#ad3629', edge='#762520', iron='#393635', enamel='#f0dfba';

export function streetAlarm({box,pole,light}) {
  pole(0,0,0,.075,.105,iron,.87);
  pole(0,0,.075,.14,.084,iron,.49);
  pole(0,0,.215,.42,.04,iron);
  pole(0,0,.635,.065,.047,edge,1.55);
  box(0,.70,0,.24,.028,.18,edge);
  box(0,.728,0,.218,.20,.16,red);
  box(0,.928,0,.255,.017,.193,edge);
  box(0,.945,0,.255,.055,.193,red,.23);
  // Bezel, recessed pull and a porcelain FIRE plate over the handle.
  box(0,.742,-.083,.19,.17,.01,edge);
  box(0,.750,-.091,.172,.15,.012,red);
  box(0,.767,-.098,.097,.074,.006,iron);
  for(const x of [-.028,.028]) box(x,.811,-.111,.012,.012,.03,enamel);
  box(0,.804,-.129,.076,.018,.012,enamel);
  box(0,.853,-.098,.15,.037,.006,enamel);
  const letters=['11101011100111','10001010100100','11001011100111','10001011000100','10001010100111'];
  for(const [i,line] of letters.entries()) for(const run of line.matchAll(/1+/g)){
    const width=run[0].length*.009;
    box((7-run.index)*.009-width/2,.881-i*.006,-.102,width,.006,.003,edge);
  }
  if(!light){
    for(const y of [.766,.868]) box(-.092,y,-.088,.018,.028,.026,iron);
    box(.07,.79,-.101,.012,.022,.013,'#c39d57');
    for(const y of [.08,.205,.63]) pole(0,0,y,.014,y<.1?.088:.05,red);
  }
}

export function hydrant({pole,tri,quad,light}) {
  // Metres. Lohr p. 251 gives one 4½-inch pumper and two 2½-inch hose
  // connections. The shoulders, cap lips and projecting nuts add to the bore.
  const sides=light?8:14;
  pole(0,0,0,.13,.186,iron,.91,sides);
  pole(0,0,.13,.044,.192,edge,1,sides);
  pole(0,0,.174,.57,.15,red,1,sides);
  pole(0,0,.744,.046,.191,edge,1,sides);
  pole(0,0,.79,.074,.18,red,.81,sides);
  pole(0,0,.864,.063,.146,red,.43,sides);
  pole(0,0,.927,.073,.042,iron,1,5);
  if(!light)for(let i=0;i<8;i++){
    const t=i*Math.PI/4;
    pole(.181*Math.cos(t),.181*Math.sin(t),.79,.027,.015,iron,1,6);
  }
  function outlet(dx,dz,inches){
    const r=inches*.0254/2;
    const point=(a,u,v)=>[a*dx-u*dz,.565+v,a*dz+u*dx];
    function section(a,b,radius,n,color){
      const at=(l,i)=>point(l,radius*Math.cos(i*2*Math.PI/n),radius*Math.sin(i*2*Math.PI/n));
      for(let i=0;i<n;i++){
        quad(at(a,i),at(b,i),at(b,i+1),at(a,i+1),color);
        tri(at(b,i+1),at(b,i),point(b,0,0),color);
      }
    }
    section(.103,.206,r+.019,sides,red);
    section(.206,.225,r+.03,sides,edge);
    section(.225,.251,r+.022,sides,red);
    section(.251,.287,.027,5,iron);
    if(light)return;
    // Hanging cap chain. Two crossed strips keep the sag visible from either side.
    const chain=[[.146,-.048],[.159,-.133],[.195,-.169],[.219,-.13],[.236,-r-.012]];
    for(let i=1;i<chain.length;i++){
      const [a,y]=chain[i-1],[b,z]=chain[i];
      for(const [j,k] of [[.005,0],[0,.005]])
        quad(point(a-j,-k,y),point(a+j,k,y),point(b+j,k,z),point(b-j,-k,z),iron);
    }
  }
  outlet(0,-1,4.5);
  for(const side of [-1,1])outlet(side,0,2.5);
}
