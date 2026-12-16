import { Foundry, brass, copper, fire, gear, gold, granite, iron, limestone, tau, verdigris } from './foundry.js';

export const hubHeight = 12.57;
export const monument = {
  title: '擎日天儀', subject: '雙貓城的第七座地標', name: '日輪廣場', thread: '紀念碑',
  story: '六道銅環各循自己的軌道。兩翼一邊朝家，一邊朝海。把時間留給真正值得打磨的事，鑄成日輪外緣的四十五道金刻。',
  x: 0, z: -8.4, kind: 'orrery',
};

// Hammered, tapering metal feathers: two folded facets and a gilded central spar.
function wings(m, s) {
  for (let i = 0; i < 13; i++) {
    const t = i / 12;
    const root = [s * (1.6 + t * 1.54), 8.9 + t * .9, -.3 - t * .28];
    const tip = [s * (4.42 + 4.54 * t), 7.23 + t * 8.9, -.34 - t * 1.1];
    const mid = root.map((v, j) => v + (tip[j] - v) * .66);
    const left = [mid[0] - s * .13, mid[1] + .44, mid[2] - .22];
    const right = [mid[0] + s * .13, mid[1] - .44, mid[2] - .22];
    m.quad(verdigris, root, left, tip, mid);
    m.quad(i % 3 ? copper : brass, root, mid, tip, right);
    // Stamped ribs diverge from the fold; the reverse has its own copper spine.
    for (const edge of [left, right]) {
      for (const t of [.42,.65,.86]) {
        const a = root.map((v,j) => v+(mid[j]-v)*(t-.16));
        const b = root.map((v,j) => v+(edge[j]-v)*t);
        m.beam(brass,...a,...b.map((v,j) => v-a[j]),.026);
      }
      m.beam(copper,...root,...edge.map((v,j) => v-root[j]),.036);
    }
    m.beam(gold, ...root, ...tip.map((v, j) => v - root[j]), .048);
    m.beam(brass, ...right, ...tip.map((v, j) => v - right[j]), .063);
  }
  for (const [y, material, d] of [[9.32, iron, .42], [9.57, brass, .12], [9.04, copper, .14]]) {
    m.beam(material, s * 1.3, y, 0, s * 3.73, 1.51, -.33, d);
    m.beam(material, s * 5.03, y + 1.51, -.33, s * 3.93, 4.91, -1.11, d * .6);
  }
  gear(m, s * 3.64, 10.1, .04, .84, 26);
  gear(m, s * 4.87, 10.58, -.11, .46, 16, copper);
}

export function orrery(scene, glow, corona) {
  const m = new Foundry();
  // Processional stairs, stone plinth, copper bands, and the eight load-bearing fins.
  for (let i = 0; i < 12; i++) m.drum(i % 4 === 3 ? limestone : granite, 0, i * .115, 0, 4 - i * .103, .14, 1, 24);
  for (const [y, r, h, color, taper] of [
    [1.5, 2.98, .38, iron], [1.74, 3, .12, brass], [2.08, 2.75, .58, granite, .87],
    [2.46, 2.6, .24, copper], [4.43, 2.21, 3.8, iron, .76], [6.48, 2.05, .32, brass],
    [6.79, 2.36, .33, verdigris], [7.03, 2.36, .14, gold], [7.59, 2.16, 1, iron, .65],
    [8.33, 1.63, .64, copper], [8.73, 1.8, .18, brass],
  ]) m.drum(color, 0, y, 0, r, h, taper, 24);
  for (let i = 0; i < 16; i++) {
    const a = tau * i / 16, x = Math.sin(a), z = Math.cos(a);
    m.beam(i % 2 ? brass : verdigris, x * 2.63, 2.3, z * 2.63, -x * .84, 4.24, -z * .84, i % 2 ? .16 : .42);
    m.box(fire, x * 2.1, 4.45, z * 2.1, .08, 3.42, .08, -.123, a);
    m.drum(brass, x * 2.16, 7.23, z * 2.16, .075, .49, 1, 8);
  }
  gear(m, 0, 4.52, 2.28, 1.22, 30);
  for (const s of [-1, 1]) {
    wings(m, s);
    m.beam(iron, s * 1.71, 6.82, 0, s * 1.96, 3.4, 0, .41);
    m.beam(gold, s * 1.71, 6.82, .24, s * 1.96, 3.4, 0, .077);
    m.beam(brass, s * 3.38, 9.58, -.3, s * .43, 3.82, .3, .18);
  }
  const hub = hubHeight;
  m.ring(brass, 0, hub, 0, 3.78);
  m.ring(iron, 0, hub, -.12, 3.48);
  for (let i = 0; i < 45; i++) {
    const a = tau * i / 45;
    m.box(i % 5 === 0 ? fire : gold, 3.6 * Math.cos(a), hub + 3.6 * Math.sin(a), .11,
      i % 5 === 0 ? .74 : .37, .067, .19, 0, 0, a);
  }
  m.ring(copper,0,hub,-.19,3.79);
  for (let j = 0; j < 45; j++) {
    const a = tau*(j+.5)/45, x = Math.cos(a), y = Math.sin(a);
    m.drum(gold,3.78*x,hub+3.78*y,.126,.046,.077,1,8,tau/4);
    m.box(verdigris,3.62*x,hub+3.62*y,-.145,.27,.254,.061,0,0,a);
  }
  m.drum(brass, 0, hub + 4.51, 0, .24, 1.66, 0, 8);
  m.globe(fire, 0, hub, 0, 1.06);
  const tower = m.mesh(scene, monument.x, 0, monument.z, .13);
  tower.userData.place = monument;
  glow(tower, 0, hub, 1.18, 10, '#ff993e', .89);
  corona?.(tower, 0, hub, 0);
  const rings = [];
  for (let i = 0; i < 6; i++) {
    const band = new Foundry();
    const r = 1.51 + i * .32;
    band.ring(i % 2 ? gold : copper, 0, 0, 0, r);
    band.globe(i % 2 ? fire : gold, r, 0, 0, .136);
    const axis = band.mesh(tower, 0, hub, 0);
    axis.rotation.order = 'YXZ';
    axis.rotation.x = .32 + i * .39;
    rings.push(axis);
  }
  tower.userData.tick = t => rings.forEach((axis, i) => {
    axis.rotation.y = i * 1.05 + t * (i % 2 ? .146 : -.11);
    axis.rotation.z = i * 1.52 + t * .19;
  });
  return tower;
}
