// T-4663. The guide names two Movie-of-U shops on this bridge (p. 186).
// This is a conjectural side view of a portrait sitting through the
// display window. See PHOTO-STORES.md for the limits of the evidence.
export function photoStore({part,face,full,center,width,paint,cream,metal},island) {
  const ink=0x28292b, walnut=0x774934, brass=0xbd9665;
  const drape=island ? 0x98473e : 0x325273;
  const sign=island ? -1 : 1;
  const left=center-width/2, right=center+width/2;

  // Keep the same piers, inset door, transom and display sill as the rest
  // of the row. The front half of the room is clear behind the low case.
  part(0,1.65,2.84,width+1.49,3.3,.2,cream);
  part(0,2.73,1.65,width+1.49,1.14,2.18,cream);
  part(0,.021,1.65,width+1.49,.042,2.18,walnut);
  for(const u of [left-1.26,right+.08]) part(u,1.1,1.65,.12,2.2,2.18,cream);
  part(center,.247,.31,width,.494,.52,paint);
  part(center,.521,.26,width,.054,.59,cream);
  part(center,1.35,.044,.063,1.62,.087,metal);

  // A shallow work shelf with paper mounts behind the operator.
  const desk=center-sign*1.18;
  part(desk,.457,2.514,1.48,.83,.433,walnut);
  part(desk,.905,2.49,1.535,.066,.49,ink);
  part(desk-sign*.43,1.013,2.53,.37,.15,.29,cream);
  if(full) {
    part(0,1.87,2.707,width+1.21,.052,.061,walnut);
    for(const k of [-.5,0,.5]) {
      part(desk+k,.749,2.287,.442,.175,.025,0x946447);
      part(desk+k,.749,2.26,.115,.034,.044,brass);
    }
  }

  // A row of matted samples on the sill, without invented portraits.
  for(let j=0;j<4;j++) {
    const u=center+sign*((j<2 ? -1.79 : 1.23)+(j%2)*.46);
    const h=j%2===0 ? .31 : .37;
    part(u,.548+h/2,.27,.262,h,.05,ink);
    part(u,.548+h/2,.239,.24,h-.023,.017,cream);
    part(u,.556+h/2,.225,.176,h-.113,.013,j%2 ? 0x837365 : 0x6b6661);
  }

  // The camera looks along the frontage toward a stool, with a fabric
  // backdrop beyond it. The operator stands at the door end on the
  // mainland reach. Reverse the arrangement near the island.
  const camera=center-.93*sign, seat=center+.92*sign, z=1.65;
  const screen=center+1.76*sign;
  part(screen,1.12,z,.066,2.1,1.88,drape);
  part(screen,2.14,z,.11,.04,2,brass);
  if(full) for(let i=0;i<10;i++) {
    part(screen-sign*.052,1.095,z-.849+i*.188,.047,2.04,.078,island ? 0x823d35 : 0x29455e);
  }
  part(seat,.073,z,.41,.062,.41,ink);
  part(seat,.351,z,.068,.495,.068,metal);
  part(seat,.641,z,.425,.088,.41,walnut);
  part(seat,.707,z,.394,.044,.38,drape);

  // Show only the housing, stand and external lens. The photographic
  // process, means of payment and format of the finished picture are unknown.
  part(camera,.073,z,.51,.062,.53,ink);
  part(camera,.543,z,.101,.88,.101,ink);
  part(camera,1.07,z,.072,.20,.072,metal);
  part(camera,1.175,z,.48,.062,.36,walnut);
  part(camera,1.394,z,.438,.376,.323,ink);
  if(full) {
    for(const dx of [-.18,.18]) part(camera+dx,1.394,z-.17,.019,.365,.02,brass);
    part(camera,1.393,z-.176,.28,.225,.032,0x434448);
    part(camera,.953,z,.141,.062,.141,brass);
  }
  // Annular bands seen in profile. Keep the lens axis at seated head height.
  const steps=full ? 16 : 8;
  function ring(d,r,i) {
    const a=2*Math.PI*i/steps;
    return [camera+sign*d,1.375+r*Math.cos(a),z+r*Math.sin(a)];
  }
  for(let i=0;i<steps;i++) {
    const j=i+sign;
    for(const [a,b,r,tint] of [[.219,.278,.119,brass],[.278,.42,.091,ink],[.42,.455,.105,metal]]) {
      face(ring(a,r,i),ring(a,r,j),ring(b,r,j),ring(b,r,i),tint);
    }
    face(ring(.278,.119,i),ring(.278,.119,j),ring(.278,.091,j),ring(.278,.091,i),brass);
    face(ring(.42,.091,i),ring(.42,.091,j),ring(.42,.105,j),ring(.42,.105,i),metal);
    if(i%2===0)
      face(ring(.455,.105,i),ring(.455,.105,j),ring(.455,.105,j+sign),ring(.455,0,i),ink);
  }
}
