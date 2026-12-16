import * as T from './engine.js';

// A scalar sky-visibility field. Bake the static town once, independently of
// the viewing angle and sun position. Only the dynamic shadow follows the sun.
const width = 256,
  depth = 192,
  height = 96,
  step = 0.2;
const layer = width * depth;
const origin = new T.Vector3((-width * step) / 2, -2, (-depth * step) / 2);
const extent = new T.Vector3(width * step, height * step, depth * step);

// Keep a wider horizontal slice through the waterline to include the skerries and far shore.
export const waterLevel = -1.22;
const pad = 352,
  coastWidth = width + 2 * pad,
  coastDepth = depth + 2 * pad;
const seaCell = Math.floor((waterLevel - origin.y) / step);

function rasterize(mesh, cells, coast) {
  const { index, attributes } = mesh.geometry;
  const points = attributes.position;
  const data = new Float32Array(points.count * 3);
  const point = new T.Vector3();
  for (let i = 0; i < points.count; i++) {
    point
      .fromBufferAttribute(points, i)
      .applyMatrix4(mesh.matrixWorld)
      .sub(origin)
      .divideScalar(step)
      .toArray(data, i * 3);
  }
  // Start at an endpoint of the shortest edge. This keeps barycentric
  // sampling proportional to area even on narrow paving wedges and beams.
  function span(a, b) {
    return Math.max(Math.abs(data[b] - data[a]), Math.abs(data[b + 1] - data[a + 1]), Math.abs(data[b + 2] - data[a + 2]));
  }
  for (let k = 0; k < index.count; k += 3) {
    let a = 3 * index.getX(k),
      b = 3 * index.getX(k + 1),
      c = 3 * index.getX(k + 2);
    // The surrounding relief only contributes the contour at sea level.
    if (
      mesh.userData.outerShore &&
      (Math.min(data[a + 1], data[b + 1], data[c + 1]) >= seaCell + 2 || Math.max(data[a + 1], data[b + 1], data[c + 1]) < seaCell)
    )
      continue;
    if (span(b, c) < Math.min(span(a, b), span(a, c))) {
      const tmp = a;
      a = b;
      b = c;
      c = tmp;
    }
    const x = data[a],
      y = data[a + 1],
      z = data[a + 2];
    const u = data[b] - x,
      v = data[b + 1] - y,
      w = data[b + 2] - z;
    const r = data[c] - x,
      s = data[c + 1] - y,
      t = data[c + 2] - z;
    const rows = Math.max(1, Math.ceil(Math.max(Math.abs(u), Math.abs(v), Math.abs(w)) * 1.35));
    const cols = Math.max(1, Math.ceil(Math.max(Math.abs(r), Math.abs(s), Math.abs(t)) * 1.35));
    for (let i = 0; i <= rows; i++) {
      const f = i / rows;
      const count = Math.max(1, Math.ceil(cols * (1 - f)));
      for (let j = 0; j <= count; j++) {
        const g = ((1 - f) * j) / count;
        const X = Math.floor(x + f * u + g * r),
          Y = Math.floor(y + f * v + g * s),
          Z = Math.floor(z + f * w + g * t);
        if (X >= 0 && X < width && Z >= 0 && Z < depth && Y >= 0 && Y < height) cells[X + Z * width + Y * layer] = 0;
        if ((Y === seaCell || Y === seaCell + 1) && X >= -pad && X < width + pad && Z >= -pad && Z < depth + pad)
          coast[X + pad + (Z + pad) * coastWidth] = 0;
      }
    }
  }
}

// Two opposite chamfer sweeps. A pixel stores distance to the closest
// post, rock or wall, with 32 units per cell and a reach of eight cells.
function shoreline(coast) {
  for (const direction of [1, -1]) {
    const row = direction * coastWidth;
    for (let z = 1; z < coastDepth - 1; z++)
      for (let x = 1; x < coastWidth - 1; x++) {
        const k = z * coastWidth + x;
        const i = direction > 0 ? k : coast.length - k - 1;
        coast[i] = Math.min(coast[i], coast[i - direction] + 32, coast[i - row] + 32, coast[i - row - 1] + 45, coast[i - row + 1] + 45);
      }
  }
  const map = new T.DataTexture(coast, coastWidth, coastDepth, T.RedFormat);
  map.minFilter = map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return { coastMap: { value: map }, coastSize: { value: new T.Vector2(coastWidth * step, coastDepth * step) } };
}

// Bake soft indirect light from windows and fixtures at half the linear
// resolution of the shadow grid. The radiance never moves with the viewer.
// The shared lamp control fades all of these pools with the solar cycle.
function lamplight(scene) {
  const w = width / 2,
    d = depth / 2,
    h = height / 2;
  const data = new Uint8Array(w * d * h);
  const p = new T.Vector3();
  for (const mesh of scene.children) {
    if (mesh.userData.mobile) continue;
    for (const [x, y, z, energy] of mesh.userData.sources ?? []) {
      p.set(x, y, z)
        .applyMatrix4(mesh.matrixWorld)
        .sub(origin)
        .divideScalar(step * 2)
        .subScalar(0.5);
      const reach = Math.min(11, 1.9 + Math.sqrt(energy) * 5.7);
      const start = v => Math.max(0, Math.ceil(v - reach));
      for (let j = start(p.y); j < h && j < p.y + reach; j++)
        for (let k = start(p.z); k < d && k < p.z + reach; k++)
          for (let i = start(p.x); i < w && i < p.x + reach; i++) {
            const r2 = (i - p.x) ** 2 + (j - p.y) ** 2 + (k - p.z) ** 2;
            if (r2 > reach * reach) continue;
            const gain = (1 - r2 / (reach * reach)) ** 2 / (0.14 + r2 * (step * 2) ** 2);
            const index = (j * d + k) * w + i;
            data[index] = Math.min(255, data[index] + Math.round(255 * energy * gain));
          }
    }
  }
  return field(data, w, d, h);
}

function field(data, w, d, h) {
  const map = new T.Data3DTexture(data, w, d, h);
  map.format = T.RedFormat;
  map.minFilter = map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return { value: map };
}

// Read the highest occupied cell before the skylight diffusion pass.
// A sloping margin around hard edges keeps a moving eye clear of eaves.
function roofline(cells) {
  const tops = new Float32Array(layer);
  for (let i = 0; i < layer; i++) {
    for (let y = height - 1; y >= 0; y--) {
      if (!cells[i + y * layer]) {
        tops[i] = origin.y + (y + 1) * step;
        break;
      }
    }
  }
  for (const direction of [1, -1]) {
    const row = direction * width;
    for (let z = 1; z < depth - 1; z++)
      for (let x = 1; x < width - 1; x++) {
        const k = z * width + x;
        const i = direction > 0 ? k : layer - k - 1;
        tops[i] = Math.max(
          tops[i],
          Math.max(tops[i - direction], tops[i - row]) - 0.41,
          Math.max(tops[i - row - 1], tops[i - row + 1]) - 0.58,
        );
      }
  }
  return (x, z) => {
    const a = (x - origin.x) / step - 0.5,
      b = (z - origin.z) / step - 0.5;
    if (a < 0 || b < 0 || a >= width - 1 || b >= depth - 1) return 0;
    const u = Math.floor(a),
      v = Math.floor(b),
      i = u + v * width;
    return T.MathUtils.lerp(
      T.MathUtils.lerp(tops[i], tops[i + 1], a - u),
      T.MathUtils.lerp(tops[i + width], tops[i + width + 1], a - u),
      b - v,
    );
  };
}

export function skyVisibility(scene) {
  const coast = new Uint8Array(coastWidth * coastDepth).fill(255);
  const cells = new Uint8Array(layer * height).fill(255);
  scene.updateMatrixWorld(true);
  // Only fixed structures occlude skylight. Submeshes such as the moving
  // orrery and windmill are excluded, as are the four mobile hulls.
  for (const mesh of scene.children) {
    if (mesh.userData.outerShore || (mesh.castShadow && mesh.geometry?.attributes.surfaceId && !mesh.userData.mobile))
      rasterize(mesh, cells, coast);
  }
  const rooftops = roofline(cells);
  // Spread light from the previous horizontal slice. A small diffuse bounce
  // keeps areas under the piers and roof overhangs from going completely black.
  for (let y = height - 2; y >= 0; y--) {
    for (let z = 1; z < depth - 1; z++) {
      const start = y * layer + z * width;
      for (let i = start + 1; i < start + width - 1; i++) {
        if (!cells[i]) continue;
        const j = i + layer;
        const sum = cells[j] * 2 + cells[j - 1] + cells[j + 1] + cells[j - width] + cells[j + width];
        cells[i] = Math.min(255, 10 + sum * 0.161);
      }
    }
  }
  // XZ form consecutive planes, Y selects the slice.
  return {
    rooftops,
    coast: shoreline(coast),
    skyVolume: field(cells, width, depth, height),
    lampVolume: lamplight(scene),
    skyOrigin: { value: origin },
    skyExtent: { value: extent },
  };
}
