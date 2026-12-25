// One of L. Stieringer's two electric fountains. The terrace projects into
// the Grand Basin (+Z), with the two entrances towards the upper walk.
const STONE = '#d7c7ad', TRIM = '#efe4cd', SHADE = '#b3a285', IRON = '#514e44';
const D = Math.PI / 12;
const polar = (a, r, y) => [Math.sin(a) * r, y, Math.cos(a) * r];

function terrace(g, light) {
  const sides = light ? 24 : 48;
  const origin = [0,0,0];
  if (!light) {
    g.lathe(origin, [[-3.2,15.28],[.2,15.28]], '#8d8472', sides);
    // Pale coping on either side of the walking surface.
    g.lathe(origin, [[1.645,15.5],[1.645,14.59]], TRIM, sides);
    g.lathe(origin, [[1.645,14.59],[1.645,9.42]], STONE, sides);
    g.lathe(origin, [[1.645,9.42],[1.645,9.144]], '#c1af91', sides);
  } else {
    g.lathe(origin, [[1.645,15.5],[1.645,9.144]], STONE, sides);
  }
  g.lathe(origin, [[light ? -3.2 : .2,15.28],[1.4,15.28]], SHADE, sides);
  g.lathe(origin, [[1.4,15.28],[1.46,15.5],[1.645,15.5]], STONE, sides);

  // Iron rails between square piers on the water side. The landward
  // balustrade stops short of both ends to leave passage to the terrace.
  const radius = 15.02, width = 2 * radius * Math.sin(D / 2);
  const chord = radius * Math.cos(D / 2);
  for (let i = -6; i <= 6; i++) {
    const a = D * i;
    g.box(polar(a,radius,2.1), [.45,.91,.45], TRIM, a);
    if (!light) {
      g.box(polar(a,radius,2.59), [.59,.12,.59], STONE, a);
      g.box(polar(a,15.22,.65), [.55,1.5,.36], '#c8b89b', a);
      g.box(polar(a,15.22,1.27), [.68,.19,.46], STONE, a);
    }
    if (i === 6) break;
    for (const y of [2,2.37]) {
      g.rod(polar(a,radius,y),polar(a+D,radius,y),.039,.039,IRON,light?4:8,false);
    }
  }
  for (let i = 8; i <= 16; i++) {
    const a = D * i;
    g.box(polar(a,radius,2.42), [.59,1.55,.59], STONE, a);
    if (!light) g.box(polar(a,radius,3.23), [.72,.16,.72], TRIM, a);
    if (i === 16) break;
    const mid = a + D / 2;
    g.box(polar(mid,chord,3), [width,.18,.43], TRIM, mid);
    if (light) {
      g.box(polar(mid,chord,2.28), [width,1.27,.35], SHADE, mid);
      continue;
    }
    g.box(polar(mid,chord,1.99), [width,.69,.43], SHADE, mid);
    for (let j = 1; j <= 6; j++) {
      // T-4576: a turned baluster (foot, belly, neck and cap on eight sides,
      // which round-normals-1893.js shades round) where a five-sided cone stood.
      g.lathe(polar(a + j * D / 7,chord / Math.cos((j/7-.5)*D),2.32),
        [[0,.1],[.05,.1],[.09,.135],[.2,.14],[.34,.085],[.47,.06],[.52,.092],[.6,.092]],STONE,8);
    }
  }
}

function basin(g, light) {
  const sides = light ? 24 : 48;
  const origin = [0,0,0];
  // 60-foot circular bed. Shallow rebates at the foot and coping.
  g.lathe(origin, [[1.645,9.144],[1.74,9.144],[1.8,8.99],[2.26,8.99]], STONE, sides);
  g.lathe(origin, [[2.26,8.99],[2.33,9.1],[2.42,9.1],[2.42,8.56],[1.8,8.56]], TRIM, sides);

  // Barrett describes blast-furnace slag hiding the jet holders. A rough
  // triangulated surface, with a continuous outer edge below the coping.
  const rock = ['#a79880','#998f7e','#baad98','#988c78','#b4a58e','#b9ac98'];
  let seed = 1893;
  function random() {
    seed = (Math.imul(seed,1664525) + 1013904223) | 0;
    return (seed >>> 0) / 4294967296;
  }
  const tint = () => rock[Math.floor(random() * rock.length)];
  const rows = light ? 7 : 16;
  let inner;
  for (let j = 1; j <= rows; j++) {
    const outer = Array.from({length:sides}, (_,i) => {
      if (j === rows) return polar(i*2*Math.PI/sides,8.58,2.04);
      const a = (i + .44 * (j%2) + .3*random())*2*Math.PI/sides;
      const r = (j + .36*(random()-.5))*8.58/rows;
      return polar(a,r,2.14 + random()*.44 + .06*(1-r/8.58));
    });
    for (let i=0; i<sides; i++) {
      const k = (i+1)%sides;
      if (inner && j%2) {
        g.tri(outer[i],outer[k],inner[i],tint());
        g.tri(outer[k],inner[k],inner[i],tint());
      } else if (inner) {
        g.tri(outer[i],outer[k],inner[k],tint());
        g.tri(outer[i],inner[k],inner[i],tint());
      } else g.tri(outer[i],outer[k],[0,2.4,0],tint());
    }
    inner = outer;
  }
}

function spray(g, light, bank, a, r, mouth) {
  const offset = (da,dr) => polar(a+da, r+dr,2.05);
  if (bank === 0) {
    // Nominal 150-foot great geyser inside a lower curtain.
    g.jet(mouth,offset(0,.58),45.72,.27,0);
    if (!light) for (let j=0; j<6; j++) {
      g.jet(polar(j*4*D,.31,2.57),polar(j*4*D,2.7,2.05),11,.076,0);
    }
  } else if (bank === 1) {
    g.jet(mouth,offset(0,1.05),22,.15,1);
    if (!light) g.jet(mouth,offset(0,-1.15),18,.083,1);
  } else {
    g.jet(mouth,offset(0,-5.8),9,.092,2);
    if (!light) for (const sign of [-1,1]) {
      g.jet(mouth,offset(.16*sign,1.25),6,.074,2);
    }
  }
}

export function drawElectric(g, light) {
  terrace(g,light);
  basin(g,light);
  // Nineteen composites in three separately controlled banks. Only
  // the annular mouths and a little of each flared hood clear the rock.
  // T-4576: sixteen sides to each flared hood on Full, where it had ten.
  const sides = light ? 5 : 16;
  for (const [bank,count,r] of [[0,1,0],[1,6,3.38],[2,12,6.76]]) {
    for (let i=0; i<count; i++) {
      const a = 2*Math.PI*i/count;
      const p = polar(a,r,0);
      g.lathe(p,[[2.08,.68],[2.66,.435],[2.66,.34]],'#c9bd9f',sides);
      if (!light) g.lathe(p,[[2.66,.34],[2.59,.32]],'#393935',sides);
      g.lathe(p,light ? [[2.66,.34],[2.61,0]] : [[2.59,.32],[2.57,0]],'#535c58',sides);
      spray(g,light,bank,a,r,polar(a,r,2.55));
    }
  }
}
