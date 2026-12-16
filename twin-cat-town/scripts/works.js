import {
  Foundry,
  brass,
  brick,
  copper,
  fire,
  gear,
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
import { balcony, chimney, clock, dome, facade, fittings, gable, pennant, portico, roof, vault } from './architecture.js';

const both = [-1, 1];
const wine = '#702e2c',
  canvas = '#d6c29a';

// One plan per address, not per medieval building kind. Heights and widths are
// in town units; w and d describe half the floor plate, h is the eave height.
const plans = {
  議事堡({ m, block }) {
    const { w, d, h } = block(1.54, 1.18, 3.32, 3, granite, limestone, 5);
    portico(m, 1.16, d, h - 0.1);
    roof(m, h + 0.11, 1.47, 1.19, 1.38, 0.15, glass);
    for (const s of both) {
      m.drum(granite, s * w, 1.99, 0.76, 0.42, 3.98, 1, 8);
      for (const y of [0.28, 2.93, 3.72, 4]) m.drum(limestone, s * w, y, 0.76, 0.48, 0.13, 1, 8);
      for (let i = 0; i < 8; i++) {
        const a = (i * tau) / 8;
        m.box(iron, s * w + 0.42 * Math.sin(a), 4.14, 0.76 + 0.42 * Math.cos(a), 0.18, 0.34, 0.14, 0, a);
      }
      pennant(m, s * w, 4, 0.76, wine);
    }
    m.ring(gold, 0, 2.39, d + 0.52, 0.44);
    for (let i = 0; i < 6; i++) m.beam(brass, 0, 2.39, d + 0.54, 0.44 * Math.cos((i * tau) / 6), 0.44 * Math.sin((i * tau) / 6), 0, 0.053);
  },
  電光學院({ m, block }) {
    const { w, d, h } = block(1.44, 1, 2.77, 2, brick, limestone, 5);
    vault(m, 0, h + 0.12, 0.84, d, 1.04, glass);
    for (const s of both) {
      const x = s * (w - 0.29);
      m.drum(iron, x, h + 0.96, 0, 0.28, 1.93, 0.69);
      for (let j = 0; j < 13; j++) m.drum(j % 4 ? copper : brass, x, h + 0.25 + j * 0.125, 0, 0.33 - 0.008 * j, 0.076);
      m.globe(brass, x, h + 2.1, 0, 0.34);
      m.drum(gold, x, h + 2.59, 0, 0.04, 0.6, 0);
      for (const z of both) m.beam(copper, x, h + 1.88, 0, -x, -0.67, z * 0.74, 0.031);
    }
    portico(m, w, d, 1.3, granite);
  },
  舊石庫({ m, block }) {
    const { w, h, d } = block(1.32, 1.07, 2.51, 2, granite, iron);
    for (let i = 0; i < 3; i++) {
      const y = h + 0.18 + 0.24 * i;
      m.box(granite, 0, y, 0, 2 * w - 0.25 * i, 0.21, 2 * d - 0.24 * i);
      for (let j = -4; j <= 4; j++) m.box(iron, j * 0.21, y, d - 0.12 * i, 0.14, 0.09, 0.04);
    }
    m.drum(iron, 0, 1.31, d + 0.22, 0.85, 0.24, 1, 32, tau / 4);
    m.ring(brass, 0, 1.31, d + 0.36, 0.76);
    gear(m, 0, 1.31, d + 0.42, 0.44, 16);
  },
  築屋行會({ m, block }) {
    const { w, d, h } = block(1.46, 1, 2.24, 2, plaster, timber, 5);
    gable(m, -0.6, h + 0.14, 0.94, d + 0.08, 1.49, tile, plaster);
    gable(m, 0.92, h + 0.14, 0.59, d + 0.1, 1.02, null, null);
    for (const s of both) {
      m.box(timber, s * w, 1.99, d + 0.4, 0.081, 4, 0.081);
      for (const y of [1.2, 2.36, 3.22]) m.beam(timber, s * w, y, d + 0.4, -s * w * 2, 0, 0, 0.056);
      m.beam(timber, 1.05 + s * 0.14, 0.03, d + 0.72, 0, 2.84, -0.29, 0.046);
    }
    for (let i = 1; i <= 11; i++) m.box(timber, 1.05, 0.24 * i, d + 0.72 - 0.024 * i, 0.32, 0.041, 0.043);
  },
  活字印坊({ m, block }) {
    const { w, d, h } = block(1.17, 0.95, 2.05, 2, brick, iron);
    gable(m, 0, h + 0.1, w, d, 1.4, slate, brick, iron);
    for (let i = -3; i <= 3; i++) {
      const y = h + 1.62 - Math.abs(i) * 0.39;
      m.box(brick, i * 0.34, y - 0.32, d + 0.1, 0.345, 0.72, 0.22);
      m.box(limestone, i * 0.34, y + 0.08, d + 0.1, 0.38, 0.09, 0.27);
    }
    gear(m, 0, h + 0.43, d + 0.33, 0.52, 23, iron);
    for (let i = -3; i <= 3; i++) {
      m.box(canvas, i * 0.294, 1.34, d + 0.36, 0.261, 0.43, 0.018, 0.19, 0, 0.031 * i);
      for (let j = 0; j < 4; j++) m.box(soot, i * 0.294, 1.46 - 0.061 * j, d + 0.408 - 0.012 * j, 0.19, 0.017, 0.016);
    }
    m.box(iron, 0, 1.57, d + 0.42, 2.37, 0.04, 0.04);
  },

  雙貓宅({ m, block }) {
    const { w, d, h } = block(1.29, 1, 2.31, 2, plaster, timber);
    for (const s of both) {
      const x = s * w * 0.52;
      gable(m, x, h + 0.11, w * 0.52, d + 0.15, s < 0 ? 1.14 : 0.91, tile, plaster);
      m.drum(lamp, x, h + 0.44, d + 0.21, 0.169, 0.058, 1, 18, tau / 4);
      m.ring(timber, x, h + 0.44, d + 0.25, 0.192);
      m.ring(iron, x, h + 0.44, d + 0.25, 0.105);
      for (const k of both) m.box(iron, x, h + 0.44, d + 0.253, 0.02, 0.358, 0.016, 0, 0, (k * tau) / 8);
      m.box(timber, s * 0.41, h / 2, d + 0.045, 0.078, h, 0.092);
      chimney(m, s * 1.12, -0.56, 3.32, 0.115);
    }
  },
  雙燈驛({ m, block, glow }) {
    const { w, d, h } = block(1.38, 1.04, 2.66, 2, brick, timber);
    roof(m, h + 0.11, w + 0.16, d + 0.14, 1.16, 0.44, tile);
    balcony(m, 1.28, d, w * 0.84);
    for (const s of both) {
      const x = s * 1.02;
      m.drum(soot, x, h + 0.41, 0.58, 0.39, 1.29, 1, 8);
      m.drum(fire, x, h + 1.39, 0.58, 0.276, 0.67, 1, 8);
      for (let i = 0; i < 8; i++)
        m.drum(iron, x + 0.29 * Math.sin((i * tau) / 8), h + 1.39, 0.58 + 0.29 * Math.cos((i * tau) / 8), 0.021, 0.7);
      m.drum(verdigris, x, h + 2.01, 0.58, 0.47, 0.65, 0.03, 8);
      glow(x, h + 1.39, 0.91, 1.64);
    }
  },
  石砧院({ m, block, stack }) {
    const { w, d, h } = block(1.42, 1.12, 1.62, 1, soot, iron, 5);
    vault(m, 0, h + 0.1, w + 0.09, d + 0.08, 1.09, slate);
    stack(-1.12, -0.76, 4.52, 0.21);
    for (const s of both) {
      m.box(iron, s * 0.78, 1.18, d + 0.56, 0.103, 2.36, 0.12);
      m.beam(iron, s * 0.78, 0.36, d + 0.56, 0, 1.49, -0.51, 0.065);
      for (let i = 0; i < 4; i++)
        m.drum(i === 2 ? brass : iron, s * (0.89 + i * 0.107), 1.87, d + 0.62, 0.43 - 0.06 * i, 0.096, 1, 18, 0, tau / 4);
    }
    m.drum(brass, 0, 1.87, d + 0.62, 0.059, 2.72, 1, 12, 0, tau / 4);
    m.box(granite, 0, 2.09, d + 0.16, 0.39, 0.23, 0.15);
    m.box(iron, 0, 2.28, d + 0.16, 0.69, 0.17, 0.16);
    for (const s of both) {
      m.box(brass, s * 0.66, 2.21, d + 0.16, 0.33, 0.036, 0.064);
      m.drum(brass, s * 0.93, 1.87, d + 0.62, 0.442, 0.031, 1, 20, 0, tau / 4);
    }
  },
  晚鐘樓({ m, block, moving }) {
    const { h } = block(0.83, 0.83, 4.48, 4, brick, limestone);
    m.box(granite, 0, h + 0.71, 0, 1.6, 1.42, 1.6);
    clock(m, moving, h + 0.71, 0.81, 0.61);
    for (const x of both) for (const z of both) m.box(timber, x * 0.64, h + 2, z * 0.64, 0.14, 1.2, 0.14);
    m.drum(brass, 0, h + 2.06, 0, 0.46, 0.72, 0.45, 20);
    m.drum(gold, 0, h + 1.7, 0, 0.51, 0.13, 1, 20);
    m.globe(iron, 0, h + 1.56, 0, 0.115);
    roof(m, h + 2.54, 0.95, 0.95, 1.36, 0.14, tile);
    m.drum(brass, 0, h + 4.1, 0, 0.056, 0.85, 0);
  },

  觀星臺({ m, block }) {
    const { h } = block(1.44, 1.31, 2.64, 2, limestone, granite, 5);
    dome(m, 0, h + 0.34, 0, 1.36);
    for (const [t, r, len, mat] of [
      [0.5, 0.27, 1.84, brass],
      [1.27, 0.32, 0.74, copper],
      [1.68, 0.37, 0.17, gold],
      [1.78, 0.32, 0.06, glass],
    ]) {
      m.drum(mat, t * 0.8, h + 1.1 + t * 0.6, 0.65, r, len, 1, 24, 0, -0.9273);
    }
    balcony(m, 1.32, 1.31, 1.44);
  },
  測量行({ m, block }) {
    const { h, d } = block(1.23, 1, 1.96, 2, plaster, iron);
    balcony(m, h + 0.13, d, 1.25);
    for (let i = 0; i < 3; i++) {
      const x = Math.sin((i * tau) / 3),
        z = Math.cos((i * tau) / 3);
      m.beam(timber, x, h + 0.12, z, -x, 1.76, -z, 0.156);
    }
    m.drum(brass, 0, h + 1.89, 0, 0.69, 0.19);
    m.ring(brass, 0, h + 2.62, 0, 0.74);
    for (let i = 0; i < 36; i++)
      m.box(gold, 0.7 * Math.cos((i * tau) / 36), h + 2.62 + 0.7 * Math.sin((i * tau) / 36), 0, 0.18, 0.019, 0.066, 0, 0, (i * tau) / 36);
    m.drum(iron, 0, h + 2.62, 0, 0.164, 2.15, 1, 16, 0, 1.11);
  },
  試金所({ m, block, stack }) {
    const { h, d } = block(1.06, 0.94, 2.11, 2, brick, soot);
    roof(m, h + 0.11, 1.17, d + 0.09, 0.61, 0.81, verdigris);
    stack(-0.73, -0.62, h + 2.16, 0.23);
    m.drum(brass, 0, h + 0.97, 0.51, 0.074, 1.98);
    m.box(gold, 0, h + 1.78, 0.51, 2.22, 0.077, 0.077);
    for (const s of both) {
      for (const k of both) m.beam(brass, s * 0.83, h + 1.78, 0.51, k * 0.32, -0.71, 0, 0.024);
      m.drum(brass, s * 0.83, h + 0.99, 0.51, 0.164, 0.19, 2.3, 20);
      m.drum(gold, s * 0.83, h + 1.11, 0.51, 0.22, 0.056);
    }
  },
  雙卷書庫({ m, block }) {
    const { w, h, d } = block(1.47, 1.09, 2.99, 3, brick, limestone, 5);
    for (const s of both) {
      const x = s * w * 0.52;
      vault(m, x, h + 0.1, w * 0.52, d + 0.14, 0.93, verdigris);
      m.box(timber, x, 1.61, d + 0.11, 0.86, 2.47, 0.23);
      for (let j = 0; j < 6; j++) {
        for (let k = 0; k < 8; k++) {
          const b = (j * 7 + k * 3) % 5;
          m.box(brass, x + (k - 3.5) * 0.093, 0.653 + j * 0.39, d + 0.287, 0.076, 0.018, 0.015);
          m.box(
            [wine, timber, verdigris, canvas, soot][b],
            x + (k - 3.5) * 0.093,
            0.59 + j * 0.39,
            d + 0.24,
            0.081,
            0.25 + 0.021 * b,
            0.087,
          );
        }
        m.box(timber, x, 0.4 + j * 0.39, d + 0.21, 0.88, 0.064, 0.22);
      }
    }
  },
  市政廳({ m, block, moving }) {
    const { w, d, h } = block(1.59, 1.04, 2.54, 2, granite, limestone, 5);
    portico(m, w, d, h);
    roof(m, h + 0.14, 1.77, 1.27, 0.83, 0.64, slate);
    m.box(limestone, 0, h + 1.73, 0, 1.61, 2.48, 1.61);
    clock(m, moving, h + 2.08, 0.82, 0.64);
    dome(m, 0, h + 3.15, 0, 0.92);
  },

  彩燈劇院({ m, block }) {
    const { w, d, h } = block(1.62, 1.16, 3.12, 2, soot, brass, 5);
    vault(m, 0, h + 0.14, w + 0.09, d + 0.16, 1.38, verdigris);
    m.box(iron, 0, 2.22, d + 0.16, 2.66, 1.91, 0.23);
    // MuseVis: fourteen rows, twenty lamps per row.
    for (let i = 0; i < 20; i++) {
      const peak = 7 + 5 * Math.sin(i * 0.78) + 1.8 * Math.sin(i * 2.31);
      for (let j = 0; j < 14; j++) {
        const bulb = j >= peak ? glass : j > 10 ? '#ef6552' : j > 6 ? fire : '#5cb1ab';
        m.box(bulb, (i - 9.5) * 0.123, 1.45 + j * 0.119, d + 0.29, 0.089, 0.079, 0.052);
      }
    }
    for (const s of both) {
      m.drum(wine, s * 1.43, 1.74, d + 0.27, 0.18, 3.48);
      for (let i = 0; i < 6; i++) {
        const length = 0.52 + i * 0.145;
        const x = s * (0.17 + 0.171 * i);
        m.drum(brass, x, h + 0.15 + length / 2, d + 0.18, 0.066, length, 1, 12);
        m.drum(gold, x, h + 0.15 + length, d + 0.18, 0.077, 0.044);
        m.drum(iron, x, h + 0.178 + length, d + 0.18, 0.059, 0.014);
      }
    }
    for (const s of both) {
      for (const y of [0.21, 1.29, 3.26, 3.48]) m.drum(brass, s * 1.43, y, d + 0.27, 0.209, 0.082, 1, 16);
      m.globe(lamp, s * 1.43, 3.64, d + 0.27, 0.126);
    }
    m.box(wine, 0, 1.23, d + 0.41, 3.07, 0.19, 0.77);
    for (let i = -10; i <= 10; i++) m.box(lamp, i * 0.14, 1.24, d + 0.81, 0.057, 0.055, 0.059);
  },
  抄譜屋({ m, block }) {
    const { w, d, h } = block(1.14, 0.97, 2.29, 2, plaster, iron);
    gable(m, 0, h + 0.12, w + 0.13, d + 0.12, 1.36, slate, plaster, iron);
    for (let j = -2; j <= 2; j++) m.box(iron, 0, h + 0.57 + j * 0.093, d + 0.18, 1.04, 0.017, 0.034);
    for (const s of both) {
      m.globe(iron, s * 0.25, h + 0.55 + s * 0.094, d + 0.22, 0.11, 0.074, 0.051);
      m.box(iron, s * 0.25 + 0.094, h + 0.78 + s * 0.094, d + 0.22, 0.037, 0.48, 0.042);
    }
    m.box(iron, 0, 1.19, d + 0.25, 2.37, 0.127, 0.48);
    for (let j = 0; j < 14; j++) {
      const x = (j - 6.5) * 0.16;
      m.box(canvas, x, 1.28, d + 0.38, 0.148, 0.06, 0.52, 0.24);
      if (![2, 6].includes(j % 7)) m.box(iron, x + 0.081, 1.379, d + 0.27, 0.08, 0.072, 0.28, 0.24);
    }
  },
  四弦酒館({ m, block }) {
    const { w, d, h } = block(1.28, 1, 2.84, 3, timber, soot);
    roof(m, h + 0.11, w + 0.14, d + 0.16, 1.03, 0.38, tile);
    balcony(m, 1.2, d, w);
    m.drum(timber, 0, 2.42, d + 0.16, 0.84, 0.26, 1, 32, tau / 4);
    m.drum(glass, 0, 2.42, d + 0.32, 0.53, 0.06, 1, 32, tau / 4);
    m.ring(brass, 0, 2.42, d + 0.36, 0.57);
    m.box(timber, 0, 3.59, d + 0.21, 0.46, 1.69, 0.18);
    m.box(copper, 0, 4.28, d + 0.21, 0.59, 0.51, 0.19);
    m.box(brass, 0, 1.83, d + 0.33, 0.62, 0.104, 0.19);
    for (let i = 0; i < 4; i++) {
      m.box(gold, (i - 1.5) * 0.102, 3.12, d + 0.39, 0.017, 2.58, 0.026);
      m.drum(brass, (i % 2 ? 1 : -1) * 0.34, 4.15 + 0.21 * Math.floor(i / 2), d + 0.22, 0.073, 0.18, 1, 8, 0, tau / 4);
    }
    for (const x of both) {
      m.drum(timber, x, 0.35, d + 0.41, 0.244, 0.68);
      for (const y of [0.13, 0.56]) m.drum(iron, x, y, d + 0.41, 0.25, 0.068);
    }
  },
  幻燈棚({ m, block, glow }) {
    const { w, d, h } = block(1.23, 1, 2.06, 2, soot, iron);
    vault(m, 0, h + 0.11, w, d, 0.74, slate);
    for (const s of both) {
      const x = s * 0.623;
      m.drum(copper, x, h + 0.69, d + 0.17, 0.58, 0.18, 1, 32, tau / 4);
      m.ring(brass, x, h + 0.69, d + 0.28, 0.56);
      for (let i = 0; i < 5; i++)
        m.drum(iron, x + 0.33 * Math.cos((i * tau) / 5), h + 0.69 + 0.33 * Math.sin((i * tau) / 5), d + 0.27, 0.142, 0.06, 1, 12, tau / 4);
    }
    m.drum(iron, 0, 1.63, d + 0.39, 0.29, 0.71, 1.42, 24, tau / 4);
    m.drum(fire, 0, 1.63, d + 0.764, 0.32, 0.034, 1, 24, tau / 4);
    glow(0, 1.63, d + 0.79, 2.1);
  },

  風信磨坊({ m, block, moving }) {
    const { h } = block(1.22, 1.13, 2.12, 2, brick, timber);
    m.drum(plaster, 0, h + 1.08, 0, 1.07, 2.36, 0.69, 16);
    m.drum(slate, 0, h + 2.72, 0, 0.94, 1.03, 0, 32);
    for (const [y, r] of [
      [0.21, 1.07],
      [1.1, 0.935],
      [2.16, 0.764],
    ]) {
      m.drum(timber, 0, h + y, 0, r, 0.096, 1, 32);
      m.drum(copper, 0, h + y + 0.057, 0, r, 0.032, 1, 32);
    }
    for (let j = 0; j < 12; j++) {
      const a = (tau * j) / 12,
        x = Math.sin(a),
        z = Math.cos(a);
      m.beam(timber, x * 1.053, h + 0.21, z * 1.053, -x * 0.326, 1.97, -z * 0.326, 0.074);
      m.beam(copper, x * 0.94, h + 2.21, z * 0.94, -x * 0.94, 1.02, -z * 0.94, 0.035);
      if (j % 3 === 1) {
        m.box(timber, x * 0.841, h + 1.61, z * 0.841, 0.34, 0.53, 0.135, 0, a);
        m.box(lamp, x * 0.91, h + 1.61, z * 0.91, 0.244, 0.43, 0.03, 0, a);
        m.box(iron, x * 0.93, h + 1.61, z * 0.93, 0.031, 0.45, 0.035, 0, a);
      }
    }
    m.drum(iron, 0, 3.44, 0.96, 0.21, 1.25, 1, 16, tau / 4);
    const wheel = new Foundry();
    gear(wheel, 0, 0, 0, 0.76, 30);
    for (let i = 0; i < 8; i++) {
      const a = (i * tau) / 8;
      wheel.beam(iron, 0, 0, 0, 2.18 * Math.cos(a), 2.18 * Math.sin(a), 0, 0.071);
      const vane = (r, w) => [r * Math.cos(a) - w * Math.sin(a), r * Math.sin(a) + w * Math.cos(a), 0.41 * w];
      for (let j = 0; j < 6; j++) {
        const r = 0.84 + 0.218 * j,
          w = 0.12 + 0.021 * j;
        wheel.quad(verdigris, vane(r, -w), vane(r, w), vane(r + 0.218, w + 0.021), vane(r + 0.218, -w - 0.021));
        wheel.beam(brass, ...vane(r, -w), -2 * w * Math.sin(a), 2 * w * Math.cos(a), 0.82 * w, 0.021);
      }
    }
    moving(wheel, 0, 3.44, 1.57);
  },
  煉算塔({ m, block, stack }) {
    const { h } = block(1.23, 1, 2.11, 2, soot, iron);
    for (let i = 0; i < 7; i++) {
      const y = h + 0.36 + i * 0.48,
        r = 1.04 - 0.061 * i;
      m.drum(iron, 0, y, 0, r, 0.47, 1, 8);
      m.drum(i % 2 ? brass : copper, 0, y + 0.21, 0, r + 0.076, 0.103, 1, 8);
      for (let j = -2; j <= 2; j++) m.box(j === (i % 5) - 2 ? fire : glass, j * 0.154, y, r * 0.942, 0.105, 0.135, 0.073);
    }
    stack(-0.96, -0.62, 6.06, 0.189);
    stack(0.96, -0.62, 5.3, 0.152);
    gear(m, 0, h + 0.25, 1.11, 0.69, 24);
  },
  腕時計鋪({ m, block, moving }) {
    const { w, d, h } = block(1.07, 1, 2.57, 2, brick, brass);
    gable(m, 0, h + 0.1, w + 0.12, d + 0.15, 1.86, verdigris, timber);
    clock(m, moving, h + 0.28, d + 0.21, 0.82);
    for (const s of both) {
      for (let i = 0; i < 5; i++) m.box(i % 2 ? brass : copper, 0, h + 0.28 + s * (0.84 + i * 0.157), d + 0.22, 0.79, 0.132, 0.13);
      gear(m, s * 0.74, 1.69, d + 0.19, 0.27, 13);
    }
    m.drum(brass, 0.97, h + 0.31, d + 0.23, 0.162, 0.22, 1, 12, 0, tau / 4);
  },
  藏音倉({ m, block }) {
    const { h, d } = block(1.31, 1.02, 2.18, 2, timber, iron, 5);
    vault(m, 0, h + 0.13, 1.33, d, 0.85, slate);
    m.box(timber, 0, h + 1, 0, 1.27, 0.38, 0.95);
    m.drum(brass, -0.35, h + 1.52, 0, 0.104, 0.93);
    m.drum(copper, 0.19, h + 2.19, 0, 0.146, 1.41, 5.6, 20, 0, -1.19);
    m.drum(iron, 0.852, h + 2.46, 0, 0.74, 0.025, 1, 20, 0, -1.19);
    m.ring(gold, 0.87, h + 2.46, 0, 0.82, 1.19 - tau / 4, tau / 4);
    for (const s of both) {
      m.drum(iron, s * 0.67, 1.57, d + 0.17, 0.46, 0.11, 1, 32, tau / 4);
      for (const r of [0.21, 0.32, 0.39]) m.ring(soot, s * 0.67, 1.57, d + 0.24, r);
      m.drum(wine, s * 0.67, 1.57, d + 0.25, 0.14, 0.06, 1, 16, tau / 4);
    }
  },

  遠行燈塔({ m, glow, beacon }) {
    for (let i = 0; i < 6; i++) {
      const r = 1.23 - i * 0.087;
      m.drum(i % 2 ? brick : limestone, 0, i + 0.5, 0, r, 1.01, (r - 0.087) / r, 32);
      m.drum(granite, 0, i, 0, r + 0.05, 0.098, 1, 32);
      for (let j = 0; j < 4; j++) {
        const a = (j * tau) / 4,
          x = Math.sin(a),
          z = Math.cos(a);
        m.box(iron, x * (r - 0.048), i + 0.5, z * (r - 0.048), 0.34, 0.61, 0.126, 0, a);
        m.box(i % 2 ? glass : lamp, x * (r + 0.016), i + 0.5, z * (r + 0.016), 0.22, 0.47, 0.034, 0, a);
        m.box(brass, x * (r + 0.04), i + 0.54, z * (r + 0.04), 0.25, 0.033, 0.044, 0, a);
        m.box(limestone, x * r, i + 0.205, z * r, 0.41, 0.082, 0.18, 0, a);
        m.box(limestone, x * (r - 0.041), i + 0.81, z * (r - 0.041), 0.39, 0.082, 0.18, 0, a);
      }
    }
    m.drum(iron, 0, 6.05, 0, 1.15, 0.19, 1, 32);
    m.drum(fire, 0, 6.82, 0, 0.65, 1.32, 1, 20);
    for (let i = 0; i < 16; i++) {
      const a = (i * tau) / 16;
      m.drum(iron, Math.sin(a) * 0.7, 6.82, Math.cos(a) * 0.7, 0.033, 1.32, 1, 6);
      m.drum(iron, Math.sin(a) * 1.06, 6.3, Math.cos(a) * 1.06, 0.023, 0.46, 1, 6);
    }
    m.ring(iron, 0, 6.52, 0, 1.06, tau / 4);
    m.ring(brass, 0, 6.31, 0, 1.06, tau / 4);
    for (let i = 0; i < 8; i++) {
      const a = (i * tau) / 8;
      m.beam(copper, 0.72 * Math.sin(a), 5.52, 0.72 * Math.cos(a), 0.37 * Math.sin(a), 0.48, 0.37 * Math.cos(a), 0.092);
      m.drum(brass, 0, 6.27 + 0.15 * i, 0, 0.663, 0.021, 1, 32);
    }
    dome(m, 0, 7.48, 0, 0.81);
    glow(0, 6.82, 0.79, 5.2);
    beacon(0, 6.82, 0);
  },
  海圖館({ m, block }) {
    const { h, d } = block(1.39, 1.12, 2.37, 2, limestone, verdigris, 5);
    roof(m, h + 0.12, 1.57, 1.27, 0.58, 0.71, slate);
    m.drum(verdigris, 0, h + 0.84, 0, 0.76, 0.32);
    m.globe(glass, 0, h + 1.83, 0, 0.9);
    for (let i = 0; i < 6; i++) m.ring(brass, 0, h + 1.83, 0, 0.912, 0, (i * tau) / 12);
    for (let i = -2; i <= 2; i++) m.ring(copper, 0, h + 1.83 + 0.31 * i, 0, Math.sqrt(0.84 - (0.31 * i) ** 2), tau / 4);
    m.ring(gold, 0, h + 1.83, 0, 1.11, 0.23, 0.54);
    m.ring(brass, 0, 1.7, d + 0.23, 0.59);
    for (let i = 0; i < 8; i++) {
      const a = (i * tau) / 8,
        l = i % 2 ? 0.42 : 0.67;
      m.beam(i % 2 ? copper : gold, 0, 1.7, d + 0.26, l * Math.sin(a), l * Math.cos(a), 0, 0.058);
    }
  },
  冒險者棧({ m, block }) {
    const { h, w, d } = block(1.27, 1, 2.11, 2, timber, timber);
    gable(m, 0, h + 0.12, w + 0.36, d + 0.44, 1.86, slate, plaster);
    pennant(m, 0, h + 2, 0, wine);
    m.drum(glass, 0, h + 0.74, d + 0.51, 0.395, 0.096, 1, 24, tau / 4);
    m.ring(brass, 0, h + 0.74, d + 0.57, 0.411);
    for (let i = 0; i < 8; i++) {
      const a = (tau * i) / 8,
        length = i % 2 ? 0.22 : 0.34;
      m.beam(i % 2 ? brass : canvas, 0, h + 0.74, d + 0.59, length * Math.cos(a), length * Math.sin(a), 0, 0.042);
    }
    balcony(m, 1.15, d, w + 0.071);
    for (const s of both) {
      m.box(timber, s * w, 1.24, d + 0.39, 0.12, 2.48, 0.12);
      m.drum(wine, s * 0.77, 1.86, d + 0.17, 0.36, 0.095, 1, 6, tau / 4);
      m.ring(brass, s * 0.77, 1.86, d + 0.24, 0.32);
      m.drum(brass, s * 0.77, 1.86, d + 0.25, 0.1, 0.12, 1, 8, tau / 4);
    }
    chimney(m, -0.72, -0.52, 3.75, 0.173);
  },
  造船棚({ m }) {
    // Timber ribs on the stocks under an open shipwright's roof.
    m.box(granite, 0, 0.12, 0, 3.31, 0.26, 2.35);
    gable(m, 0, 2.45, 1.65, 1.13, 1.16, null, null);
    for (const s of both) {
      for (let j = -2; j <= 2; j++) m.box(timber, s * 1.58, 1.27, j * 0.56, 0.14, 2.54, 0.14);
      m.box(timber, s * 1.57, 2.43, 0, 0.15, 0.23, 2.45);
      m.quad(slate, [s * 1.72, 2.4, -1.22], [s * 1.72, 2.4, -0.14], [0, 3.64, -0.14], [0, 3.64, -1.22]);
      for (let j = 0; j < 5; j++) {
        const y = 0.48 + 0.123 * j;
        m.box(j % 2 ? timber : tile, 0, y, s * (0.13 + 0.086 * j), 2.02 + 0.12 * j, 0.15, 0.12);
        for (const k of both)
          m.beam(timber, k * (1.01 + 0.06 * j), y, s * (0.13 + 0.086 * j), k * 0.29, 0.26, -s * (0.13 + 0.086 * j), 0.14);
      }
    }
    for (let i = -4; i <= 4; i++) {
      m.box(iron, i * 0.27, 0.41, 0, 0.082, 0.34, 0.17);
      for (const s of both) m.beam(iron, i * 0.27, 0.4, 0, 0, 0.82, s * 0.63, 0.068);
    }
    for (const s of both) {
      m.box(brass, 0, 1.04, s * 0.54, 2.57, 0.043, 0.05);
      m.beam(iron, -0.19, 2.54, 0, s * 1.48 - 0.02, -1.23, 0, 0.018);
      m.drum(iron, s * 1.39, 1.92, 0.93, 0.124, 0.122);
      m.drum(lamp, s * 1.39, 2.09, 0.93, 0.086, 0.23);
      m.drum(brass, s * 1.39, 2.34, 0.93, 0.023, 0.23);
    }
    m.drum(timber, -0.19, 1.49, 0, 0.051, 2.14);
    const sail = (i, j) => {
      const t = i / 12,
        h = j / 6;
      return [-0.15 + 1.19 * t, 1.28 + 1.23 * h * (1 - t), 0.22 * Math.sin(t * Math.PI) * (1 - h * h)];
    };
    for (let i = 0; i < 12; i++)
      for (let j = 0; j < 6; j++) {
        m.quad(canvas, sail(i, j), sail(i + 1, j), sail(i + 1, j + 1), sail(i, j + 1));
      }
  },
};

export function works(scene, place, rand, effects) {
  const m = new Foundry();
  const attachments = [];
  function block(w, d, h, levels, wall, trim, cols = 3) {
    facade(m, place.kind, w, d, h, levels, rand, trim, wall, cols);
    fittings(m, place.kind, w, d, h);
    glow(0, 0.81, d + 0.22, 1.28);
    return { w, d, h };
  }
  function glow(x, y, z, size) {
    attachments.push(house => effects.glow(house, x, y, z, size, '#ffb363', size > 2 ? 0.73 : 0.42));
  }
  function stack(x, z, height, r) {
    chimney(m, x, z, height, r);
    attachments.push(house => effects.smoke(house, x, height, z, 0.55));
  }
  function beacon(x, y, z) {
    attachments.push(house => effects.beacon?.(house, x, y, z));
  }
  const ticks = [];
  function moving(wheel, x, y, z, angle = t => t * -0.28) {
    attachments.push(house => {
      const rotor = wheel.mesh(house, x, y, z);
      ticks.push(t => {
        rotor.rotation.z = angle(t);
      });
    });
  }
  plans[place.title]({ m, block, glow, stack, beacon, moving });
  const house = m.mesh(scene, place.x, 0, place.z, place.yaw);
  house.userData.place = place;
  attachments.forEach(attach => attach(house));
  if (ticks.length) house.userData.tick = time => ticks.forEach(tick => tick(time));
  return house;
}
