/** Time and Fortune's Lido. Each parasol carries four chairs over a
 * raised deck. Keep guests and their refreshments on that same level. */
export function lidoDeck(terraces,e,n) {
  return terraces.find(([,x,z,,yaw,,w,d])=>{
    const a=yaw*Math.PI/180, c=Math.cos(a), s=Math.sin(a);
    return Math.abs((e-x)*c-(n-z)*s)<w/2 && Math.abs((e-x)*s+(n-z)*c)<d/2;
  });
}

// Reconstructed parties. The whole terrace fits inside one near view,
// so stay within the seated figure budget even when every chair is visible.
// Each entry is a table center and its two opposite chair indices. Adding
// another furnishing elsewhere cannot move a visitor or their drink.
// Chair index runs from local +Z through +X, −Z, −X.
const parties = [
  [2032.6974, -3214.5734, 0, 2],
  [2037.2584, -3203.0867, 0, 2],
  [2035.0934, -3212.617, 1, 3],
  [2034.7156, -3199.1868, 1, 3],
  [2037.2938, -3205.7564, 0, 2],
  [2034.7402, -3201.9731, 1, 3],
  [2032.1279, -3196.0806, 1, 3],
];
export function lidoPlaces(e,n,tier='full') {
  const i = parties.findIndex(([x,y]) => x === e && y === n);
  const tables = tier === 'light' ? 2 : tier === 'balanced' ? 4 : parties.length;
  return i < 0 || i >= tables ? [] : parties[i].slice(2);
}
