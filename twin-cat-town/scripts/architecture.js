import { randomSequence } from './model.js';
import { CylinderGeometry } from './engine.js';
import { dialMinutes } from './celestial.js';
import {
  Foundry,
  brass,
  brick,
  copper,
  darkGold,
  fire,
  glass,
  gold,
  granite,
  iron,
  lamp,
  limestone,
  plaster,
  slate,
  soot,
  tau,
  tile,
  timber,
  verdigris,
} from './foundry.js';

const both = [-1, 1];

// A recessed attic light with timber cheeks and individual lead flashings.
// Its rear edge buries into the main pitch, even on the steep inn gable.
function dormer(m, x, y, z, s, depth, cover) {
  const front = x + s * 0.024;
  const peak = [front, y + 0.49, z];
  const foot = [front, y + 0.31, z - 0.223];
  const end = [front, y + 0.31, z + 0.223];
  const run = -s * depth;
  m.quad(plaster, foot, end, peak, peak);
  m.box(timber, x, y + 0.151, z, 0.075, 0.34, 0.414);
  m.box(lamp, front + s * 0.022, y + 0.159, z, 0.035, 0.247, 0.328);
  m.box(iron, front + s * 0.045, y + 0.162, z, 0.028, 0.251, 0.021);
  m.box(iron, front + s * 0.045, y + 0.184, z, 0.028, 0.018, 0.32);
  m.box(copper, x, y + 0.021, z, 0.17, 0.046, 0.48);
  for (const k of both) {
    const edge = z + k * 0.228;
    m.box(timber, x + run * 0.5, y + 0.13, edge - k * 0.031, depth, 0.324, 0.044);
    m.beam(timber, ...peak, 0, -0.18, k * 0.23, 0.05);
    m.quad(
      cover,
      [front + s * 0.06, y + 0.513, z],
      [front + run, y + 0.513, z],
      [front + run, y + 0.304, edge],
      [front + s * 0.06, y + 0.304, edge],
    );
    m.beam(copper, front + s * 0.06, y + 0.308, edge, run - s * 0.06, 0, 0, 0.034);
  }
}

// All plans face local +Z. A gable may be repeated across a street frontage
// or left open to show the beams in an unfinished workshop.
export function gable(m, x, y, w, d, rise, cover, wall, frame = timber) {
  const ow = cover ? w + 0.07 : w;
  const od = cover ? d + 0.08 : d;
  for (const s of both) {
    const tip = [x, y + rise, s * d];
    if (wall) m.quad(wall, [x - w, y, s * d], [x + w, y, s * d], tip, tip);
    if (cover) m.quad(cover, [x + s * ow, y - 0.05, -od], [x + s * ow, y - 0.05, od], [x, y + rise + 0.02, od], [x, y + rise + 0.02, -od]);
  }
  for (let i = 0; i <= 4; i++) {
    const z = d * (i / 2 - 1);
    if (cover && i > 0 && i < 4) continue;
    m.box(frame, x, y, z, 2 * w, 0.093, 0.093);
    m.box(frame, x, y + rise / 2, z, 0.086, rise, 0.092);
    for (const s of both) {
      m.beam(frame, x, y + rise, z, s * ow, -rise - (cover ? 0.05 : 0), 0, 0.088);
      m.beam(frame, x, y, z, (s * w) / 2, rise / 2, 0, 0.047);
    }
  }
  m.box(frame, x, y + rise + 0.02, 0, 0.11, 0.105, 2 * od + 0.16);
  if (cover) {
    // Copper gutter, projecting rafters and a shadow line under both eaves.
    for (const s of both) {
      m.box(frame, x + s * ow, y - 0.066, 0, 0.11, 0.12, 2 * od + 0.08);
      m.box(copper, x + s * (ow + 0.047), y - 0.054, 0, 0.077, 0.078, 2 * od + 0.11);
      for (let j = -4; j <= 4; j++) {
        m.beam(frame, x + s * (ow - 0.17), y - 0.23, j * od * 0.24, s * 0.16, 0.15, 0, 0.063);
      }
      if (wall && w > 0.72) {
        // Half-timbering follows the actual pitch, also at the back gable.
        for (const k of both) {
          m.box(frame, x + k * w * 0.46, y + rise * 0.267, s * d, 0.058, rise * 0.534, 0.092);
          m.beam(frame, x + k * w * 0.46, y, s * d, k * w * 0.28, rise * 0.26, 0, 0.056);
        }
      }
    }
    if (cover === slate || cover === tile) {
      const count = Math.ceil(od * 11);
      for (let i = 0; i < count; i++)
        m.drum(cover, x, y + rise + 0.035, od * ((2 * i + 1) / count - 1), 0.087, (2 * od) / count, 0.9, 8, tau / 4);
      if (w > 0.81 && rise > 1.03) for (const s of both) dormer(m, x + s * ow * 0.71, y + rise * 0.28, s * od * 0.22, s, 0.59 * ow, cover);
    } else m.box(darkGold, x, y + rise + 0.08, 0, 0.084, 0.06, 2 * od + 0.18);
    for (const s of both) {
      m.drum(iron, x, y + rise + 0.24, s * od, 0.024, 0.34, 0.2, 6);
      m.globe(darkGold, x, y + rise + 0.16, s * od, 0.046);
    }
  }
}

export function vault(m, x, y, w, d, h, cover) {
  const p = (j, z) => [x + w * Math.cos((j * tau) / 32), y + h * Math.sin((j * tau) / 32), z];
  let arc = 0;
  for (let i = 0; i < 16; i++) {
    const a = p(i, -d),
      b = p(i + 1, -d);
    const start = arc;
    arc += Math.hypot(b[0] - a[0], b[1] - a[1]);
    m.quad(cover, a, p(i, d), p(i + 1, d), b, [start, arc]);
    if (cover === glass) for (const z of [-0.5, 0, 0.5]) m.beam(iron, ...p(i, z * d), b[0] - a[0], b[1] - a[1], 0, 0.026);
    for (const s of both) {
      const a = p(i, s * d),
        b = p(i + 1, s * d);
      m.quad(glass, [x, y, s * d], a, b, [x, y, s * d]);
      m.beam(darkGold, ...a, b[0] - a[0], b[1] - a[1], 0, 0.068);
      if (i % 2 === 0) m.beam(iron, x, y, s * d, a[0] - x, a[1] - y, 0, 0.041);
    }
    if (i % 2 === 0) m.beam(i % 4 === 0 ? darkGold : iron, ...p(i, -d), 0, 0, d * 2, 0.056);
  }
}

// Tapered shafts with a slight entasis and sixteen cut flutes. The
// analytic normal also closes the seam at the back of the column.
function carvedShaft() {
  const shape = new CylinderGeometry(0.8, 1, 1, 64, 5, true);
  const { position, normal } = shape.attributes;
  for (let i = 0; i < position.count; i++) {
    const x = normal.getX(i),
      z = normal.getZ(i),
      t = position.getY(i) + 0.5;
    const angle = 16 * Math.atan2(x, z);
    const r = 0.964 + 0.031 * Math.cos(angle) + 0.061 * Math.sin(Math.PI * t);
    const slope = -0.38 * Math.sin(angle);
    position.setXYZ(i, r * position.getX(i), t - 0.5, r * position.getZ(i));
    normal.setXYZ(i, x - z * slope, 0.2 - 0.19 * Math.cos(Math.PI * t), z + x * slope);
  }
  return shape;
}
const shaft = carvedShaft();

export function portico(m, w, d, h, stone = limestone) {
  stone = stone === limestone ? '#b7a58b' : '#686059';
  for (let j = 0; j < 6; j++) {
    const x = (j - 2.5) * w * 0.39;
    m.part(shaft, stone, x, h / 2, d + 0.33, 0.13, h, 0.13);
    // Stepped stone plinth & molded capital.
    m.box(granite, x, 0.11, d + 0.33, 0.38, 0.22, 0.38);
    m.box(stone, x, 0.25, d + 0.33, 0.31, 0.1, 0.31);
    m.drum(darkGold, x, 0.32, d + 0.33, 0.17, 0.05, 1, 16);
    m.drum(stone, x, h - 0.22, d + 0.33, 0.16, 0.11, 1.25, 16);
    m.box(stone, x, h - 0.13, d + 0.33, 0.35, 0.09, 0.35);
    m.drum(darkGold, x, h - 0.28, d + 0.33, 0.155, 0.045, 1, 16);
  }
  m.box(stone, 0, h - 0.02, d + 0.26, w * 2 + 0.42, 0.18, 0.72);
  m.box(stone, 0, h + 0.1, d + 0.28, w * 2 + 0.54, 0.1, 0.84);
  for (let i = -9; i <= 9; i++) {
    m.box(stone, (i * (w + 0.18)) / 9, h + 0.03, d + 0.65, 0.06, 0.065, 0.08);
  }
  m.box(darkGold, 0, h + 0.17, d + 0.28, w * 2 + 0.58, 0.068, 0.88);
}

export function pennant(m, x, y, z, color) {
  m.drum(brass, x, y + 0.61, z, 0.024, 1.22);
  const edge = (i, top) => {
    const t = i / 16;
    return [
      x + 0.86 * t,
      y + (top ? 1.2 : 0.76) - 0.086 * Math.sin(4 * t) + 0.023 * Math.sin(13 * t),
      z + 0.13 * Math.sin(7 * t) + 0.031 * Math.sin(17 * t),
    ];
  };
  for (let i = 0; i < 16; i++) {
    m.quad(color, edge(i, true), edge(i + 1, true), edge(i + 1, false), edge(i, false));
    const a = edge(i, false),
      b = edge(i + 1, false);
    m.beam(darkGold, ...a, b[0] - a[0], b[1] - a[1], b[2] - a[2], 0.018);
  }
}

// A pitched four-sided roof, including the raised standing seams at the hips.
export function roof(m, y, w, d, rise, pitch, color) {
  const corner = (x, z, up) => [x * w * (up ? pitch : 1), y + rise * up, z * d * (up ? pitch : 1)];
  for (const s of both) {
    m.quad(color, corner(-1, s, 0), corner(1, s, 0), corner(1, s, 1), corner(-1, s, 1));
    m.quad(color, corner(s, -1, 0), corner(s, 1, 0), corner(s, 1, 1), corner(s, -1, 1));
    for (const k of both) m.beam(darkGold, ...corner(s, k, 0), s * w * (pitch - 1), rise, k * d * (pitch - 1), 0.052);
    if (color === glass) {
      // The long panes sit between bronze glazing bars and iron purlins.
      for (let i = 1; i < 6; i++) {
        const t = i / 6,
          size = 1 - t * (1 - pitch);
        m.box(iron, 0, y + t * rise, s * size * d, 2 * w * size, 0.029, 0.031);
        m.box(iron, s * size * w, y + t * rise, 0, 0.031, 0.029, 2 * d * size);
      }
      for (let i = -3; i <= 3; i++) {
        const z = (i * d) / 4;
        m.beam(iron, s * w, y, z, s * w * (pitch - 1), rise, z * (pitch - 1), 0.024);
      }
    }
    for (let i = -4; i <= 4; i++) {
      const x = (i * w) / 5;
      m.beam(iron, x, y, s * d, x * (pitch - 1), rise, s * d * (pitch - 1), 0.023);
    }
  }
  m.box(iron, 0, y + rise, 0, w * pitch * 2, 0.078, d * pitch * 2);
  m.box(darkGold, 0, y + rise + 0.055, 0, w * pitch * 2 + 0.07, 0.05, d * pitch * 2 + 0.07);
  for (const s of both) {
    m.drum(darkGold, s * w * pitch, y + rise + 0.18, 0, 0.028, 0.28, 0.25, 6);
  }
}

export function chimney(m, x, z, h, r) {
  m.drum(brick, x, h / 2, z, r, h, 0.74, 12);
  for (const p of [0.53, 0.78, 0.89, 0.95, 1]) m.drum(p === 1 ? copper : iron, x, p * h, z, r * (1.14 - p * 0.26), 0.086);
  m.drum(soot, x, h + 0.053, z, r * 0.68, 0.021);
}

export function dome(m, x, y, z, r) {
  m.drum(iron, x, y, z, r * 0.98, 0.39, 1, 24);
  m.drum(darkGold, x, y + 0.2, z, r * 1.07, 0.115, 1, 24);
  m.globe(verdigris, x, y + 0.19, z, r, r * 1.08, r);
  for (let i = 0; i < 12; i++) {
    const a = (i * tau) / 12;
    const u = Math.cos(a),
      v = Math.sin(a);
    for (let j = 0; j < 6; j++) {
      const b = (j * tau) / 24,
        c = b + tau / 24;
      const dr = r * (Math.cos(c) - Math.cos(b));
      m.beam(
        i % 2 ? brass : darkGold,
        x + r * Math.cos(b) * u,
        y + 0.19 + 1.08 * r * Math.sin(b),
        z + r * Math.cos(b) * v,
        u * dr,
        1.08 * r * (Math.sin(c) - Math.sin(b)),
        v * dr,
        0.046,
      );
    }
    m.box(i % 2 ? lamp : glass, x + r * 0.985 * u, y, z + r * 0.985 * v, r * 0.24, 0.22, 0.057, 0, Math.PI / 2 - a);
  }
  const top = y + 1.04 * r;
  m.drum(brass, x, top + 0.28, z, r * 0.22, 0.21);
  m.drum(fire, x, top + 0.49, z, r * 0.14, 0.34);
  m.drum(copper, x, top + 0.95, z, r * 0.26, 0.8, 0);
}

// Set each numeral in the plane of the enamel, with the strokes pointing
// towards the centre of the dial. The two independent hands sit above it.
function chapters(m, y, z, r) {
  const numerals = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  for (let hour = 0; hour < 12; hour++) {
    const a = (hour * tau) / 12,
      sin = Math.sin(a),
      cos = Math.cos(a);
    const point = (u, v) => [r * (sin * v + cos * u), y + r * (cos * v - sin * u), z];
    function mark(start, end, width) {
      m.quad(iron, point(start - width, 0.568), point(start + width, 0.568), point(end + width, 0.798), point(end - width, 0.798));
    }
    const letters = [...numerals[hour]];
    const space = c => (c === 'I' ? 0.061 : 0.121);
    let u = -0.5 * letters.reduce((sum, c) => sum + space(c), 0);
    for (const c of letters) {
      const k = u + space(c) * 0.5;
      if (c === 'I') mark(k, k, 0.013);
      else {
        const half = c === 'X' ? 0.046 : 0;
        mark(k + half, k - 0.045, 0.015);
        mark(k - half, k + 0.045, 0.009);
      }
      u += space(c);
    }
  }
}

export function clock(m, moving, y, z, r) {
  const quarter = tau / 4;
  m.drum(iron, 0, y, z, r * 1.09, 0.13, 1, 48, quarter);
  m.drum('#d6bf92', 0, y, z + 0.09, r * 0.96, 0.044, 1, 48, quarter);
  m.ring(brass, 0, y, z + 0.13, r);
  m.ring(darkGold, 0, y, z + 0.118, r * 0.518);
  m.ring(iron, 0, y, z + 0.121, r * 0.861);
  m.ring(brass, 0, y, z + 0.117, r * 0.153);
  chapters(m, y, z + 0.12, r);
  for (let i = 0; i < 60; i++) {
    const a = (tau * i) / 60,
      hour = i % 5 === 0;
    const radius = r * (hour ? 0.891 : 0.911);
    m.box(
      iron,
      radius * Math.cos(a),
      y + radius * Math.sin(a),
      z + 0.122,
      r * (hour ? 0.101 : 0.045),
      r * (hour ? 0.043 : 0.022),
      0.025,
      0,
      0,
      a,
    );
  }
  for (const period of [720, 60]) {
    const hand = new Foundry();
    const len = r * (period === 60 ? 0.82 : 0.58);
    const w = period === 60 ? 0.035 : 0.049;
    hand.box(iron, 0, len * 0.36, 0, w, len * 1.06, 0.03);
    hand.ring(iron, 0, -0.12 * r, 0, r * 0.074);
    const tip = [0, len, 0];
    hand.quad(iron, [-w, len * 0.82, 0], [0, len * 0.64, 0], [w, len * 0.82, 0], tip);
    moving(hand, 0, y, z + (period === 60 ? 0.194 : 0.157), time => (-tau * dialMinutes(time)) / period);
  }
  m.drum(brass, 0, y, z + 0.211, r * 0.078, 0.046, 1, 12, quarter);
}

export function balcony(m, y, z, w) {
  m.box(granite, 0, y, z + 0.2, w * 2, 0.078, 0.44);
  m.box(iron, 0, y + 0.31, z + 0.41, w * 2, 0.041, 0.034);
  m.box(darkGold, 0, y + 0.34, z + 0.41, w * 2, 0.028, 0.052);
  for (let i = -9; i <= 9; i++) {
    const x = (i * w) / 9;
    m.box(iron, x, y + 0.16, z + 0.41, 0.019, 0.32, 0.022);
    if (i % 3 === 0) {
      m.drum(darkGold, x, y + 0.37, z + 0.41, 0.035, 0.076, 0.31, 6);
      m.beam(iron, x, y - 0.21, z, 0, 0.17, 0.35, 0.043);
    }
  }
}

// Small split leaves drape over the lintels, with the midrib raised off
// the wall, so the edge catches sunlight from either side of the lane.
function leaf(m, x, y, z, width, angle, index) {
  const dx = Math.sin(angle) * width,
    dy = Math.cos(angle) * width;
  const root = [x, y, z],
    tip = [x + dx, y + dy, z + 0.024];
  const vein = [x + 0.39 * dx, y + 0.39 * dy, z + 0.029];
  const colors = ['#526437', '#39452b', '#77803e', '#495731'];
  for (const side of both) {
    const lobe = [x + 0.15 * dx + side * dy * 0.495, y + 0.15 * dy - side * dx * 0.495, z + 0.009];
    const shoulder = [x + 0.56 * dx + side * dy * 0.28, y + 0.56 * dy - side * dx * 0.28, z + 0.021];
    const shade = colors[(index + side + 1) % 4];
    m.quad(shade, root, lobe, shoulder, vein);
    m.quad(shade, vein, shoulder, tip, tip);
  }
}

function creeper(m, w, d, h) {
  const rand = randomSequence(Math.round(415 * w + 271 * d + 113 * h));
  const s = rand() < 0.5 ? -1 : 1;
  for (let j = 0; j < 4; j++) {
    let x = s * (w - 0.09),
      y = 0.027,
      z = d + 0.124;
    const top = h * (0.32 + 0.61 * rand());
    const steps = Math.ceil(top / 0.065);
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const u = s * (w - 0.12 + 0.092 * Math.sin(i * 0.48 + j) - j * 0.166 * t ** 3);
      const b = 0.027 + top * t,
        v = d + 0.14 + 0.057 * Math.sin(i * 0.36 + j);
      m.beam('#423921', x, y, z, u - x, b - y, v - z, 0.019);
      x = u;
      y = b;
      z = v;
      const angle = (rand() - 0.5) * 1.33;
      for (const k of both) leaf(m, x, y, z, 0.042 + 0.072 * rand(), angle + k * 1.86, i + j);
    }
  }
}

function windowBox(m, x, z) {
  const rand = randomSequence(x < 0 ? 28 : 46);
  m.box('#553c2e', x, 1.36, z, 0.48, 0.147, 0.24);
  m.box(copper, x, 1.422, z, 0.51, 0.028, 0.26);
  for (let j = 0; j < 17; j++) {
    const u = x - 0.221 + rand() * 0.444,
      v = z + rand() * 0.193 - 0.069;
    const y = 1.476 + rand() * 0.116;
    m.beam('#4b5c2d', u, 1.4, v, 0, y - 1.4, 0, 0.009);
    for (const k of both) leaf(m, u, 1.45 + rand() * 0.04, v, 0.053 + rand() * 0.073, k * (0.91 + rand() * 1.61), j);
    const color = j % 3 ? '#be3f2d' : '#e5ad4d';
    for (let k = 0; k < 5; k++) {
      const a = (k * tau) / 5,
        dx = Math.cos(a) * 0.033,
        dy = Math.sin(a) * 0.033;
      m.quad(
        color,
        [u, y, v],
        [u + dx * 0.48 - dy * 0.58, y + dy * 0.48 + dx * 0.58, v + 0.015],
        [u + dx, y + dy, v + 0.007],
        [u + dx * 0.48 + dy * 0.58, y + dy * 0.48 - dx * 0.58, v + 0.015],
      );
    }
  }
}

export function fittings(m, kind, w, d, h) {
  for (const s of both) {
    // Drainpipes with straps and a swan neck under the gutter.
    m.drum(copper, s * (w - 0.13), h / 2, d + 0.102, 0.038, h, 1, 6);
    for (let i = 0.22; i < h; i += 0.68) m.drum(darkGold, s * (w - 0.13), i, d + 0.102, 0.058, 0.056, 1, 6);
    m.beam(copper, s * (w - 0.13), h - 0.24, d + 0.102, s * 0.15, 0.24, 0, 0.066);
    m.box(darkGold, s * 0.355, 0.931, d + 0.17, 0.145, 0.056, 0.168);
    m.box(iron, s * 0.355, 0.684, d + 0.17, 0.12, 0.048, 0.138);
  }
  for (let i = -7; i <= 7; i++) m.box(limestone, (i * w) / 7, h - 0.078, d + 0.069, 0.083, 0.094, 0.12);

  if (['cats', 'inn', 'house', 'shop', 'guild'].includes(kind)) creeper(m, w, d, h);
  if (kind === 'inn') {
    for (const s of both) m.beam(iron, s * 1.063, 0.59, d + 0.13, 0, 0.306, 0.555, 0.032);
    m.box(brass, 0, 0.898, d + 0.655, 2.23, 0.041, 0.041);
    for (let i = -7; i <= 7; i++) {
      const color = i % 2 ? '#762d27' : '#e0ba84';
      const u = i * 0.145;
      const fabric = (k, t) => [u + k * 0.0725, 1.119 - 0.21 * t - 0.081 * Math.sin(t * Math.PI), d + 0.045 + 0.646 * t];
      for (let j = 0; j < 6; j++) {
        const t = j / 6,
          v = (j + 1) / 6;
        m.quad(color, fabric(-1, t), fabric(1, t), fabric(1, v), fabric(-1, v));
        const hem = (r, h) => [u + (r - 0.5) * 0.145, 0.919 - h * (0.072 + 0.056 * Math.sin(Math.PI * r)), d + 0.691];
        m.quad(color, hem(t, 0), hem(v, 0), hem(v, 1), hem(t, 1));
      }
    }
  }
  if (kind === 'cats') {
    balcony(m, 1.183, d, w * 0.89);
    for (const s of both) windowBox(m, s * 0.75, d + 0.36);
  }
  if (kind === 'spire') {
    for (const s of both) {
      m.drum(verdigris, s * 0.76, 0.64, d + 0.33, 0.258, 1.13, 1, 18);
      for (const y of [0.16, 0.9, 1.21]) m.drum(brass, s * 0.76, y, d + 0.33, 0.275, 0.058, 1, 18);
      m.drum(copper, s * 0.76, 1.37, d + 0.33, 0.071, 0.38);
      m.beam(copper, s * 0.76, 1.56, d + 0.33, 0, 0, -0.37, 0.134);
    }
  }
}

// Individually cut voussoirs with a projecting keystone over the arch.
export function arch(m, x, spring, z, radius, band, depth, stone, count = 11) {
  const delta = Math.PI / count;
  for (let j = 0; j < count; j++) {
    const a = (j + 0.5) * delta;
    const key = j === (count - 1) / 2;
    const r = radius + band * 0.5;
    m.box(
      key ? limestone : stone,
      x + r * Math.cos(a),
      spring + r * Math.sin(a),
      z,
      band * (key ? 1.35 : 1),
      2 * r * Math.sin(delta / 2) * 0.98,
      depth * (key ? 1.24 : 1),
      0,
      0,
      a,
    );
  }
}

function entry(m, d, trim, domestic) {
  // Mortised doorposts, nail heads, a fanlight and paired caged lanterns.
  const frame = domestic ? timber : trim;
  for (const s of both) {
    m.box(frame, s * 0.319, 0.54, d + 0.158, 0.094, 0.92, 0.15);
    m.box(granite, s * 0.319, 0.17, d + 0.167, 0.142, 0.24, 0.19);
    for (const y of [0.24, 0.59]) {
      m.box(iron, s * 0.172, y, d + 0.248, 0.154, 0.033, 0.022);
      m.drum(brass, s * 0.137, y, d + 0.261, 0.016, 0.021, 1, 6, tau / 4);
    }
    for (const y of [0.707, 0.915]) {
      m.drum(iron, s * 0.372, y, d + 0.226, 0.084, 0.036, 1, 8);
    }
    m.drum(copper, s * 0.372, 0.966, d + 0.226, 0.096, 0.078, 0.17, 8);
    m.drum(fire, s * 0.372, 0.81, d + 0.226, 0.061, 0.17, 1, 8);
    for (const k of both) m.box(iron, s * 0.372 + k * 0.048, 0.81, d + 0.267, 0.014, 0.19, 0.018);
  }
  m.drum(iron, 0, 0.83, d + 0.118, 0.36, 0.1, 1, 24, tau / 4);
  for (let i = 0; i < 8; i++) {
    const point = j => [0.29 * Math.cos((j * Math.PI) / 8), 0.84 + 0.29 * Math.sin((j * Math.PI) / 8), d + 0.201];
    const apex = [0, 0.84, d + 0.201];
    m.quad(lamp, apex, point(i), point(i + 1), apex);
    const [x, y] = point(i);
    m.beam(iron, 0, 0.84, d + 0.21, x, y - 0.84, 0, 0.02);
  }
  arch(m, 0, 0.84, d + 0.174, 0.289, 0.09, 0.151, frame);
}

export function facade(m, kind, w, d, h, levels, rand, trim, wall, cols) {
  m.box(wall, 0, h / 2, 0, w * 2, h, d * 2);
  for (const [y, extra, thick, color] of [
    [0.09, 0.24, 0.18, granite],
    [0.24, 0.16, 0.2, granite],
    [0.41, 0.2, 0.08, trim],
    [h - 0.16, 0.14, 0.11, trim],
    [h + 0.01, 0.32, 0.13, iron],
    [h + 0.1, 0.38, 0.064, darkGold],
  ]) {
    m.box(color, 0, y, 0, w * 2 + extra, thick, d * 2 + extra);
  }
  const domestic = trim === timber;
  const step = (2 * w) / cols;
  const floor = h / levels;
  for (const s of both) {
    for (const k of both) {
      m.box(trim, s * w, h / 2, k * d, 0.16, h, 0.16);
      if (!domestic) for (let y = 0.3; y < h; y += 0.41) m.box(granite, s * w, y, k * d, 0.19, 0.147, 0.19);
    }
    for (let j = 0; j < levels; j++) {
      const y = floor * (j + 0.52);
      if (j) {
        m.box(trim, 0, j * floor, s * d, 2 * w + 0.08, 0.072, 0.14);
        m.box(darkGold, 0, j * floor + 0.044, s * (d + 0.012), 2 * w + 0.1, 0.032, 0.145);
      }
      for (let i = 0; i < cols; i++) {
        const x = step * (i - (cols - 1) / 2);
        const z = s * d;
        if (!j && Math.abs(x) < 0.56 && s > 0) continue;
        const pane = rand() < 0.47 && kind !== 'cats' ? glass : lamp;
        const ww = step * (domestic ? 0.48 : 0.59),
          wh = floor * (domestic ? 0.49 : 0.62);
        m.box(soot, x, y, z, ww + 0.11, wh + 0.095, 0.095);
        m.box(pane, x, y, z + s * 0.052, ww, wh, 0.042);
        m.box(iron, x, y, z + s * 0.082, 0.032, wh, 0.036);
        m.box(iron, x, y + 0.064, z + s * 0.082, ww, 0.034, 0.036);
        if (!domestic)
          for (const k of both) {
            m.box(trim, x + k * (ww / 2 + 0.029), y, z + s * 0.058, 0.05, wh + 0.07, 0.105);
            m.box(iron, x, y + k * wh * 0.31, z + s * 0.082, ww, 0.017, 0.022);
          }
        // Projected sill with corbel brackets & top lintel / keystone.
        m.box(trim, x, y - wh * 0.53, z + s * 0.062, ww + 0.15, 0.068, 0.165);
        for (const k of both) m.box(granite, x + k * ww * 0.42, y - wh * 0.59, z + s * 0.055, 0.052, 0.072, 0.11);
        m.box(trim, x, y + wh * 0.54, z + s * 0.056, ww + 0.14, 0.075, 0.14);
        if (!domestic) m.box(darkGold, x, y + wh * 0.55, z + s * 0.09, 0.09, 0.12, 0.115);
        if (domestic) {
          for (const k of both) {
            const u = x + k * ww * 0.68;
            m.box(verdigris, u, y, z + s * 0.058, ww * 0.29, wh, 0.052);
            for (const r of both) m.box(iron, u, y + r * wh * 0.32, z + s * 0.092, ww * 0.31, 0.024, 0.025);
          }
        } else if (j === levels - 1 && trim !== iron) {
          m.drum(trim, x, y + wh / 2, z, ww * 0.64, 0.1, 1, 12, Math.PI / 2);
          m.drum(pane, x, y + wh / 2, z + s * 0.055, ww * 0.5, 0.055, 1, 18, Math.PI / 2);
          arch(m, x, y + wh / 2, z + s * 0.052, ww * 0.48, ww * 0.14, 0.119, trim, 7);
          for (let k = 1; k < 4; k++) {
            const a = (k * tau) / 8;
            m.beam(iron, x, y + wh / 2, z + s * 0.095, ww * 0.47 * Math.cos(a), ww * 0.47 * Math.sin(a), 0, 0.018);
          }
        }
      }
      for (const k of both) {
        if (domestic) {
          // Braces in the side bays keep the frame legible from an oblique orbit.
          m.beam(timber, s * (w + 0.026), j * floor + 0.06, k * d * 0.96, 0, floor * 0.86, -k * d * 0.18, 0.085);
          m.box(timber, s * (w + 0.022), y, k * d * 0.31, 0.1, floor, 0.078);
        } else {
          m.box(trim, s * (w + 0.03), y, k * d * 0.86, 0.15, floor, 0.12);
          m.box(trim, s * (w + 0.047), j * floor + 0.095, k * d * 0.86, 0.18, 0.124, 0.17);
        }
      }
      m.box(trim, s * w, j * floor + 0.046, 0, 0.14, 0.088, 2 * d);
      for (let i = -1; i <= 1; i++) {
        const z = i * d * 0.59;
        m.box(iron, s * w, y, z, 0.105, floor * 0.64, 0.37);
        m.box(rand() < 0.68 ? glass : lamp, s * (w + 0.042), y, z, 0.048, floor * 0.48, 0.27);
        m.box(iron, s * (w + 0.078), y, z, 0.031, floor * 0.5, 0.022);
        m.box(iron, s * (w + 0.078), y + 0.051, z, 0.031, 0.022, 0.28);
        m.box(trim, s * (w + 0.058), y - 0.29, z, 0.175, 0.065, 0.44);
        m.box(trim, s * (w + 0.052), y + floor * 0.31, z, 0.14, 0.068, 0.42);
      }
    }
  }
  m.box(iron, 0, 0.52, d + 0.07, 0.68, 0.98, 0.15);
  m.box(timber, 0, 0.54, d + 0.17, 0.49, 0.84, 0.077);
  for (const s of both) {
    m.box(glass, s * 0.122, 0.736, d + 0.212, 0.171, 0.29, 0.036);
    m.box(iron, s * 0.122, 0.743, d + 0.234, 0.176, 0.026, 0.018);
    m.box(iron, s * 0.122, 0.743, d + 0.234, 0.021, 0.29, 0.018);
    m.box(soot, s * 0.122, 0.34, d + 0.209, 0.176, 0.26, 0.029);
    m.box(timber, s * 0.122, 0.34, d + 0.226, 0.142, 0.21, 0.02);
    m.drum(brass, s * 0.051, 0.51, d + 0.242, 0.024, 0.06, 1, 8, tau / 4);
    m.beam(iron, s * 0.42, 0.84, d + 0.06, 0, 0.17, 0.25, 0.036);
  }
  m.box(darkGold, 0, 0.54, d + 0.215, 0.038, 0.84, 0.044);
  entry(m, d, trim, domestic);
  for (let i = 0; i < 3; i++) m.box(granite, 0, 0.044 * i, d + 0.23 - i * 0.057, 0.92 - i * 0.05, 0.1, 0.51 - 0.115 * i);
  if (kind === 'cats') for (const s of both) doorstepCat(m, s * 0.565, d + 0.49, s);
}

function doorstepCat(m, x, z, side) {
  const fur = side < 0 ? '#352e2b' : '#ae693d',
    bib = '#c6ad90';
  m.globe(fur, x, 0.175, z, 0.098, 0.146, 0.109);
  m.globe(fur, x, 0.326, z + 0.028, 0.099, 0.089, 0.092);
  m.globe(bib, x, 0.201, z + 0.084, 0.061, 0.106, 0.038);
  for (const k of both) {
    m.globe(fur, x + k * 0.069, 0.118, z - 0.038, 0.069, 0.084, 0.086);
    m.globe(fur, x + k * 0.042, 0.12, z + 0.089, 0.033, 0.099, 0.034);
    m.globe(bib, x + k * 0.043, 0.051, z + 0.111, 0.035, 0.024, 0.048);
    m.drum(fur, x + k * 0.061, 0.399, z + 0.023, 0.049, 0.115, 0, 4, 0.14, -0.21 * k);
    m.globe(bib, x + k * 0.019, 0.297, z + 0.114, 0.026, 0.023, 0.014);
    m.globe('#bac56a', x + k * 0.041, 0.342, z + 0.107, 0.015, 0.016, 0.009);
    m.globe(iron, x + k * 0.041, 0.343, z + 0.115, 0.005, 0.013, 0.004);
  }
  m.globe('#6e4940', x, 0.31, z + 0.128, 0.015, 0.011, 0.008);
  for (let i = 0; i < 10; i++) {
    const t = i * 0.1;
    m.globe(fur, x + side * (0.079 + 0.139 * Math.sin(t * 2.53)), 0.051 + 0.024 * t, z - 0.08 + 0.252 * t, 0.024, 0.022, 0.037);
  }
}
