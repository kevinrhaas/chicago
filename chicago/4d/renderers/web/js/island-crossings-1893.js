// SPDX-License-Identifier: GPL-3.0-or-later
// 1893 Union News plan (registered in docs/RESEARCH/worlds-fairs/1893/terrain).
// Local east/north metres, level walk to level walk. Banks are along-deck
// distances to the two intersections with the lagoon mask, not extra piers.
// Arnold & Higinbotham, Official Views, plates 44, 46, 48 and 53 show the open
// lattice ribs, masonry approaches and light rails. Other styles, widths,
// rises and lamp placement are estimates. T-4407: the electric launches ran under the lagoon
// bridges on their circuit (Flinn, p. 20), so the four iron arches and two timber spans it passes rise to clear a
// launch's awning (Illinois 1.8, Café de la Marine 1.3, Fisheries 2.0, Sixtieth Street 2.4, Rose
// Garden 1.65, Hunters' Camp north 1.6 before).
// Plates 44, 48 and 53 show
// rail posts without standards on the three photographed spans. Lamps
// along the shore are distinct from lamps on the deck.
export const islandCrossings = [
  { id: 'island_illinois', label: 'Illinois crossing',
    note: 'The crescent by the Illinois Building met the walk south of North Pond here. The route follows the Union News plan. The open ribs borrow their form from the photographed crossing farther south. The lamps are estimates.',
    a: [4470, -10946.7], b: [4536.11, -10953.44],
    width: 8.4, rise: 2.6, banks: [13.84, 44.24], style: 'iron', lamps: true },
  { id: 'island_marine_cafe', label: 'Café de la Marine bridge',
    note: 'From the Woman’s Building this arch led toward the French café with its steep roofs. Official Views plate 48 shows the crossed lattice ribs, two rails and rough masonry at the ends.',
    a: [4472, -11010], b: [4511, -11028],
    width: 6, rise: 2.6, banks: [12.6, 30.93], style: 'iron', lamps: false },
  { id: 'island_fisheries', label: 'Wooded Island to Fisheries',
    note: 'The island path forks here. Walk inland between the trees to the Japanese Ho-o-den or cross the lagoon toward the round Fisheries pavilion. The ironwork is inferred from nearby bridges.',
    a: [4491, -11131], b: [4559.98, -11101.57],
    width: 6, rise: 2.6, banks: [15.31, 61.16], style: 'iron', lamps: true },
  { id: 'island_ho_o_den', label: 'Wooded Island bridge at Sixtieth Street',
    note: 'Two pale, antlered figures flank the steps on the west bank. Official Views plate 44 shows the animals high on their plinths and the open metal lattice under the deck. Plate 1 sets the plinths hard against the arch, above a low white landing. The stair dimensions are estimates.',
    a: [4400, -11220.8], b: [4456, -11220.44],
    width: 6, rise: 2.7, banks: [10, 40], style: 'iron', lamps: false,
    stairsA: { count: 8, rise: 1.2, run: 3.6 }, landing: stags },
  { id: 'island_rose_garden', label: 'Rose Garden crossing',
    note: 'The approach from Sixty-second Street led to the south garden paths. The Horticultural Department included the whole island in its exhibit. The alignment follows the fair plan and the timber construction is inferred.',
    a: [4397, -11542.64], b: [4455, -11542.65],
    width: 6, rise: 1.9, banks: [15.71, 40.49], style: 'timber', lamps: false },
  { id: 'island_camp_north', label: 'Hunters’ Camp north bridge',
    note: 'The plan shows a small island between the winding garden paths and the exhibition avenues. This reconstruction leaves room to step off by the cabin. The timber span and its slope are estimates.',
    a: [4536, -11632], b: [4561, -11682],
    width: 5, rise: 1.85, banks: [15.86, 41.42], style: 'timber', lamps: false },
  { id: 'island_camp_south', label: 'Hunters’ Camp south bridge',
    note: 'This crossing linked the camp to the avenue between Mines and Electricity. Two short spans leave a garden path between them. The landing and woodwork are reconstructed from the mapped shore.',
    a: [4562, -11690], b: [4581, -11742],
    width: 5, rise: 1.6, banks: [12.18, 42.11], style: 'timber', lamps: false },
  { id: 'island_federal_west', label: 'West Fisheries crossing',
    note: 'The western crossing led from the round Fisheries pavilion to the lagoon promenade by the United States Government Building. Its ends meet the reconstructed bank beyond the waterline shown on the plan.',
    a: [4612, -11092], b: [4623, -11168],
    width: 6, rise: 2, railSetbackA: 4, banks: [12.65, 56.68], style: 'iron', lamps: true },
  { id: 'island_federal_east', label: 'Fisheries entrance bridge',
    note: 'Look toward the gabled entrance of Fisheries. In Official Views plate 53, visitors are crossing above an open arch of diagonal braces. Its dimensions here are estimates.',
    a: [4670, -11072], b: [4692, -11139],
    width: 7, rise: 2, banks: [16.11, 57.17], style: 'iron', lamps: false },
];

// Official Views plate 44. The nearer stag turns its head out toward the
// camera while the other looks along the walk. Both stand on raised plinths.
function stags({ full, quad, block, girder, lathe, rect, out, id, w, base }) {
  const X = 5.9;                                // from the foot of the steps to the back of the plinths (plate 1)
  for (const side of [-1, 1]) {
    const z = side*(w+1.02), h = base+3;
    block(X-.01, X+3.61, base-2, h-.21, z-1, z+1, 0xeee6d6);
    block(X-.05, X+3.65, h-.21, h-.13, z-1.04, z+1.04, 0xd8ceba);
    block(X-.09, X+3.69, h-.13, h, z-1.08, z+1.08, 0xf6f0e2);
    block(X+.41, X+3.19, h, h+.12, z-.58, z+.58, 0xd1c6b4);
    courtAnimal({ full, quad, x: X+1.738, h: h+.12, z, facing: -1, kind: 'stag', turn: side > 0 ? 1.06 : .065 });
    out.footprints.push({ id: id+':stag:'+side, pts: rect(X-.09,X+3.69,z-1.08,z+1.08), top: h+3.9 });
  }
  // Plate 1: a landing with a white wall out of the water, squat domed posts and two pipe rails, below the nearer stag.
  const x0 = 3.6, x1 = 11.8, z0 = w+2.1, z1 = w+8.6, top = base;
  block(x0, x1, -1.2, top-.16, z0, z1, 0xe9e1d0);
  block(x0-.06, x1+.06, top-.16, top, z0, z1+.06, 0xf3ecdc);
  out.decks.push({ id: id+':landing', y: top, pts: rect(x0, x1, z0, z1) });
  const posts = [[x1-.3, z0+.4], [x1-.3, (z0+z1)/2], [x1-.3, z1-.3], [x1-2.9, z1-.3], [x1-5.5, z1-.3]];
  for (const [x, z] of posts) lathe(x, top, z, [[0,.3],[.1,.3],[.1,.25],[.78,.25],[.78,.31],[.88,.31],[1.02,.2],[1.08,.004]], 0xf3ecdc, full ? 12 : 6);
  for (const y of [.36, .68]) {
    block(x1-.335, x1-.265, top+y-.03, top+y+.03, z0+.6, z1-.55, 0x4a4943);
    block(x1-5.25, x1-.55, top+y-.03, top+y+.03, z1-.335, z1-.265, 0x4a4943);
  }
  out.footprints.push({ id: id+':landing:edge', pts: rect(x1-.6, x1, z0, z1), top: top+1 },
    { id: id+':landing:end', pts: rect(x1-5.8, x1-.6, z1-.6, z1), top: top+1 });
}

// Animal groups, Official Views plates 5, 18, 25, 27 and 44. All figures
// use the bridge batch. Sweep oval sections through a hand-drawn profile,
// then turn the head independently (visible in the near animal on plate 44).
export function courtAnimal({ full, quad, x, h, z, facing, kind, turn = 0 }) {
  const stag = kind === 'stag', bear = kind === 'bear', cat = kind === 'panther';
  const paint = bear ? 0xd2caba : 0xede5d5;
  const pale = bear ? 0xdfd7c9 : 0xf5efdf;
  const grey = bear ? 0xb3ab9e : 0xcfc6b5;
  const c = Math.cos(turn), s = Math.sin(turn);
  const body0 = (u,v,w) => world(u*1.3,v*1.08,w*1.3);
  const world = (u,v,w) => [x+facing*u,h+v,z+w];
  const head = (u,v,w) => world(.86+(u-.86)*c-w*s,v,(u-.86)*s+w*c);
  // A station [u,v,w,r,t] has radius r in the sweep plane and radius t
  // across it. The narrowest section of each toe meets the base slab.
  function sweep(rows, axis='x', color=paint, at=world, n=full ? 7 : 4) {
    let prior;
    for (const [u,v,w,r,t=r] of rows) {
      const ring=[];
      for (let j=0; j<n; j++) {
        const a=2*Math.PI*(j+.5)/n, b=Math.cos(a)*r, d=Math.sin(a)*t;
        ring.push(axis==='x' ? at(u,v+b,w+d) : axis==='y' ? at(u+b,v,w+d) : at(u+b,v+d,w));
      }
      if (prior) for (let j=0; j<n; j++) {
        const k=(j+1)%n;
        quad(color,prior[j],prior[k],ring[k],ring[j]);
      }
      prior=ring;
    }
  }
  const slim=full ? 5 : 3;
  if (cat) {
    // Plate 3. A great cat sits back on her haunches with the forelegs straight and the tail round the rock.
    sweep([[-.1,0,0,1,.52],[-.12,.16,0,1.04,.55],[-.2,.3,0,.72,.42],[-.2,.34,0,.02]],'y',grey);
    sweep([[-.66,.44,0,.03],[-.62,.52,0,.3,.34],[-.5,.72,0,.37,.37],[-.3,1,0,.33,.31],[-.1,1.3,0,.3,.28],[.08,1.56,0,.28,.27],[.2,1.74,0,.2,.2],[.26,1.86,0,.03]],'y',paint,body0);
    sweep([[.1,1.6,0,.19],[.22,1.86,0,.165],[.3,2.02,0,.14]],'y',paint,body0);
    sweep([[.06,2.14,0,.03],[.14,2.16,0,.17,.16],[.3,2.15,0,.2,.19],[.44,2.08,0,.15,.15],[.56,2.03,0,.105,.115],[.63,2.01,0,.075,.085],[.66,2.01,0,.01]],'x',paint,body0);
    for (const k of [-1,1]) {
      sweep([[-.42,.36,k*.3,.24,.1],[-.38,.56,k*.33,.33,.15],[-.36,.82,k*.3,.25,.13],[-.38,1,k*.2,.04]],'y',paint,body0);
      sweep([[-.28,.38,k*.34,.1],[0,.37,k*.34,.1,.1],[.12,.37,k*.34,.09,.1],[.17,.37,k*.34,.02]],'x',paint,body0,slim);
      sweep([[.42,.36,k*.17,.1,.09],[.38,.44,k*.17,.085],[.33,.5,k*.17,.07],[.3,.9,k*.17,.085],[.2,1.3,k*.17,.13,.1],[.1,1.52,k*.14,.1]],'y',paint,body0,slim);
      sweep([[.14,2.29,k*.11,.06,.035],[.13,2.37,k*.13,.045,.025],[.13,2.42,k*.14,.006]],'y',pale,body0,slim);
    }
    sweep([[-.66,.5,0,.06],[-.86,.42,.12,.06],[-.9,.38,.36,.055],[-.7,.37,.55,.05],[-.4,.37,.6,.045],[-.2,.38,.57,.012]],'x',grey,body0,slim);
    return;
  }
  if (bear) {
    // Seated haunches above an uneven rock, head down between the forepaws.
    sweep([[0,0,0,.8,.41],[-.03,.15,0,.87,.45],[-.07,.31,0,.68,.34],
      [-.17,.36,0,.02]],'y',grey);
    sweep([[-.83,.42,0,.02],[-.65,.54,0,.35,.36],[-.4,.67,0,.39,.42],
      [-.06,.8,0,.35,.37],[.24,.95,0,.34,.32],[.42,.879,0,.315,.298],
      [.535,.754,0,.252,.249],[.681,.672,0,.223,.22],[.76,.566,0,.122,.152],[.86,.511,0,.122,.132],[.898,.508,0,.069,.106],[.903,.508,0,.015]]);
    for (const k of [-1,1]) {
      sweep([[-.43,.24,k*.28,.13,.089],[-.42,.39,k*.27,.27,.16],[-.41,.61,k*.27,.29,.18],
        [-.42,.76,k*.265,.22,.143],[-.43,.89,k*.214,.03]],'y');
      sweep([[.5,.18,k*.22,.098],[.51,.26,k*.21,.14,.104],[.415,.34,k*.22,.085],
        [.34,.69,k*.215,.118],[.27,.91,k*.207,.17,.126],[.26,1.077,k*.18,.05]],'y',paint,world,slim);
      sweep([[.568,.834,k*.157,.082],[.57,.98,k*.181,.072],[.584,1.051,k*.185,.006]],'y',pale,world,slim);
      if (full) sweep([[.685,.74,k*.167,.024],[.71,.734,k*.201,.023],[.73,.71,k*.188,.002]],'z',grey);
    }
    return;
  }
  // Longer, slender pasterns on the stags. The court team carries
  // more weight through the shoulders and a deeper chest.
  const scale = stag ? 1 : .72;
  const size = stag ? 1 : 1.45;
  const body = (u,v,w) => world(u,v*scale,w);
  const face = (u,v,w) => head(u,v*scale,w);
  if (stag) {
    sweep([[-1,1.63,0,.014],[-.91,1.56,0,.25,.197],[-.67,1.58,0,.407,.32],
      [-.34,1.58,0,.326,.247],[.06,1.54,0,.39,.306],[.4,1.54,0,.474,.344],
      [.636,1.55,0,.413,.283],[.81,1.62,0,.29,.217],[.88,1.68,0,.053]]);
    sweep([[.5,1.56,0,.33,.27],[.634,1.86,0,.288,.234],[.785,2.092,0,.212,.18],
      [.863,2.298,0,.161,.148],[.906,2.455,0,.085]],'y');
  } else {
    sweep([[-1.23,1.52,0,.03],[-1.1,1.43,0,.421,.32],[-.9,1.42,0,.569,.403],
      [-.52,1.4,0,.49,.352],[-.14,1.32,0,.581,.41],[.362,1.37,0,.698,.49],
      [.57,1.476,0,.668,.427],[.84,1.55,0,.405,.258],[.965,1.59,0,.15]],'x',paint,body);
    sweep([[.66,1.41,0,.122],[.87,1.752,0,.268,.24],[.93,2,0,.12]],'y',paint,body);
    sweep([[-1.12,.21,0,.056],[-1.174,.41,0,.092],[-1.205,.53,0,.038],
      [-1.184,1.18,0,.037],[-1.111,1.807,0,.072]],'y',grey,body,slim);
  }
  for (const k of [-1,1]) {
    const f=.134*k, w=k*(stag ? .176 : .246), leg=(u,v,d)=>[u,v,w,d*size];
    sweep([leg(.59+f,0,.085),leg(.58+f,.076,.098),leg(.524+f,.178,.052),
      leg(.57+f*.45,.709,.074),leg(.54+f*.33,.81,.056),leg(.482+f*.12,1.311,.148),
      leg(.534,1.583,.157),leg(.501,1.829,.043)],'y',paint,body,slim);
    sweep([leg(-.779-f,0,.082),leg(-.778-f,.072,.094),leg(-.823-f,.137,.054),
      leg(-.91-f*.72,.671,.079),leg(-.673-f*.51,.94,.089),leg(-.592-f*.25,1.222,.162),
      leg(-.686,1.482,.19),leg(-.711,1.752,.058)],'y',paint,body,slim);
    const y=stag ? 2.42 : 2;
    sweep([[.86,y,k*.079,.07,.058],[.837,y+.074,k*.192,.068,.05],
      [.773,y+.194,k*.289,.007]],'z',pale,face,slim);
    if (stag) {
      sweep([[.91,2.535,.081*k,.063],[.832,2.718,.224*k,.053],
        [.598,2.839,.485*k,.052],[.37,2.978,.679*k,.043],
        [.146,3.23,.804*k,.031],[.04,3.583,.83*k,.006]],'y',pale,head,slim);
      for (const [u,v,d,U,V,D] of [[.862,2.656,.19,1.063,2.855,.233],
        [.711,2.77,.364,.662,3.131,.425],[.491,2.914,.574,.483,3.29,.635],
        [.221,3.158,.765,.251,3.423,.717]]) {
        sweep([[u,v,k*d,.04],[(u+U)/2-.047,(v+V)/2,k*(d+D)/2,.022],
          [U,V,k*D,.004]],'y',pale,head,slim);
      }
    } else {
      sweep([[.946,2.081,.116*k,.091],[.954,2.068,.433*k,.063],
        [1.033,2.173,.592*k,.043],[1.057,2.411,.631*k,.007]],'z',pale,face,slim);
    }
    if (full) sweep([[1.022,y-.048,k*(stag ? .125:.193),.005],[1.022,y-.049,k*(stag ? .155:.239),.025],
      [1.022,y-.049,k*(stag ? .168:.25),.006]],'z',grey,face,5);
  }
  if (!stag) {
    sweep([[.68,1.93,0,.031],[.85,1.909,0,.295,.231],[.95,1.892,0,.311,.249],
      [1.076,1.849,0,.265,.23],[1.18,1.662,0,.213,.166],[1.307,1.575,0,.202,.205],
      [1.391,1.588,0,.121,.14],[1.408,1.58,0,.028]],'x',paint,face);
    return;
  }
  const y=2.4;
  sweep([[.676,y,0,.018],[.776,y+.016,0,.149,.14],[.936,y,0,.194,.163],
    [1.069,y-.043,0,.137,.12],[1.216,y-.12,0,.102,.1],[1.339,y-.119,0,.096,.114],
    [1.375,y-.107,0,.035,.062]],'x',paint,face);
}
