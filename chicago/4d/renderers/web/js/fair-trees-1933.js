// The guide lists elms, maples and Lombardy poplars. The maple and both
// arborvitae forms are visual stand-ins where the planting record is generic.
import { streetHabit1871 } from './street-trees-1871.js';

const spreads = {elm: .85, deciduous: .70, poplar: .29, conifer: .35, cypress: .21};
export const TUB_HEIGHT = .11;

// The top of a tubbed tree includes its tub. Keep both on one trace point.
export function fairStem(kind,e,n,y,h) {
  if (!Object.hasOwn(spreads, kind)) return null;
  const base = kind === 'cypress' ? h * TUB_HEIGHT : 0;
  return {e, n, y:y+base, h:h-base, crownW:spreads[kind]*h*(1+.062*Math.cos(e*1.423+n*2.259)), fairKind:kind};
}

export function fairCanopy(elm, streetSpec, mode, date) {
  // TreeInstances grows each family at its median planted height. Use
  // planted stock girths and the 1871 long bark grain and seasonal mottling.
  const planted = (spec, dbh, spreadK) => ({
    ...streetHabit1871(spec, mode), h:[20,20], dbh, spreadK, sinkM:.1,
  });
  const maple = streetSpec('acer_saccharinum',mode,date);
  const poplar = planted(streetSpec('populus_deltoides',mode,date), [.38,.55], .49);
  const evergreen = (arch,spreadK,dark,light) => ({
    arch, speciesId:arch, common:'Ornamental evergreen', evergreen:true, form:'columnar',
    h:[20,20], spreadK, dbh:[.20,.29], dark, light, bark:0x674738, barkRun:3.2,
    mottle:{dark:0x42603d,light:0x87a367,k:.28}, sinkM:.066, conf:1,
  });
  return {
    elm:planted(elm,[.34,.48],spreads.elm),
    // Keep the split leaders of the young maples above the esplanade hedges.
    deciduous:{...planted(maple,[.24,.37],spreads.deciduous), minRad:{far:.05,distant:.05}},
    poplar:{...poplar, arch:'populus_nigra_italica', speciesId:'populus_nigra_italica',
      common:'Lombardy poplar', form:'columnar', lean:.009},
    conifer:evergreen('thuja_occidentalis',.51,0x213e2c,0x63865d),
    cypress:evergreen('thuja_column',.52,0x1c452a,0x5a783c),
  };
}
