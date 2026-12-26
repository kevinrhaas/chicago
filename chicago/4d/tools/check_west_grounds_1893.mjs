// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';

export function checkWestGrounds(city,footprints,eye,dry) {
  const dorms=['cobb_lecture','graduate','middle_divinity','south_divinity'].map(name=>name+'_hall_1893');
  const arena='wild_west_1893';
  const range=dorms.map(id=>footprints.find(f=>f.id===id));
  const camp=footprints.filter(f=>f.id.startsWith(arena+':'));
  // 50 bays, 24 tents, the scenery's two wings and the Deadwood coach (T-4427); the buffalo
  // pen's four sides and the three fenced sides of the yard behind the scenery (T-4633).
  assert.equal(camp.length,50+24+3+4+3);
  const fences=camp.slice(50+24+3);
  const north=f=>Math.max(...f.pts.map(p=>p[1]));
  const south=f=>Math.min(...f.pts.map(p=>p[1]));
  assert.ok(Math.abs(north(range[0])-south(range[0])-160*.3048)<.005);
  assert.ok(Math.abs(north(range[0])-south(range[3])-430*.3048)<.005);
  for(let i=1;i<4;i++)assert.ok(Math.abs(south(range[i-1])-north(range[i]))<.005);
  assert.ok(range[2].top>range[1].top&&range[2].top>range[3].top);
  const target=[...range,...camp];
  for(const f of target) {
    for(const [x,y] of f.pts) {
      assert.ok(dry(x,y),f.id);
      // Stay between the streets and east of the diagonal IC alignment.
      // The two buffalo fences (the last seven footprints) stand nearer the streets than the camp
      // does, on the show's own ground: by a ray from above the streets' surface begins at
      // n -11571.5 on the north and n -11799 on the south (T-4633).
      if(fences.includes(f))assert.ok(x>3920&&x<4182&&y>-11797&&y<-11573,f.id);
      else if(camp.includes(f))assert.ok(x>3920&&x<4182&&y>-11791&&y<-11578,f.id);
      else assert.ok(x>2978&&x<3020&&y>-11002&&y<-10821,f.id);
    }
    if(camp.includes(f)&&f!==camp[25]&&f!==camp[52])continue;
    const e=f.pts.reduce((sum,p)=>sum+p[0],0)/4;
    const n=f.pts.reduce((sum,p)=>sum+p[1],0)/4;
    eye.position.set(e,80,-n);
    eye.updateMatrixWorld();
    const hit=city.pickAt({x:0,y:0},eye);
    assert.equal(hit?.id,camp.includes(f)?arena:f.id);
    assert.ok(hit.point.y<=f.top+.1);
    assert.equal(hit.record.sidecar.grade.value,'reconstructed');
  }
  // A visitor can enter the arena from the open north end.
  for(let n=-11580;n>=-11750;n--) {
    const near=city.footprintsNear(4049,n);
    for(const f of near) {
      const es=f.pts.map(([e])=>e);
      assert.ok(Math.max(...es)<4047||Math.min(...es)>4051||north(f)<n-1||south(f)>n+1);
    }
  }
}
