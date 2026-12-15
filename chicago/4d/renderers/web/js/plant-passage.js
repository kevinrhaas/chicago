// Keep the visitor and the nearest pedestrian and moving team in the same
// east / minus-north frame as the grass. The two ends of a carriage sweep
// separately. No extra scene queries, geometry or per-instance updates.
export const uPlantPassage = { value: new Float32Array(16) };
export const PASSAGE_GLSL = `
uniform vec4 uPlantPassage[4];
vec3 chiPassage(vec3 w) {
  vec3 shift = vec3(0.);
  for (int i=0; i<4; ++i) {
    vec4 body=uPlantPassage[i];
    if (body.w <= .001) continue;
    vec2 r = (w.xz-body.xy) * body.z;
    float force = body.w * (1.-smoothstep(.0,1.,dot(r,r)));
    shift += force*vec3(r.x,-.33,r.y);
  }
  return clamp(shift,vec3(-.085,-.09,-.085),vec3(.085,.0,.085));
}
`;

// Let blades rise after a stop. A change of subject or a teleport must
// never sweep the intervening ground. Freeze on a held frame.
export function createPlantPassage(out=uPlantPassage.value) {
  const ids = [];
  out.fill(0);
  return function update(dt, walker, humans, teams, reduced=false) {
    if (reduced) { out.fill(0); ids.length=0; return; }
    if (!(dt>0)) return;
    function bend(i,id,e,n,radius,speed) {
      const j=i*4;
      const travel=Math.hypot(e-out[j],n+out[j+1]);
      const same=ids[i]===id && travel<Math.max(1.4,dt*15);
      const pace=speed ?? travel/dt;
      const target=id==null ? 0 : Math.min(1,pace*.67)*radius*.17;
      const prev=same ? out[j+3] : 0;
      if (id!=null) {
        out[j]=e; out[j+1]=-n; out[j+2]=1/radius;
        ids[i]=id;
      }
      out[j+3]=id==null ? out[j+3]*Math.exp(-6*dt)
        : same ? target+(prev-target)*Math.exp(-dt*(target>prev?14:6)) : 0;
      if (id==null && out[j+3]<.001) ids[i]=null;
    }
    const {e,n}=walker;
    bend(0,walker.flying ? null : 'eye',e,n,.85);
    let person, team, pd=144, td=256;
    for (const a of humans ?? []) {
      if (a.disposed || a.indoors || !a.root?.parent || a.root.visible===false) continue;
      const p=a.position;
      if (!p) continue;
      const d=(p.e-e)**2+(p.n-n)**2;
      if (d<pd) { pd=d; person=a; }
    }
    bend(1,person,person?.position.e,person?.position.n,.71);
    for (const b of teams ?? []) {
      if (!b.moving) continue;
      const d=(b.e-e)**2+(b.n-n)**2;
      if (d<td) { td=d; team=b; }
    }
    for (let i=2;i<4;i++) {
      if (!team) { bend(i,null); continue; }
      const z=i===2 ? team.z0*.72 : team.z1*.82;
      bend(i,team.id,team.e+team.s*z,team.n-team.c*z,
        Math.min(1.95,.82+(team.x1-team.x0)*.42),Math.abs(team.v));
    }
  };
}
