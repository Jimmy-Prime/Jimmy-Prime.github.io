import { maps, outdoorScan, valleyMist } from './surfaces.js';
import * as T from './engine.js';
import { waterLevel } from './daylight.js';
import { Model, randomSequence } from './model.js';
import { tau, timber } from './foundry.js';

// Sample a continuous land surface all the way round the fjord. The mountains
// have a back slope too, visible from above and from the far end of the orbit.
function noise(x, z) {
  const hash = (i, j) => {
    const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
    return n - Math.floor(n);
  };
  const u = Math.floor(x),
    v = Math.floor(z);
  const a = T.MathUtils.smoothstep(x - u, 0, 1),
    b = T.MathUtils.smoothstep(z - v, 0, 1);
  return T.MathUtils.lerp(T.MathUtils.lerp(hash(u, v), hash(u + 1, v), a), T.MathUtils.lerp(hash(u, v + 1), hash(u + 1, v + 1), a), b);
}

// The terrain and the camera share one upper bound. The outer relief
// starts to climb again beyond the normal, town-centred orbit.
function basin(range, cove, height) {
  const near = T.MathUtils.smoothstep(range + cove, 41, 83);
  const far = T.MathUtils.smoothstep(range, 91, 124);
  return -2.82 + near * (1.28 + Math.min(9 + 32 * far, height * (0.31 + 0.69 * far)));
}

export function treetops(x, z) {
  const r2 = x * x + z * z;
  if (r2 < 32 * 32) return 0;
  // Allow for a terrain triangle straddling the ridge, full cove noise,
  // and a mature fir. A smooth bound avoids bobbing over individual trees.
  return Math.max(0, basin(Math.sqrt(r2) + 2, 12, Infinity) + 2.14);
}

// A resampled Cascades height field (USGS 3DEP). Lower the centre into
// the original harbour bowl and keep the near hills below the wide orbit.
function elevation(x, z) {
  const u = x * 1.6 + 255.5,
    v = z * 1.6 + 255.5;
  const i = Math.floor(u),
    j = Math.floor(v),
    k = i + 512 * j;
  const a = T.MathUtils.lerp(T.relief[k], T.relief[k + 1], u - i);
  const b = T.MathUtils.lerp(T.relief[k + 512], T.relief[k + 513], u - i);
  const height = T.MathUtils.lerp(a, b, v - j) * 0.166;
  const range = Math.hypot(x, z);
  const cove = range > 84 ? 0 : noise(x * 0.066, z * 0.066) * 12;
  const outer = T.MathUtils.smoothstep(range, 128, 148);
  const bed =
    basin(range, cove, height) +
    outer * Math.max(0, 4.3 + 3.8 * noise(x * 0.057, z * 0.057) - height * 0.49);
  // Restore small coves and spits lost when fitting the lake to the valley.
  // The same heights feed the forest, mirror and the surf distance field.
  const tide = 1 - T.MathUtils.smoothstep(Math.abs(bed - waterLevel), 0.27, 1.38);
  if (!tide) return bed;
  return bed + tide * (0.75 * (noise(x * 0.29, z * 0.29) - 0.5) + 0.32 * (noise(x * 0.82, z * 0.82) - 0.5));
}

// Sky visibility for ambient light is independent of the solar bearing.
// Sample the surrounding slopes in all four quadrants.
const quadrants = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const reaches = [2, 6, 16, 34];
function enclosure(x, y, z) {
  let sum = 0;
  for (const [dx, dz] of quadrants) {
    let slope = 0;
    for (const d of reaches) {
      const u = x + dx * d, v = z + dz * d;
      if (u * u + v * v > 149 ** 2) break;
      slope = Math.max(slope, (elevation(u, v) - y) / d);
    }
    sum += slope;
  }
  return sum / 4;
}

// The high-resolution town shadow map covers only the quay. Farther out,
// trace the current light ray through this height field in the terrain and
// water vertex shaders. Each texel encodes [-4, 42] town units.
export function ridgeMap() {
  const size = 512;
  const values = new Uint8Array(size * size);
  for (let i = 0; i < values.length; i++) {
    const x = ((i % size + .5) / size - .5) * 304;
    const z = ((Math.floor(i / size) + .5) / size - .5) * 304;
    if (x * x + z * z < 150 ** 2) values[i] = Math.round((elevation(x, z) + 4) * 255 / 46);
  }
  const map = new T.DataTexture(values, size, size, T.RedFormat);
  map.minFilter = map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

export const ridgeLight = `
  uniform sampler2D ridges;
  uniform vec3 direct;
  float ridgeExposure(vec3 p) {
    float clearance = 1.;
    // Closely spaced samples near the point, longer strides up the valley.
    for (int i = 0; i < 24; i++) {
      float t = 1.35 + float(i * (i + 1)) * .39;
      vec3 ray = p + direct*t;
      float h = textureLod(ridges,.5 + ray.xz/304.,0.).r * 46. - 4.;
      clearance = min(clearance, (ray.y + .21 - h) / t);
    }
    return smoothstep(-.036,.036,clearance);
  }
`;

// Build small crown profiles from the same twig scans as the quayside
// trees. Only the distant slopes use these, always crossed around a trunk.
function forestProfiles() {
  const image = maps.foliage.value?.image;
  if (!image) return null;
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d'),
    rand = randomSequence();
  const scale = image.height / 350;
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.translate(i * 256 + 128, 0);
    ctx.beginPath();
    ctx.rect(-126, 2, 252, 508);
    ctx.clip();
    ctx.fillStyle = '#453928';
    ctx.fillRect(-3, 38, 6, 472);
    // Leave skylight between the whorls. Older firs lose more lower boughs.
    const tiers = 14 + i;
    for (let j = 0; j < tiers * 5; j++) {
      const t = (Math.floor(j / 5) + rand() * 0.4) / tiers;
      if (j % 5 > 1 && rand() < 0.19 + 0.23 * t) continue;
      const [u, v, w, b] = fir[Math.floor(rand() * fir.length)];
      const length = (26 + 96 * (1 - t) ** 0.72) * (0.53 + 0.57 * rand());
      const width = length * (0.37 + rand() * 0.53);
      ctx.save();
      ctx.translate(0, 415 - 395 * t);
      ctx.rotate((j % 2 ? 1 : -1) * (1.95 - 1.27 * t + 0.42 * rand()));
      ctx.drawImage(image, u * scale, v * scale, (w - u) * scale, (b - v) * scale, -width / 2, -length, width, length);
      ctx.restore();
    }
    ctx.restore();
  }
  const profiles = new T.CanvasTexture(canvas);
  profiles.anisotropy = 4;
  return profiles;
}

export function landscape(scene, sky = {}) {
  const rand = randomSequence();
  const vertices = [],
    triangles = [],
    skyline = [];
  const sides = 560,
    rows = 94;
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i < sides; i++) {
      const a = ((i + rand() * 0.38) * tau) / sides;
      const r = 32 + j * 1.25 + rand() * 0.39;
      const x = r * Math.cos(a),
        z = r * Math.sin(a);
      const y = elevation(x, z);
      vertices.push(x, y, z);
      skyline.push(enclosure(x, y, z));
      if (j === 0) continue;
      const p = (j - 1) * sides + i,
        q = (j - 1) * sides + ((i + 1) % sides);
      triangles.push(p, q, p + sides, q, q + sides, p + sides);
    }
  }
  const terrain = new T.BufferGeometry();
  terrain.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  terrain.setAttribute('skyline', new T.Float32BufferAttribute(skyline, 1));
  terrain.setIndex(triangles);
  terrain.computeVertexNormals();
  // Small firs give the near skyline scale. Root them in the same mesh, with
  // crossed crowns so they keep a silhouette from every azimuth.
  // Bucket by the angular column of the root triangle as we plant. Each
  // camera culls groves independently, without copying or splitting crowns.
  const groves = Array.from({ length: 16 }, () => ({ trees: [], uv: [], crowns: [], treeline: [] }));
  // Local crown height above the slope. Sample towards the moving sun
  // to cast soft tree shadows beyond the town's high-resolution shadow map.
  const size = 1024,
    span = 216;
  const heights = new Uint8Array(size * size);
  function shade(x, z, r, h) {
    const u = (x / span + 0.5) * size,
      v = (z / span + 0.5) * size;
    const width = ((r + 0.2) * size) / span;
    for (let a = Math.ceil(v - width); a <= v + width; a++) {
      for (let b = Math.ceil(u - width); b <= u + width; b++) {
        const f = Math.max(0, 1 - ((a - v) ** 2 + (b - u) ** 2) / (width * width));
        heights[a * size + b] = Math.max(heights[a * size + b], Math.min(255, f * h * 150));
      }
    }
  }
  for (let i = 0; i < 51000; i++) {
    // Barycentric root positions avoid regular rows or duplicated trunks.
    const k = 3 * Math.floor(rand() * sides * 103 + sides * 12);
    const a = triangles[k] * 3,
      b = triangles[k + 1] * 3,
      c = triangles[k + 2] * 3;
    const u = Math.sqrt(rand()),
      v = rand();
    function interpolate(axis) {
      return (1 - u) * vertices[a + axis] + u * ((1 - v) * vertices[b + axis] + v * vertices[c + axis]);
    }
    const x = interpolate(0),
      y = interpolate(1),
      z = interpolate(2);
    const thicket = noise(x * 0.13, z * 0.13);
    if (y < waterLevel + 0.16 || y > 5 + thicket * 6 || terrain.attributes.normal.getY(a / 3) < 0.57 || rand() > thicket * 1.49 + 0.17)
      continue;
    const h = (0.39 + (0.61 + thicket * 0.82) * rand() ** 1.26) * (1 - 0.42 * T.MathUtils.smoothstep(y, 4, 10)),
      r = h * (0.23 + 0.12 * rand());
    shade(x, z, r, h);
    const sector = Math.floor((triangles[k] % sides) * groves.length / sides);
    const { trees, uv, crowns, treeline } = groves[sector];
    const yaw = tau * rand();
    for (let j = 0; j < 2; j++) {
      const dx = r * Math.cos(yaw + (j * tau) / 4),
        dz = r * Math.sin(yaw + (j * tau) / 4);
      const base = trees.length / 3;
      const col = Math.floor(rand() * 4) * 0.25;
      uv.push(col, 0, col + 0.25, 0, col + 0.25, 1, col, 1);
      trees.push(x - dx, y - 0.14, z - dz, x + dx, y - 0.14, z + dz, x + dx, y + h, z + dz, x - dx, y + h, z - dz);
      crowns.push(base, base + 1, base + 2, base, base + 2, base + 3);
      for (let q = 0; q < 4; q++) treeline.push(skyline[a / 3]);
    }
  }
  const shadows = new T.DataTexture(heights, size, size, T.RedFormat);
  shadows.minFilter = shadows.magFilter = T.LinearFilter;
  shadows.needsUpdate = true;
  const material = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { ...sky, outdoors: maps.outdoors, trees: { value: shadows }, forestSpan: { value: span } },
    vertexShader: `
      varying vec3 p, slope;
      varying float obstruction, exposure;
      varying vec2 crown;
      attribute float skyline;
      ${ridgeLight}
      void main() {
        p = position;
        obstruction = skyline;
        exposure = ridgeExposure(position);
        slope = normal;
        crown = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec3 p, slope;
      varying float obstruction, exposure;
      varying vec2 crown;
      uniform sampler2D profiles, trees;
      uniform float forestSpan;
      ${outdoorScan}
      ${valleyMist}
      uniform vec3 sun, direct;
      uniform float day, night, sunlight, moonlight;
      float hash(vec2 p) {
        vec3 q = fract(p.xyx * .1031);
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }
      void main() {
        vec3 n = normalize(slope);
        vec3 light = direct;
        float exposed = exposure*(sunlight + moonlight);
        float ambient = .98-.5*smoothstep(.05,.87,obstruction);
        // Suppress sub-pixel strata on distant slopes and during steep orbits.
        vec2 strata = p.xz + p.y*vec2(.38,.59);
        float footprint = max(length(dFdx(strata)),length(dFdy(strata)));
        float grain = mix(hash(floor(strata*4.)),.5,smoothstep(.09,.37,footprint))*.35
                    + mix(hash(floor(strata*1.5)),.5,smoothstep(.27,.95,footprint))*.65;
        vec3 land;
        #ifndef FOREST
          // Large scree fields crossed by finer strata. Keep snow on flatter shelves.
          vec2 seams = vec2(p.x*.73+p.z*.64,p.y+.18*p.x-.28*p.z);
          vec3 cut = sampleLand(seams*vec2(.051,.096),0.,0.);
          vec3 relief = sampleLand(seams*vec2(.051,.096),0.,1.);
          vec3 cover = sampleLand(p.xz*.029 + p.y*.013,1.,0.);
          float stone = smoothstep(.28,.82,1.-n.y+.43*(1.-cut.r)+.014*p.y);
          float ridge = smoothstep(6.,16.,p.y+cover.g*5.);
          float snow = smoothstep(13.,21.,p.y+8.*cover.r+9.*(cut.r-.5)-stone*11.);
          vec3 cliff = mix(vec3(.107,.095,.083),vec3(.182,.181,.189),ridge) * pow(max(.21,cut.g*2.),1.77);
          vec3 brush = mix(vec3(.016,.038,.029),vec3(.074,.086,.043),smoothstep(.24,.72,cover.g));
          land = mix(brush,cliff,max(stone,ridge));
          land = mix(land,vec3(.76,.82,.89),snow);
          // Tide-darkened scree and gravel along the distant water's edge.
          float beach = 1.-smoothstep(-1.28,-.79,p.y+.32*(cover.r-.5));
          vec3 shingle = mix(vec3(.046,.043,.033),vec3(.172,.143,.096),smoothstep(.25,.7,cut.g + .23*(cover.g-.5)));
          land = mix(land,shingle*(.48+.5*smoothstep(-1.22,-.97,p.y)),beach);
          vec2 root = .5+p.xz/forestSpan;
          vec2 dir = normalize(light.xz)/forestSpan;
          float nearTree = texture2D(trees,root).r;
          float height = light.y / length(light.xz);
          float shade = texture2D(trees,root+dir*.37).r +
                        texture2D(trees,root+dir*.87).r*(1.-.89*height) +
                        texture2D(trees,root+dir*1.53).r*(1.-1.35*height);
          exposed *= 1.-.91*smoothstep(.05,.66,shade+.47*nearTree);
          ambient *= 1.-.6*smoothstep(.0,.91,nearTree);
          n = normalize(n+vec3(relief.r-.5,relief.g-.5,relief.r-.5)*stone*1.48);
        #else
          vec4 needles = texture2D(profiles,crown);
          if (needles.a<.085) discard;
          float twig = dot(needles.rgb,vec3(.3,.59,.11));
          float side = fract(crown.x*4.)*2.-1.;
          float a = floor(crown.x*4.);
          // Curve the lighting across the canopy. Keep opposing faces
          // consistent at grazing angles and under the mirror camera.
          vec3 tangent = vec3(slope.z,0.,-slope.x);
          n = normalize(tangent*side*1.55 + vec3(0.,.44+.52*crown.y,0.) + slope*(gl_FrontFacing?.57:-.57));
          float tips = .25+1.11*crown.y+.36*abs(side);
          land = mix(vec3(.016,.036,.026),vec3(.053,.073,.036),.29*a)*tips*(.46+2.9*twig);
          exposed *= smoothstep(.03,.63,crown.y);
        #endif
        land *= (.78+.36*grain) * (vec3(.43,.57,.78)*ambient
                  + mix(mix(vec3(2.05,1.32,.72),vec3(1.67,1.55,1.34),day),vec3(.72,1.11,1.76),moonlight)*exposed*max(0.,dot(n,light)));
        land *= (1.+day*.39-night*.86);
        gl_FragColor = vec4(mountainAir(land,p,sun,day,night),1.);
        #ifdef FOREST
        gl_FragColor.a = smoothstep(.085,.58,needles.a);
        #endif
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const canopy = material.clone();
  material.addEventListener('dispose', () => shadows.dispose());
  canopy.alphaToCoverage = true;
  const profiles = forestProfiles();
  canopy.uniforms = { ...material.uniforms, profiles: { value: profiles } };
  canopy.addEventListener('dispose', () => profiles?.dispose());
  canopy.defines = { FOREST: 1 };
  const slopes = new T.Mesh(terrain, material);
  slopes.userData.outerShore = true;
  slopes.castShadow = true;
  slopes.renderOrder = 20;
  scene.add(slopes);
  for (const { trees, uv, crowns, treeline } of groves) {
    if (!trees.length) continue;
    const forest = new T.BufferGeometry();
    forest.setIndex(crowns);
    forest.setAttribute('skyline', new T.Float32BufferAttribute(treeline, 1));
    forest.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    forest.setAttribute('position', new T.Float32BufferAttribute(trees, 3));
    forest.computeVertexNormals();
    const treesMesh = new T.Mesh(forest, canopy);
    treesMesh.renderOrder = 21;
    scene.add(treesMesh);
  }
}

// Crops in a 350-unit grid (top-left origin). Each shoot stays rooted
// in three dimensions. Its UVs are identical for the camera, sea and shadows.
const fir = [
  [66, 14, 148, 109],
  [225, 12, 339, 131],
  [109, 140, 224, 271],
  [220, 155, 333, 289],
];
const fern = [
  [28, 37, 88, 333],
  [108, 7, 162, 264],
  [179, 178, 221, 338],
  [248, 37, 302, 311],
];

export function plantings(scene, ground) {
  const rand = randomSequence(),
    sprays = new Model(),
    beds = [],
    uv = [];
  function frond(color, sheet, x, y, z, a, r, lift, twist) {
    const [u, v, w, b] = sheet[Math.floor(rand() * sheet.length)];
    const offset = sheet === fir ? 0 : 0.5;
    const left = offset + u / 700,
      right = offset + w / 700;
    const dx = Math.sin(a),
      dz = Math.cos(a),
      width = ((Math.hypot(lift, r) * (w - u)) / (b - v)) * 0.57;
    function corner(t, side) {
      const transverse = side * width * Math.cos(twist);
      return [x + dx * r * t - dz * transverse, y + t * lift + side * width * Math.sin(twist), z + dz * r * t + dx * transverse];
    }
    sprays.quad(color, corner(0, -1), corner(0, 1), corner(1, 1), corner(1, -1));
    // Darken the heart of each shoot under the overhanging branches.
    const end = sprays.colors.length;
    for (let k = end - 12; k < end - 6; k++) sprays.colors[k] *= 0.32;
    uv.push(left, 1 - b / 350, right, 1 - b / 350, right, 1 - v / 350, left, 1 - v / 350);
  }
  function pine(x, z, height) {
    const h = height * (0.86 + rand() * 0.31);
    beds.push([x, z, 0.87 + 0.29 * h]);
    ground.drum(timber, x, h * 0.48, z, h * 0.023, h * 0.96, 0.1, 8);
    for (let j = 0; j < 4; j++) {
      const a = j * 2.4 + h;
      const foot = 0.087 + 0.053 * h;
      ground.beam(timber, x, 0.053 * h + 0.024, z, Math.cos(a) * foot, -0.067 * h, Math.sin(a) * foot, 0.027 * h);
    }
    const tint = new T.Color().setRGB(0.21 + rand() * 0.1, 0.22 + rand() * 0.13, 0.14 + rand() * 0.17);
    const width = 0.22 + rand() * 0.13;
    for (let j = 0; j < 84; j++) {
      const t = j / 84,
        a = j * 2.4 + rand();
      const r = h * (width * (1 - t) + 0.044) * (0.68 + rand() * 0.48);
      const y = h * (0.23 + t * 0.75);
      const lift = (t * 0.67 - 0.53 - rand() * 0.23) * r;
      if (j % 4 === 0) {
        ground.beam(timber, x, y, z, Math.sin(a) * r * 0.76, lift * 0.76, Math.cos(a) * r * 0.76, 0.016);
      }
      frond(tint, fir, x, y, z, a, r, lift, rand() * 0.94 - 0.47);
      if (j % 2 === 0) frond(tint, fir, x, y, z, a + 0.07, r * 0.88, lift * 0.63, 1.1 + rand() * 0.5);
    }
    for (let j = 0; j < 17; j++) {
      const a = rand() * tau,
        r = 0.11 + rand() * 0.78;
      tuft(x + r * Math.cos(a), z + r * Math.sin(a), 0.19 + rand() * 0.27);
    }
  }
  function tuft(x, z, size = 0.145) {
    for (let j = 0; j < 9; j++) {
      const r = (0.19 + rand() * 0.74) * size;
      frond(j % 4 ? '#909254' : '#b6965b', fern, x, 0.024, z, j * 2.4, r, (size - r * 0.7) * (0.61 + rand() * 0.65), rand() * 1.45 - 0.72);
    }
  }
  function finish() {
    const foliage = sprays.mesh(scene);
    foliage.geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    foliage.material.map = maps.foliage.value;
    foliage.material.alphaTest = 0.22;
    foliage.material.alphaToCoverage = true;
  }
  return { pine, tuft, finish, beds };
}
