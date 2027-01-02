export function draw(kit) {
  const { M } = kit;
  const ring = [[0, 0], [14, 0], [14, 12], [0, 12]];
  const W = kit.wall(ring, { closed: true });
  const ops = [];
  for (let i = 0; i < 4; i++) { ops.push({ s: 2 + i * 3.3, w: 1.2, y: 5, h: 2.2, head: 'seg', sill: {}, hood: { m: M.limestone, key: .2 }, sash: {} }, { s: 2 + i * 3.3, w: 1.4, y: 8.6, h: 2.4, head: 'round', sill: {}, hood: { m: M.terracotta }, sash: { lights: [1, 1] } }); }
  ops.push({ s: 3, w: 4, y: 1.3, h: 2.2, sash: { type: 'plate', transom: .6, frame: M.paintGreen } }, { s: 7, w: 1.4, y: 1.3, h: 2.4, sash: { type: 'door', frame: M.oak } });
  W.skin({ y1: 1.2 }, M.rockLimestone, []); W.skin({ y0: 1.2, y1: 12 }, M.pressedRed, ops.map((o) => ({ ...o, sash: { frame: M.paintGreen, ...o.sash } })));
  W.cornice(0, W.length, 12.4, { h: 1, out: .7, dentils: .3, brackets: 1.5 });
  W.awning(8.5, 13, 3.4); W.sign({ text: 'E. H. ROBINSON DRUGGIST', s: 6.5, y: 4, w: 9, h: .6, bg: '#26231f' });
  kit.slope(ring, 12.4, 15, 1.5, M.slate, { top: M.gravel });
  const bay = kit.wall([[9, 0], [9.8, -1], [11.6, -1], [12.4, 0]]);
  bay.skin({ y0: 4.6, y1: 8 }, M.terracotta, [{ s: bay.length / 2, w: 1.4, y: 5.2, h: 2, sash: {} }]); kit.flat([[9, 0], [9.8, -1], [11.6, -1], [12.4, 0]], 8, M.tin); kit.flat([[9, 0], [9.8, -1], [11.6, -1], [12.4, 0]], 4.6, M.tin, { down: true });
  W.column(.3, 0, 4, .25, M.granite);
  const tower = kit.wall(kit.arcPoints ? [] : [...Array(25)].map((_, i) => [20 + 3 * Math.cos(-Math.PI + i * Math.PI / 12), 3 * Math.sin(-Math.PI + i * Math.PI / 12)]));
  tower.skin({ y1: 10 }, M.brownstone, [1, 3, 5, 7].map((k) => ({ s: k * tower.length / 8, w: 1.1, y: 3, h: 2.5, head: 'round', hood: {}, sash: {} })));
  tower.cornice(0, tower.length, 10.5, {}); kit.lathe(20, 0, [[3.3, 10.5], [1.6, 13], [0, 16]], M.slate, 24);
  kit.gable([0, 20], [10, 20], [10, 26], [0, 26], 4, 7, M.slate); kit.bar([16, -4, 0], [16, -4, 6], .1, M.iron, 8);
}
