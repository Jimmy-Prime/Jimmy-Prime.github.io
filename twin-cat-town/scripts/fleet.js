import * as T from './engine.js';
import { Foundry, brass, copper, darkGold, fire, gear, glass, gold, iron, lamp, tau, timber, verdigris } from './foundry.js';
import { pennant } from './architecture.js';

const both = [-1, 1];
const quarter = tau / 4;
const radius = u => 1.29 * Math.sqrt(1 - (u / 4.7) ** 2);

// Twelve longitudinal gores under tension between the hoops. The linen
// bows out between lashings. Wrapped indices keep the seam continuous.
function gasbag() {
  const vertices = [],
    indices = [];
  const sides = 72,
    stations = 38;
  for (let i = -stations; i <= stations; i++) {
    const x = (i * 0.68) / 6;
    for (let j = 0; j < sides; j++) {
      const a = (tau * j) / sides;
      const billow = Math.abs(Math.sin((Math.PI * i) / 6) * Math.sin(a * 6));
      const r = radius(x) * (1 + 0.038 * billow);
      vertices.push(x, Math.sin(a) * r, Math.cos(a) * r);
      if (i === stations) continue;
      const u = (i + stations) * sides,
        p = u + j,
        q = u + ((j + 1) % sides);
      indices.push(p, p + sides, q, q, p + sides, q + sides);
    }
  }
  const shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  shape.setIndex(indices);
  shape.computeVertexNormals();
  return shape;
}
const envelope = gasbag();
const strap = new T.TorusGeometry(1, 0.021, 8, 64);

function span(m, material, a, b, thickness) {
  m.beam(material, ...a, b[0] - a[0], b[1] - a[1], b[2] - a[2], thickness);
}

// A row of recessed lights between a sill and a continuous cornice.
function gallery(m, length, y, depth, count, h) {
  const step = length / count;
  m.box(timber, 0, y, 0, length, h, depth * 2);
  for (const s of both) {
    for (const k of both) {
      m.box(k > 0 ? verdigris : iron, 0, y + k * h * 0.49, s * depth, length + 0.08, 0.082, 0.13);
      m.box(brass, 0, y + k * h * 0.4, s * (depth + 0.027), length + 0.04, 0.033, 0.066);
    }
    for (let i = 0; i < count; i++) {
      const x = (i - (count - 1) / 2) * step;
      m.box(iron, x, y, s * depth, step * 0.87, h * 0.72, 0.048);
      m.box(i % 5 === 1 ? glass : lamp, x, y, s * (depth + 0.027), step * 0.73, h * 0.61, 0.031);
      m.box(darkGold, x, y + h * 0.11, s * (depth + 0.049), step * 0.77, 0.024, 0.024);
      m.box(copper, x - step * 0.47, y, s * (depth + 0.038), 0.045, h * 0.86, 0.066);
    }
    m.box(glass, s * length * 0.5, y, 0, 0.06, h * 0.66, depth * 1.7);
    for (let j = -1; j <= 1; j++) m.box(brass, s * (length * 0.5 + 0.03), y, j * depth * 0.54, 0.048, h * 0.73, 0.038);
  }
}

function paddle(hull, s) {
  const m = new Foundry();
  gear(m, 0, 0, 0, 0.77, 24);
  m.ring(copper, 0, 0, -s * 0.32, 0.77);
  for (let j = 0; j < 12; j++) {
    const a = (tau * j) / 12;
    m.box(timber, 0.74 * Math.cos(a), 0.74 * Math.sin(a), -s * 0.16, 0.16, 0.065, 0.32, 0, 0, a);
    m.drum(gold, 0.76 * Math.cos(a), 0.76 * Math.sin(a), s * 0.056, 0.037, 0.045, 1, 8, quarter);
  }
  m.drum(iron, 0, 0, -s * 0.24, 0.145, 0.53, 1, 20, quarter);
  return m.mesh(hull, 0, 0.65, s * 1.26);
}

// Tuck five folds of sail under each yard, bound with gaskets. The two
// shrouds fan out towards the deck and the ratlines follow their taper.
function rigging(m, mast) {
  const s = Math.sign(mast);
  for (let j = -10; j < 10; j++) {
    const z = j * 0.083;
    const r = 0.076 + Math.abs(Math.sin(((j + 0.5) * Math.PI) / 4)) * 0.047;
    m.drum('#d2b991', mast, 4.603 - r * 0.37, z + 0.0415, r, 0.084, 1, 9, quarter);
    if (j % 4 === 0) m.drum(timber, mast, 4.624, z, 0.117, 0.029, 1, 9, quarter);
  }
  for (const k of both) {
    const stay = (t, side) => [mast + (0.43 * side - 0.1 * s) * (1 - t), 1.453 + t * 2.46, k * (0.628 - 0.546 * t)];
    for (const side of both) span(m, iron, stay(0, side), stay(1, side), 0.022);
    for (let j = 1; j < 15; j++) span(m, timber, stay(j / 16, -1), stay(j / 16, 1), 0.016);
  }
}

// Bend the centre of a subdivided rope towards the water. Only the
// end on the deck follows the roll, the bollard stays fixed to the quay.
function hawser(scene, hull, cleat, post) {
  const geometry = new T.CylinderGeometry(0.019, 0.019, 1, 6, 10, true);
  const { position } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const t = position.getY(i) + 0.5;
    position.setZ(i, position.getZ(i) + 0.61 * t * (1 - t));
  }
  geometry.computeVertexNormals();
  const line = new T.Mesh(geometry, new T.MeshLambertMaterial({ color: '#896846' }));
  scene.add(line);
  const offset = new T.Vector3();
  return () => {
    hull.localToWorld(offset.copy(cleat)).sub(post);
    line.position.copy(post).addScaledVector(offset, 0.5);
    line.scale.y = offset.length();
    line.rotation.set(Math.acos(offset.y / line.scale.y), Math.atan2(offset.x, offset.z), 0, 'YXZ');
  };
}

// Wrap the packet boat's pilothouse around the forward funnel stay.
// Window mullions and the brow share the wheelhouse's curved front.
function wheelhouse(m) {
  const room = (a, y, r = 1) => [1.43 + 0.454 * r * Math.cos(a), y, 0.469 * r * Math.sin(a)];
  m.drum(timber, 1.43, 2.239, 0, 0.476, 0.269, 1, 12);
  m.drum(verdigris, 1.43, 2.778, 0, 0.51, 0.094, 0.97, 12);
  m.drum(copper, 1.43, 2.87, 0, 0.495, 0.109, 0.43, 12);
  m.drum(brass, 1.43, 2.93, 0, 0.17, 0.052, 1, 12);
  for (let k = 0; k < 12; k++) {
    const a = (k * tau) / 12;
    const pane = room(a + tau / 24, 2.55, 0.962);
    m.box(k % 4 === 2 ? lamp : glass, ...pane, 0.038, 0.383, 0.242, 0, -a - tau / 24);
    m.drum(timber, ...room(a, 2.54), 0.028, 0.438, 1, 8);
    span(m, brass, room(a, 2.36), room(a + tau / 12, 2.36), 0.046);
    span(m, brass, room(a, 2.747, 1.08), room(a + tau / 12, 2.747, 1.08), 0.046);
  }
  for (const s of both) {
    m.beam(iron, 1.01, 1.24, s * 0.673, 0.15, 0.87, s * 0.113, 0.021);
    m.beam(iron, 1.25, 1.24, s * 0.673, 0.15, 0.87, s * 0.113, 0.021);
    for (let j = 0; j < 7; j++) m.beam(timber, 1.029 + j * 0.021, 1.334 + j * 0.12, s * (0.697 + j * 0.015), 0.244, 0, 0, 0.019);
  }
}

function skylight(m) {
  for (const s of both) {
    m.box(timber, s * 1.47, 2.167, 0, 0.73, 0.117, 0.66);
    for (const k of both) {
      m.box(glass, s * 1.47, 2.289, k * 0.16, 0.64, 0.041, 0.351, k * 0.381);
      for (let j = -2; j <= 2; j++) m.box(brass, s * 1.47 + 0.151 * j, 2.314, k * 0.16, 0.022, 0.027, 0.367, k * 0.381);
    }
    m.box(timber, s * 1.47, 2.386, 0, 0.73, 0.058, 0.051);
  }
}

export function vessel(scene, x, z, size, effects, posts, { packet = false } = {}) {
  const m = new Foundry();
  // Loft each strake along the same stations as the deck, rubbing rails
  // and bulwarks. The keel extends below the deepest part of the roll.
  const station = (j, s, h) => {
    const t = j / 16,
      end = Math.abs(t);
    const beam = 0.9 * (1 - end ** 4.6) * (1 + 0.06 * t);
    const sheer = end ** 4 * (0.33 + 0.15 * t);
    return [t * (3.79 + 0.37 * h), h + sheer * Math.max(h, 0), s * beam * (1 - 0.31 * (1 - h) ** 2)];
  };
  const courses = [
    [-0.32, 0.22, copper],
    [0.22, 0.27, brass],
    [0.27, 0.415, '#47443f'],
    [0.415, 0.803, '#3f3a35'],
    [0.803, 0.88, '#47443f'],
    [0.88, 0.94, darkGold],
    [0.94, 1.04, timber],
  ];
  for (let j = -16; j < 16; j++) {
    m.quad('#80593a', station(j, -1, 1.04), station(j, 1, 1.04), station(j + 1, 1, 1.04), station(j + 1, -1, 1.04));
    for (const s of both) {
      const a = station(j, s, 1.04),
        b = station(j + 1, s, 1.04);
      for (const [lo, hi, color] of courses) {
        m.quad(color, station(j, s, lo), station(j + 1, s, lo), station(j + 1, s, hi), station(j, s, hi));
      }
      span(m, copper, a, b, 0.095);
      if (Math.abs(j) < 15) {
        // Lapped steel plates and a pair of rivet courses following the sheer.
        for (const h of [0.384, 0.838]) {
          const [x, y, z] = station(j, s, h);
          m.drum(j % 4 === 0 ? copper : darkGold, x, y, z, 0.021, 0.038, 1, 6, quarter);
        }
        if (j % 4 === 1) span(m, iron, station(j, s, 0.28), station(j, s, 0.88), 0.029);
      }
      for (const lift of [0.2, 0.39]) {
        const raise = ([u, y, v]) => [u, y + lift, v];
        span(m, lift > 0.3 ? brass : iron, raise(a), raise(b), 0.028);
      }
      if (j % 2 === 0) m.drum(iron, a[0], a[1] + 0.21, a[2], 0.023, 0.44, 1, 6);
      if (j % 2 || Math.abs(j) < 4 || Math.abs(j) > 12) continue;
      const [u, y, v] = station(j, s, 0.61);
      m.drum(brass, u, y, v, 0.139, 0.082, 1, 16, quarter);
      const light = (j + (packet ? 4 : 0)) % 10 !== 0;
      m.drum(light ? lamp : glass, u, y, v + s * 0.042, 0.095, 0.031, 1, 20, quarter);
      m.ring(darkGold, u, y, v + s * 0.057, 0.107);
      for (const k of both) m.drum(iron, u + 0.119 * k, y, v + s * 0.048, 0.012, 0.028, 1, 6, quarter);
    }
  }
  const cleats = both.map(s => {
    const [x, y, z] = station(13 * s, -1, 1.04);
    m.drum(iron, x, y + 0.231, z, 0.052, 0.474, 1, 8);
    m.drum(brass, x, y + 0.472, z, 0.092, 0.066, 1, 8);
    return new T.Vector3(x, y + 0.424, z);
  });
  gallery(m, 4.17, 1.53, 0.63, 13, 0.94);
  m.box(verdigris, 0, 2.05, 0, 4.42, 0.12, 1.51);
  for (let j = -6; j <= 6; j++) m.box(copper, j * 0.334, 2.12, 0, 0.031, 0.036, 1.52);
  if (packet) wheelhouse(m);
  else skylight(m);
  for (const s of both) {
    // Flared funnels, ash lips, steam return pipes and funnel stays.
    const u = s * 0.61;
    m.drum(iron, u, 2.26, 0, 0.43, 0.34, 0.74, 24);
    m.drum(copper, u, 3.12, 0, 0.31, 1.63, 0.86, 24);
    for (const h of [2.49, 3.46, 3.89]) {
      m.drum(iron, u, h, 0, 0.32, 0.17, 1, 24);
      m.drum(brass, u, h + 0.079, 0, 0.332, 0.032, 1, 24);
    }
    m.drum(iron, u, 4, 0, 0.278, 0.043, 1, 24);
    for (const k of both) {
      m.drum(brass, u, 2.86, k * 0.36, 0.046, 1.43);
      m.beam(copper, u, 3.57, k * 0.36, 0, 0, -k * 0.12, 0.08);
      m.beam(iron, u, 3.55, k * 0.26, s * 0.94, -1.42, k * 0.41, 0.022);
    }
    const mast = s * 2.79;
    m.drum(timber, mast, 3.21, 0, 0.079, 4.36, 0.46);
    for (const h of [1.38, 3.75, 4.73, 5.34]) m.drum(brass, mast, h, 0, 0.089, 0.094);
    m.drum(copper, mast, 3.84, 0, 0.11, 0.22, 2.24);
    m.drum(iron, mast, 3.98, 0, 0.27, 0.06);
    m.beam(timber, mast, 4.68, -0.89, 0, 0, 1.78, 0.072);
    rigging(m, mast);
    // Paired brass cowl vents on the cabin roof.
    for (const k of both) {
      const x = s * (packet ? 2.01 : 1.84),
        z = k * 0.524;
      m.drum(iron, x, 2.16, z, 0.134, 0.1, 1, 12);
      m.drum(brass, x, 2.38, z, 0.088, 0.45, 1, 12);
      m.globe(copper, x, 2.61, z, 0.124);
      m.drum(brass, x + s * 0.12, 2.61, z, 0.145, 0.157, 1, 16, 0, quarter);
      m.drum(iron, x + s * 0.2, 2.61, z, 0.116, 0.016, 1, 16, 0, quarter);
    }
    for (const k of both) {
      m.beam(iron, mast, 5.31, 0, 0, -0.63, k * 0.86, 0.021);
      m.beam(iron, mast, 4.68, k * 0.86, -s * 0.81, -3.27, -k * 0.04, 0.018);
      m.beam(iron, mast, 4.68, k * 0.86, s * 0.72, -3.22, -k * 0.45, 0.018);
    }
    m.beam(iron, mast, 5.31, 0, s * 1.34, -3.81, 0, 0.022);
    m.beam(iron, mast, 5.31, 0, -s * 1.51, -3.2, 0, 0.021);
    m.drum(iron, s * 3.66, 1.56, 0, 0.039, 0.65);
    m.drum(fire, s * 3.66, 1.93, 0, 0.086, 0.19, 1, 8);
    m.drum(copper, s * 3.66, 2.08, 0, 0.13, 0.13, 0.14, 8);
  }
  pennant(m, -2.79, 4.21, 0, packet ? '#702e2c' : verdigris);
  const hull = m.mesh(scene, x, -1.24, z, 0.16);
  hull.userData.mobile = true;
  hull.userData.place = { craft: 'steamer', title: packet ? '蒸汽郵船' : '槳輪船' };
  hull.scale.setScalar(size);
  const wheels = both.map(s => paddle(hull, s));
  const ropes = cleats.map((cleat, i) => hawser(scene, hull, cleat, posts[i]));
  effects.moor?.(hull, wheels[0]);
  for (const s of both) {
    effects.smoke(hull, s * 0.61, 4, 0, size * 0.4);
    effects.glow(hull, s * 3.66, 1.93, 0, 1.35, '#ffaa4a', 0.65);
  }
  hull.userData.tick = (t, i) => {
    hull.rotation.x = 0.032 * Math.sin(t * 1.04 + i);
    hull.position.y = -1.24 + 0.037 * Math.sin(t * 0.86 + i);
    for (const update of ropes) update();
    for (const wheel of wheels) wheel.rotation.z = -t * (0.45 + i * 0.12);
  };
  return hull;
}

function propeller(parent, s) {
  const rotor = new Foundry();
  rotor.drum(brass, 0, 0, 0, 0.095, 0.29, 0.45, 14, 0, quarter);
  for (let j = 0; j < 3; j++) {
    const a = (j * tau) / 3;
    const point = (r, w) => [w * 0.44, Math.cos(a) * r - Math.sin(a) * w, Math.sin(a) * r + Math.cos(a) * w];
    rotor.quad(copper, point(0.04, -0.028), point(0.48, -0.073), point(0.56, 0.052), point(0.07, 0.047));
    span(rotor, brass, point(0.48, -0.073), point(0.56, 0.052), 0.024);
  }
  return rotor.mesh(parent, -1.96, -1.62, s * 0.91);
}

export function airship(scene, x, y, z, scale, effects, yaw) {
  const m = new Foundry();
  m.part(envelope, '#a28966', 0, 0, 0, 1, 1, 1);
  // External hoops follow the ellipsoid. Narrow longitudinal ribs join the
  // hoop stations, with a little clearance for the inflated linen panels.
  for (let j = -6; j <= 6; j++) {
    const u = j * 0.68,
      r = radius(u) + 0.022;
    m.part(strap, j % 2 ? iron : darkGold, u, 0, 0, r, r, 1.53, 0, quarter);
    for (let k = 0; k < 12; k++) {
      const a = (k * tau) / 12;
      const point = v => [v, (radius(v) + 0.012) * Math.sin(a), (radius(v) + 0.012) * Math.cos(a)];
      if (j < 6) {
        span(m, copper, point(u), point(u + 0.34), 0.022);
        span(m, copper, point(u + 0.34), point(u + 0.68), 0.022);
      }
      if (k % 3 === 0) m.box(brass, ...point(u), 0.12, 0.082, 0.082);
    }
  }
  for (const s of both) {
    // The harbour's winged orrery, repeated on the embossed hull plates.
    m.drum(copper, 0, 0, s * 1.332, 0.448, 0.085, 1, 32, quarter);
    m.drum(verdigris, 0, 0, s * 1.38, 0.389, 0.024, 1, 32, quarter);
    m.ring(brass, 0, 0, s * 1.404, 0.386);
    m.ring(gold, 0, 0, s * 1.441, 0.282, 0.89, 0, 0.62);
    m.globe(gold, 0, 0, s * 1.431, 0.142, 0.142, 0.083);
    for (const k of both)
      for (let j = 0; j < 4; j++) {
        const b = 0.2 - j * 0.105;
        const x = k * (1.2 - 0.157 * j);
        m.quad(
          j % 2 ? brass : darkGold,
          [k * 0.36, b, s * 1.37],
          [x, b + 0.16, s * 1.307],
          [x + k * 0.12, b + 0.255, s * 1.29],
          [k * 0.36, b + 0.09, s * 1.37],
        );
      }
    m.globe(copper, s * 4.43, 0, 0, 0.52, 0.61, 0.61);
    m.drum(brass, s * 4.22, 0, 0, 0.591, 0.12, 1, 36, 0, quarter);
    m.globe(fire, s * 4.94, 0, 0, 0.11);
    // Four stabilizers with an internal truss and a brass leading edge.
    for (const vertical of [false, true]) {
      const p = (u, r) => (vertical ? [u, s * r, 0] : [u, 0, s * r]);
      const a = p(-3.2, 0.72),
        b = p(-4.54, 1.49),
        c = p(-5.31, 1.34),
        d = p(-4.54, 0.16);
      m.quad(verdigris, a, b, c, d);
      for (const [from, to] of [
        [a, b],
        [b, c],
        [c, d],
        [d, a],
        [b, d],
      ])
        span(m, darkGold, from, to, 0.057);
    }
    for (let j = -4; j <= 4; j++) {
      const u = j * 0.68,
        r = radius(u);
      const sling = [u, -r * 0.707, s * r * 0.707];
      m.drum(brass, ...sling, 0.06, 0.084, 1, 8, quarter);
      span(m, iron, sling, [u * 0.61, -1.55, s * 0.43], 0.026);
      if (j % 2 === 0) span(m, brass, sling, [u * 0.3, -1.55, s * 0.43], 0.021);
    }
    // Open maintenance galleries below the engine struts.
    m.box(timber, 0.39, -2.095, s * 0.49, 2.57, 0.061, 0.24);
    m.box(brass, 0.39, -1.877, s * 0.6, 2.57, 0.029, 0.029);
    for (let j = 0; j < 9; j++) m.box(iron, -0.89 + 0.32 * j, -1.98, s * 0.6, 0.027, 0.218, 0.027);
    m.beam(iron, -0.98, -1.83, s * 0.29, -0.46, 0.21, s * 0.62, 0.097);
    m.drum(copper, -1.36, -1.62, s * 0.91, 0.19, 1.03, 0.62, 18, 0, quarter);
    for (let j = 0; j < 5; j++) m.drum(brass, -1.64 + j * 0.15, -1.62, s * 0.91, 0.17 + j * 0.009, 0.045, 1, 16, 0, quarter);
  }
  gallery(m, 3.54, -1.81, 0.395, 11, 0.56);
  m.globe(verdigris, 0, -2.05, 0, 1.86, 0.28, 0.49);
  m.box(brass, 0, -2.25, 0, 2.28, 0.088, 0.11);
  m.globe(glass, 1.71, -1.8, 0, 0.48, 0.32, 0.41);
  m.ring(brass, 1.79, -1.8, 0, 0.41, 0, quarter);
  // Glazing bars bent over the curved bow, with a small navigation light
  // and double stays from the trailing edge to the last envelope hoop.
  for (let j = 0; j < 8; j++) {
    const a = (j * tau) / 8;
    const point = t => [1.71 + 0.489 * Math.sin(t), -1.8 + 0.329 * Math.cos(t) * Math.cos(a), 0.418 * Math.cos(t) * Math.sin(a)];
    for (let k = 1; k < 10; k++) span(m, brass, point((k * tau) / 40), point(((k + 1) * tau) / 40), 0.019);
  }
  m.globe(fire, 2.203, -1.8, 0, 0.048);
  for (const s of both) {
    span(m, iron, [-4.55, 1.45, 0], [-4.55, 0, 1.45 * s], 0.017);
    span(m, iron, [-4.55, -1.45, 0], [-4.55, 0, 1.45 * s], 0.017);
    for (let j = -3; j <= 3; j++) {
      const x = j * 0.68,
        r = radius(x);
      m.box(brass, x, -0.714 * r, s * 0.707 * r, 0.134, 0.123, 0.09, 0.76 * s);
      m.drum(iron, x, -0.714 * r, s * (0.707 * r + 0.043), 0.022, 0.045, 1, 6, quarter);
    }
  }
  const hull = m.mesh(scene, x, y, z, yaw);
  hull.userData.mobile = true;
  hull.userData.place = { craft: 'airship', title: '蒸汽飛艇' };
  hull.scale.setScalar(scale);
  const rotors = both.map(s => propeller(hull, s));
  hull.userData.tick = t =>
    rotors.forEach((rotor, i) => {
      rotor.rotation.x = t * (i ? 6 : -6);
    });
  effects.glow(hull, 4.95, 0, 0, 1.9, '#ffd07c', 0.72);
  effects.glow(hull, -4.95, 0, 0, 1.45, '#ff8a3d', 0.58);
  return hull;
}
