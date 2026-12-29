// The instance is a single head. Its root and yaw survive rebuilds, wind and
// camera movement. Keep a cohort of late flowers beside the first seed heads.
// This is a visual spread around the shared seasonal envelope, not dated records.
export const WILD_PETAL_VERTEX = /* glsl */`
  vWildStage = vec2(1.,0.);
  if (aSide.w > 4.5) {
    float cohort = fract(dot(chiInst.xz,vec2(.361,.247)) + .31*aFlora.w);
    // Winter carries last year's spent heads, never January buds.
    float day = uChiPlantDay < 95. ? uChiPlantDay+365. : uChiPlantDay;
    // A whole patch can open early, while flowers on the same stalk
    // still differ. Only the viewing date changes. No seed moves.
    float patchTime = sin(dot(chiInst.xz,vec2(1.23,.57))
      + 2.*sin(dot(chiInst.xz,vec2(-.36,1.11))));
    float phase = day + 27.*(cohort-.5) + 13.*patchTime - 4.*(aSide.w-7.);
    float opened = smoothstep(154.,176.,phase);
    float spent = smoothstep(201.,243.,phase);
    vWildStage = vec2(opened,spent);
    if (aSide.w > 8.5) {
      // Lift the rays around a bud, then let them hang and shrivel.
      // The cone and stalk share their original attachment point.
      float tip = smoothstep(.34,.46,length(aDir.zw));
      transformed.xz *= 1.-.55*(1.-opened)-.31*spent*tip;
      // Opposite rays of a head reflex at different rates. The base
      // and cone stay put, with no animation driven by camera position.
      float roll = sin(6.283185*cohort);
      float flank = dot(aDir.zw,vec2(roll,cos(6.283185*cohort)));
      float ripple = sin(flank*31. + 8.*cohort);
      transformed.y += tip*(.40*(1.-opened)-.24*spent + (.08+.16*spent)*flank
        + ripple*(.046+.058*spent));
      transformed.xz *= 1.+.12*tip*ripple;
    }
    #ifdef USE_COLOR
      vColor.rgb = mix(vColor.rgb,vec3(.16,.22,.044),.81*(1.-opened));
      vColor.rgb = mix(vColor.rgb,vec3(.24,.133,.048),.87*spent);
    #endif
  }
`;

export const WILD_PETAL_SURFACE = /* glsl */`
if (vChiBotany.z > 8.5) {
  float r = length(vChiBotany.xy);
  float angle = atan(vChiBotany.x,vChiBotany.y+.00001);
  float footprint = fwidth(r);
  float resolved = 1.-smoothstep(.018,.083,footprint);
  float grains = 1.-smoothstep(.009,.034,footprint);
  float ray = cos(angle*9.);
  float tip = smoothstep(.22,.46,r);
  // The nine rays dry and detach in succession around the disc.
  // A ray and both its edges use the same maturity threshold.
  float lobe=floor(fract(angle*.15915494)*9.);
  float shed=smoothstep(.24+.18*sin(lobe*4.2),.96,vWildStage.y);
  // Rounded shoulders separate the rays below a shallow tip notch.
  // Leave the entire central cone attached, even on the shortest ray.
  float edge=.389-.099*ray-.038*smoothstep(.80,1.,-ray)+.006*sin(37.*angle);
  edge -= (.016+.021*vWildStage.y)*(.5+.5*sin(5.*angle+ray));
  if (r > mix(max(.24,edge),.223,shed)) discard;
  // Fine veins diverge from the base, with the narrow pleats
  // falling away in transmitted light as petals dry.
  float vein = cos(angle*45.+.74*sin(18.*angle)*tip);
  float fold = .95+.13*ray+(.09+.07*vWildStage.y)*vein*resolved;
  // Offset successive rings of disc florets. Subpixel grains converge
  // to ochre instead of producing a glittering moiré.
  // Stagger tightly packed florets toward the cone tip. The edge of
  // each grain catches pollen, leaving the throat dark.
  float ring = floor(r*38.);
  vec2 cell = fract(vec2(r*38., angle*(6.*ring+3.)*.159155 + .382*ring))-.5;
  float pollen = 1.-smoothstep(.056,.18,abs(length(cell)-.26));
  float fertile=vWildStage.x*(1.-vWildStage.y);
  float front=1.-smoothstep(.0,.05,abs(r-(.21-.18*fertile)));
  vec3 seed = mix(vec3(.25,.097,.055), vec3(.58,.32,.16)
    + fertile*(.55+.8*front)*vec3(1.1,.8,.34),mix(.32,pollen,grains));
  float stripe=(1.-smoothstep(.06,.29,abs(sin(angle*4.5+.5*3.141593))));
  float guide=.18*resolved*stripe*(1.-smoothstep(.21,.425,r));
  chiLeafSurface *= mix(seed,vec3(fold+.13*tip-guide),smoothstep(.185,.232,r));
}
`;
