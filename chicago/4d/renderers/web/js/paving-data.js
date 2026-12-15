// 1933 paving has many shared edges. Read signed delta varints without
// rounding the centimetre coordinates or changing the order of the faces.
function unpack(text,stride) {
  const bytes=atob(text), values=[];
  let value=0, bits=0;
  for(let i=0;i<bytes.length;i++) {
    const byte=bytes.charCodeAt(i);
    if(bits>28 || (bits===28 && byte>15)) throw new Error('Paving delta overflow');
    value|=(byte&127)<<bits;
    if(byte&128) {bits+=7;continue;}
    const delta=(value>>>1)^-(value&1);
    values.push((values[values.length-stride]??0)+delta);
    bits=value=0;
  }
  if(bits) throw new Error('Truncated paving delta');
  return values;
}

export function pavingData(walk) {
  if(!('delta_cm' in walk)) {
    return {coords:walk.en_cm.split(' ').map(Number),indices:walk.triangles.split(' ').map(Number)};
  }
  const coords=unpack(walk.delta_cm,2);
  const indices=unpack(walk.delta_triangles,1);
  if(!coords.length || coords.length%2 || !indices.length || indices.length%3 ||
      indices.some(i=>i<0||i>=coords.length/2)) throw new Error('Invalid paving geometry');
  return {coords,indices};
}
