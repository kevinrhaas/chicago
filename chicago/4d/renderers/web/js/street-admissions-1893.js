// SPDX-License-Identifier: GPL-3.0-or-later
// T-4684. Three-bay ticket houses in Newberry NBY 8739. See STREET-ADMISSIONS.md.
// All dimensions are estimates in metres. Positive y faces the street.
const cream=0xe7dcc2, panel=0xbeb49c, shade=0x282521, glass=0x45545a;
const walnut=0x624134, paper=0xf2e2bc, ink=0x3b3432, brass=0xa5844c;

export function ticketHouse(K,bx,by,two,light) {
  const block=(x,y,...args)=>K.block(bx+x,by+y,...args);
  block(0,0,0,2.4,2.4,1.055,cream);
  block(0,0,1.055,2.48,2.48,.055,walnut);
  if(!light) {
    block(0,0,.012,2.485,2.485,.144,cream,.988);
    block(0,0,.156,2.455,2.455,.053,panel,.98);
    block(0,0,1.013,2.405,2.405,.042,cream,1.026);
  }
  // The public counter looks into a shadowed booth. Keep the openings
  // clear all the way to the desk instead of painting them on a solid.
  block(0,-1.12,1.11,2.3,.08,1.19,glass);
  for(const s of [-1,1]) {
    block(s*1.12,0,1.11,.08,2.22,1.19,glass);
    for(const t of [-1.13,-.38,.38,1.13]) {
      block(t,s*1.13,1.11,.105,.12,1.19,cream);
      if(!light){
        block(t,s*1.13,1.11,.143,.148,.085,cream,.79);
        block(t,s*1.13,2.22,.114,.126,.08,cream,1.34);
      }
      if(Math.abs(t)<1)block(s*1.13,t,1.11,.12,.105,1.19,cream);
    }
    if(!light) {
      for(const t of [-.77,0,.77]) {
        block(t,s*1.205,.24,.65,.014,.66,panel);
        block(s*1.205,t,.24,.014,.65,.66,panel);
      }
      // Flanking shutters, leaving a central dark side light.
      for(const t of [-.755,.755]) {
        block(s*1.17,t,1.11,.022,.65,1.19,cream);
        block(s*1.185,t,1.2,.015,.48,1.01,panel);
      }
    }
  }
  for(const x of [-.755,0,.755]) {
    const selling=two ? x!==0 : x===0;
    if(!selling) {
      block(x,1.12,1.11,.66,.08,1.19,glass);
      continue;
    }
    block(x,1.12,1.96,.66,.08,.34,glass);
    block(x,1.14,1.925,.67,.115,.035,cream);
    // Each seller received a box with a ticket supply and a book for
    // the initial and closing numbers. Leave the middle free for change.
    block(x-.196,.91,1.11,.177,.3,.085,walnut);
    block(x-.196,.91,1.195,.145,.261,.025,shade);
    for(const y of [.85,.97])block(x-.196,y,1.22,.105,.09,.032,paper);
    block(x+.19,.975,1.11,.191,.237,.021,0x49382e);
    block(x+.19,.975,1.131,.183,.223,.012,paper);
    block(x,1.16,1.11,.099,.059,.004,0xecd5a2);
    if(light)continue;
    block(x-.196,1.063,1.129,.074,.01,.039,brass);
    for(const y of [.909,1.041])block(x+.19,y,1.143,.183,.004,.002,ink);
    for(const y of [.935,.96,.985])block(x+.19,y,1.143,.116,.004,.002,walnut);
    block(x,1.161,1.114,.077,.005,.002,walnut);
  }
  // Keep each low hip within its own three-metre pitch. The monitor
  // has a band of dark horizontal louvres below a flaring cap.
  block(0,0,2.30,2.44,2.44,.187,cream);
  if(!light)block(0,0,2.456,2.86,2.86,.031,walnut);
  block(0,0,2.487,2.96,2.96,.065,panel);
  block(0,0,2.552,2.97,2.97,.457,0xd3ccb9,.263);
  block(0,0,3.009,.75,.75,.22,glass);
  if(!light) {
    for(const z of [3.071,3.15])block(0,0,z,.774,.774,.016,panel);
    for(const x of [-.35,.35])for(const y of [-.35,.35])
      block(x,y,3.009,.082,.082,.22,cream);
  }
  K.hip(bx,by,3.229,.82,.82,.171,cream,.073);
}

// Stay on the divider, outside the 0.34 m shoulder probes of each lane.
// The report leaves the date in July when the choppers stopped uncertain.
export function collectionPost(K,x,pass,light) {
  const block=(y,...args)=>K.block(x,y,...args);
  block(0,0,.1,.16,1.16,ink);
  block(-.35,1.03,.045,.7,.045,brass);
  block(0,1.16,.105,.17,.025,brass);
  block(0,1.185,.018,.11,.003,0x1f2428);
  // Removable ticket can and register facing the collector.
  block(.17,.4,.105,.208,.58,0x555a56);
  block(.17,.965,.109,.218,.035,brass);
  block(-.13,1.076,.095,.11,.084,0x475052);
  if(!light) {
    block(-.69,1.02,.065,.04,.065,ink);
    block(.17,.69,.11,.063,.031,brass);
    block(-.189,1.1,.075,.01,.031,paper);
  }
  if(!pass)return;
  // One open passbook. The loose coupon goes into the turnstile.
  block(.47,1,.11,.316,.018,walnut);
  block(.47,1.018,.103,.274,.009,0x483443);
  block(.408,1.027,.09,.11,.003,paper);
  block(.53,1.027,.09,.11,.012,paper);
  block(.4,1.03,.056,.057,.002,0x645444);
  block(.451,1.03,.058,.004,.002,ink);
  block(.54,1.039,.06,.01,.002,ink);
  block(.225,1,.082,.097,.003,paper);
}
