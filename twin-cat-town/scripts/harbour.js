import { airship, vessel } from './fleet.js';
import { landscape, plantings } from './landscape.js';
import * as T from './engine.js';
import {
  Foundry,
  townMaterials,
  pavingLight,
  brass,
  brick,
  copper,
  fire,
  gear,
  glass,
  granite,
  iron,
  lamp,
  limestone,
  slate,
  soot,
  tau,
  verdigris,
  plaster,
  tile,
  timber,
} from './foundry.js';
import { animateTown } from './life.js';
import { lanes, places } from './atlas.js';
import { works } from './works.js';
import { randomSequence } from './model.js';
import { orrery } from './orrery.js';
import { arch, gable, vault } from './architecture.js';

const lanterns = [
  [1.09, 4.5],
  [1.09, 8.9],
  [1.09, 12.86],
  [2.86, -1.61],
  [5.6, 0.84],
  [10.8, -0.98],
];
const both = [-1, 1];

// A distant multi-arch stone viaduct spanning the outer fjord behind the harbour.
function viaduct(scene, effects) {
  const m = new Foundry();
  const arches = 16;
  const span = 3.2;
  const deckY = 4.16;
  const stone = '#58646e';
  const trim = '#6f7982';
  const total = arches * span;
  m.box(stone, 0, deckY, 0, total + 1.8, 0.48, 0.95);
  m.box(trim, 0, deckY + 0.3, 0, total + 2.0, 0.14, 1.12);
  for (let i = 0; i <= arches; i++) {
    const u = (i - arches / 2) * span;
    m.box(stone, u, (deckY - 1.8) / 2, 0, 0.62, deckY + 1.8, 1.08);
    m.box(trim, u, deckY - 0.42, 0, 0.78, 0.2, 1.24);
    if (i < arches) {
      const cx = u + span / 2;
      arch(m, cx, deckY - 1.58, 0, 1.25, 0.31, 1.09, stone, 15);
      for (const s of both) {
        m.box(stone, cx + s * 1.02, deckY - 0.48, 0, 0.67, 0.78, 0.94);
        m.box(iron, cx, deckY + 0.78, s * 0.48, span, 0.049, 0.051);
        for (let j = -3; j <= 3; j++) m.box(iron, cx + j * 0.44, deckY + 0.57, s * 0.48, 0.053, 0.44, 0.053);
      }
    }
  }
  // Abutments are sunk into the two shoulders of the valley. The western
  // approach descends onto the lower saddle of the relief.
  const end = total / 2;
  for (const s of both) {
    m.box(stone, s * (end + 0.51), 0.96, 0, 1.59, 6.62, 1.93);
    for (const k of both) {
      m.box(trim, s * end, deckY + 0.55, k * 0.76, 0.51, 1.58, 0.51);
      m.box(stone, s * end, deckY + 1.36, k * 0.76, 0.62, 0.24, 0.62);
    }
  }
  for (let j = 0; j < 7; j++) m.box(stone, -end - 1.23 - j * 0.37, deckY - 0.46 - j * 0.17, 0, 0.45, 1.57, 1.62);
  const bridge = m.mesh(scene, 33.67, -1.4, -50.77, -0.52);
  bridge.material = townMaterials(scene).distant;
  bridge.castShadow = bridge.receiveShadow = false;

  for (let i = -6; i <= 6; i += 2) {
    effects.glow(bridge, i * span, deckY + 0.7, 0.2, 1.05, '#ffbe6b', 0.32);
  }
}

// Single-draw-call flock of gulls wheeling in the sunset thermals above the harbour.
function seagulls(scene, rand) {
  const count = 11;
  const positions = [];
  const wings = [];
  const orbits = [];
  const phases = [];
  const addTri = (a, b, c, wingSide, orbit, phase) => {
    for (const p of [a, b, c]) {
      positions.push(...p);
      wings.push(wingSide);
      orbits.push(...orbit);
      phases.push(...phase);
    }
  };
  for (let i = 0; i < count; i++) {
    const radius = 8.5 + rand() * 15.5;
    const height = 10.5 + rand() * 9.5;
    const speed = (0.14 + rand() * 0.11) * (i % 3 === 0 ? -1 : 1);
    const orbit = [radius, height, speed];
    const phase = [rand() * tau, 4.6 + rand() * 2.2, 0.72 + rand() * 0.42];
    const breast = [0, -0.05, 0.14],
      tail = [0, 0, -0.22],
      head = [0, 0.016, 0.19];
    for (const s of both) {
      const root = [s * 0.054, 0, 0.021],
        wrist = [s * 0.21, 0.086, 0.054],
        elbow = [s * 0.24, 0.05, -0.071];
      addTri(head, root, breast, 0, orbit, phase);
      addTri(root, breast, tail, 0, orbit, phase);
      addTri(root, wrist, elbow, s, orbit, phase);
      addTri(root, elbow, [0, 0, -0.107], s, orbit, phase);
      addTri(wrist, elbow, [s * 0.47, 0.022, -0.158], s, orbit, phase);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aWing', new T.Float32BufferAttribute(wings, 1));
  geometry.setAttribute('aOrbit', new T.Float32BufferAttribute(orbits, 3));
  geometry.setAttribute('aPhase', new T.Float32BufferAttribute(phases, 3));
  const material = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { time: { value: 0 } },
    vertexShader: `
      attribute float aWing;
      attribute vec3 aOrbit;
      attribute vec3 aPhase;
      uniform float time;
      varying float vTip;
      void main() {
        float angle = aPhase.x + time * aOrbit.z;
        float flap = sin(time * aPhase.y + aPhase.x * 4.) * .26;
        vec3 local = position * aPhase.z;
        local.y += abs(local.x) * flap * abs(aWing);
        vTip = abs(position.x) * 2.1;
        // Tangent heading along the circular orbit.
        float dir = sign(aOrbit.z);
        float c = cos(angle), s = sin(angle);
        vec3 forward = normalize(vec3(-s * dir, 0., c * dir));
        vec3 right = vec3(forward.z, 0., -forward.x);
        vec3 center = vec3(c * aOrbit.x, aOrbit.y + sin(time * .7 + aPhase.x * 3.) * .55, s * aOrbit.x * .68 - 2.5);
        vec3 world = center + right * local.x + vec3(0., local.y, 0.) + forward * local.z;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
      }`,
    fragmentShader: `
      varying float vTip;
      void main() {
        vec3 col = mix(vec3(.92,.82,.72), vec3(.24,.23,.26), smoothstep(.2, .9, vTip));
        gl_FragColor = vec4(col, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const flock = new T.Mesh(geometry, material);
  flock.frustumCulled = false;
  scene.add(flock);
  return t => {
    material.uniforms.time.value = t;
  };
}

// Each kerb stone must clear the plaza and every other walking route.
// Distance to a finite segment also covers T-junctions and angled branches.
function verges(m, garden) {
  const rand = randomSequence();
  const paths = lanes.flatMap(path =>
    path.slice(1).map(([u, v], i) => {
      const [x, z] = path[i],
        dx = u - x,
        dz = v - z,
        width = Math.hypot(dx, dz);
      return { x, z, width, dx: dx / width, dz: dz / width };
    }),
  );
  function inside(x, z, except) {
    if (x * x + z * z < 2.74 ** 2) return true;
    return paths.some(p => {
      if (p === except) return false;
      const u = x - p.x,
        v = z - p.z;
      const t = Math.max(0, Math.min(p.width, u * p.dx + v * p.dz));
      return (u - p.dx * t) ** 2 + (v - p.dz * t) ** 2 < 0.82 ** 2;
    });
  }
  for (const path of paths) {
    const { x, z, width, dx, dz } = path;
    const steps = Math.ceil(width / 0.32);
    for (const s of both)
      for (let j = 0; j < steps; j++) {
        const distance = ((j + 0.5) * width) / steps;
        const u = x + dx * distance - s * dz * 0.79,
          v = z + dz * distance + s * dx * 0.79;
        if (inside(u, v, path)) continue;
        m.box(granite, u, 0.029, v, width / steps - 0.009, 0.08 + rand() * 0.028, 0.123, 0, -Math.atan2(dz, dx));
        if (rand() < 0.43) garden.tuft(u - s * dz * 0.12, v + s * dx * 0.12, 0.063 + rand() * 0.098);
      }
  }
}

// The twelve spouts shed droplets into the basin. Stretch the water along
// the tangent to its flight and let a finer spray rebound at the surface.
// The clock is shared with the pool ripples, including during a pause.
function fallingWater(scene, effects) {
  const rand = randomSequence(),
    jet = [],
    spray = [],
    origin = [],
    indices = [];
  for (let i = 0; i < 12; i++) {
    const angle = (i * tau) / 12;
    for (let j = 0; j < 66; j++) {
      const base = origin.length / 3;
      const phase = j < 44 ? (j + rand() * 0.27) / 44 : (j - 44 + rand() * 0.6) / 22;
      const u = rand() - 0.5,
        v = rand() - 0.5;
      for (const [x, y, z] of [
        [0, 1, 0],
        [1, 0, 0],
        [0, 0, 1],
        [-1, 0, 0],
        [0, 0, -1],
        [0, -1, 0],
      ]) {
        origin.push(x, y, z);
        jet.push(angle, phase, u, v);
        spray.push(j < 44 ? 0 : 1);
      }
      for (let k = 1; k <= 4; k++) {
        const next = base + (k % 4) + 1;
        indices.push(base, next, base + k, base + 5, base + k, next);
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(origin, 3));
  geometry.setAttribute('stream', new T.Float32BufferAttribute(jet, 4));
  geometry.setAttribute('spray', new T.Float32BufferAttribute(spray, 1));
  geometry.setIndex(indices);
  // One small transparent batch. Near the rim, narrow highlights and
  // partial transmission keep the brass and stone visible through the flow.
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { ...effects.sky, time: effects.townTime, lamps: effects.lamps },
    vertexShader: `
      uniform float time;
      attribute vec4 stream;
      attribute float spray;
      varying float glint;
      void main() {
        float t=fract(stream.y+time*(1.55+spray*(1.43+stream.z)));
        vec2 axis=vec2(sin(stream.x),cos(stream.x));
        vec2 lateral=vec2(axis.y,-axis.x);
        float r=.632+.335*t;
        float h=.985-.625*t*t;
        float width=mix(.018,.009,t);
        float spread=t*t*.023;
        vec2 tangent=vec2(.335,-1.25*t);
        if (spray>.5) {
          r=.967;
          h=.356+(.22+.21*stream.z)*t*(1.-t);
          width=.0065;
          spread=.228*t;
          tangent=vec2(.18*stream.w,.28*(1.-2.*t));
        }
        vec2 crossSection=vec2(tangent.y,-tangent.x)*inversesqrt(dot(tangent,tangent)+.001);
        vec2 delta=crossSection*width*position.x+tangent*(.016-.003*spray)*position.y;
        vec2 p=axis*(r+delta.x+spread*stream.z)+lateral*(width*position.z+spread*stream.w);
        glint=.58+.42*sin(71.*t+46.*stream.w+stream.x)+position.z*.24;
        gl_Position=projectionMatrix*viewMatrix*vec4(p.x,h+delta.y,p.y,1.);
      }`,
    fragmentShader: `
      uniform float day,night,lamps;
      varying float glint;
      void main(){
        vec3 sky=vec3(.29,.4,.5)*(1.+day-.83*night);
        vec3 glow=vec3(.63,.31,.095)*lamps;
        gl_FragColor=vec4((sky+glow)*(.41+1.18*glint*glint),.39+.49*glint);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const flow = new T.Mesh(geometry, material);
  flow.frustumCulled = false;
  scene.add(flow);
}

function ground(scene, rand, effects) {
  const m = new Foundry();
  const garden = plantings(scene, m);
  const shore = randomSequence();
  // Stone embankment. Roads and the walking paths use the same X/Z centre lines.
  const edge = (i, y, r = 1) => [Math.sin((i * tau) / 88) * 24 * r, y, Math.cos((i * tau) / 88) * 14.9 * r];
  for (let i = 0; i < 88; i++) {
    const a = edge(i, 0),
      b = edge(i + 1, 0);
    const centre = [0, 0.023, 0];
    m.quad('#514f45', centre, edge(i, 0.023), edge(i + 1, 0.023), centre);
    m.quad(granite, a, b, edge(i + 1, -1.6, 1.016), edge(i, -1.6, 1.016));
    m.beam(limestone, ...a, b[0] - a[0], 0, b[2] - a[2], 0.19);
    if (a[2] > 7 && Math.abs(a[0]) < 17) {
      if (Math.abs(a[0] + b[0]) < 3) continue;
      m.box(iron, a[0], 0.32, a[2], 0.086, 0.71, 0.086);
      m.beam(iron, a[0], 0.57, a[2], b[0] - a[0], 0, b[2] - a[2], 0.046);
      continue;
    }
    if (Math.abs(a[0]) < 2) continue;
    // Fractured ledges, boulders and outlying skerries. Change the depth
    // and dip in clusters instead of placing an even ring around the wall.
    const reach = 0.066 + 0.057 * Math.sin(i * 0.61) + 0.036 * Math.sin(i * 1.27);
    const yaw = (i * tau) / 88;
    for (let j = 0; j < 5; j++) {
      const out = j === 0 ? 0.01 : (j === 4 ? 0.086 + shore() * 0.09 : shore() * 0.11) + reach;
      const large = j < 2;
      const w = large ? 1.87 + shore() * 2.21 : 0.33 + shore() * 1.55;
      const h = large ? 1.18 + shore() * 1.15 : 0.33 + shore() * 1.07;
      const [x, y, z] = edge(i + shore() - 0.5, large ? -0.73 + shore() * 0.33 : -1.19 + shore() * 0.34, 1 + out);
      m.stone(
        shore() > 0.49 ? '#494540' : '#323639',
        x,
        y,
        z,
        w,
        h,
        w * (0.52 + shore() * 0.42),
        0.16 + shore() * 0.48,
        yaw + shore() * 0.58,
        0.24 * Math.sin(i * 0.37),
      );
    }
    for (let j = 0; j < 2; j++) {
      const [x, , z] = edge(i + rand(), 0, 0.9 + 0.066 * rand());
      garden.pine(x, z, 0.78 + rand() ** 1.5 * 1.93);
    }
  }
  verges(m, garden);
  for (const [r, y, color] of [
    [1.71, 0.044, granite],
    [1.58, 0.135, limestone],
    [1.41, 0.23, iron],
    [1.26, 0.34, brass],
    [1.09, 0.36, '#285159'],
  ]) {
    m.drum(color, 0, y / 2, 0, r, y, 1, 36);
  }
  m.drum(verdigris, 0, 0.58, 0, 0.36, 0.49, 0.61, 24);
  m.drum(copper, 0, 0.85, 0, 0.32, 0.24, 2.06, 32);
  m.ring(brass, 0, 0.971, 0, 0.67, tau / 4);
  m.drum(brass, 0, 1.18, 0, 0.17, 0.45, 0.62);
  for (let j = 0; j < 12; j++) {
    const a = (j * tau) / 12,
      x = Math.sin(a),
      z = Math.cos(a);
    m.box(limestone, x * 1.19, 0.38, z * 1.19, 0.15, 0.13, 0.176, 0, a);
    m.box(brass, x * 0.34, 0.56, z * 0.34, 0.071, 0.49, 0.087, -0.23, a);
    m.box(copper, x * 0.648, 0.976, z * 0.648, 0.074, 0.057, 0.11, 0, a);
  }
  fallingWater(scene, effects);
  m.ring(verdigris, 0, 1.56, 0, 0.32, 0, 0, 0.31);
  m.ring(brass, 0, 1.56, 0, 0.32, 0, tau / 4);
  m.globe(fire, 0, 1.56, 0, 0.19);
  effects.glow(scene, 0, 1.56, 0, 2.46, '#ff9f36', 0.83);
  for (const s of both) {
    for (let i = 0; i < 10; i++) {
      const a = i * 0.28 + 0.32;
      const x = s * Math.sin(a) * 14.7,
        z = Math.cos(a) * 10.94;
      garden.pine(x, z, rand() * 1.9 + 1);
    }
    for (const [x, z] of lanterns) {
      m.drum(iron, s * x, 0.69, z, 0.061, 1.38, 0.65, 8);
      m.drum(brass, s * x, 0.14, z, 0.125, 0.28);
      for (const y of [0.31, 1.19, 1.32, 1.64]) m.drum(brass, s * x, y, z, y < 1.25 ? 0.084 : 0.143, 0.055, 1, 8);
      for (const k of both) for (const l of both) m.box(iron, s * x + k * 0.087, 1.48, z + l * 0.087, 0.021, 0.31, 0.021);
      m.drum(brass, s * x, 1.88, z, 0.046, 0.14, 0.1, 8);
      m.drum(fire, s * x, 1.48, z, 0.106, 0.29, 1.24, 6);
      m.drum(iron, s * x, 1.72, z, 0.18, 0.23, 0, 6);
      effects.glow(scene, s * x, 1.48, z + 0.08, 1.59, '#ff902b', 0.74);
    }
  }
  garden.finish();
  m.mesh(scene);
  return garden.beds;
}

function terrace(scene, x, z, yaw, rand, count, factory = false) {
  const m = new Foundry();
  for (let i = 0; i < count; i++) {
    const u = (i - (count - 1) / 2) * 1.93;
    const type = (i + (x < 0 ? 2 : 0) + (z < 0 ? 1 : 0)) % 4;
    const h = (factory ? 2.62 : 1.32) + rand() * 1.13;
    const wall = [soot, timber, brick, plaster][type];
    const trim = type % 2 ? timber : limestone;
    const floors = factory ? 3 : 2;
    m.box(wall, u, h / 2, 0, 1.89, h, 1.82);
    m.box(granite, u, 0.14, 0, 1.98, 0.28, 1.92);
    m.box(trim, u, h, 0, 1.98, 0.126, 2.02);
    m.box(iron, u, h + 0.07, 0, 2.04, 0.05, 2.08);
    if (type === 0) vault(m, u, h + 0.06, 0.964, 0.97, 0.59, verdigris);
    if (type === 1 || type === 3)
      gable(m, u, h + 0.05, 0.96, 1, type === 1 ? 0.76 : 1.14, type === 1 ? tile : slate, type === 1 ? timber : plaster);
    if (type === 2) {
      for (const s of both) m.box(slate, u, h + 0.34, s * 0.49, 1.97, 0.12, 1.27, s * 0.58);
      m.box(iron, u, h + 0.66, 0, 1.98, 0.085, 0.12);
    }
    for (const s of both) {
      for (const k of both) m.box(trim, u + k * 0.874, h / 2, s * 0.925, 0.093, h, 0.098);
      for (let j = 0; j < floors; j++) {
        const y = (h * (j + 0.51)) / floors,
          wh = (h * 0.54) / floors;
        m.box(trim, u, (j * h) / floors + 0.09, s * 0.92, 1.89, 0.093, 0.105);
        for (let a = -1; a <= 1; a++) {
          const v = u + a * 0.54;
          if (j === 0 && a === 0) {
            m.box(iron, u, 0.4, s * 0.961, 0.55, 0.8, 0.076);
            m.box(timber, u, 0.4, s * 1.009, 0.41, 0.73, 0.028);
            m.box(type % 2 ? copper : verdigris, u, 0.85, s * 1.09, 0.69, 0.064, 0.36, s * 0.25);
          } else {
            m.box(iron, v, y, s * 0.92, 0.36, wh + 0.08, 0.042);
            m.box(rand() < 0.41 ? lamp : glass, v, y, s * 0.95, 0.29, wh, 0.039);
            m.box(iron, v, y, s * 0.98, 0.027, wh, 0.031);
            m.box(iron, v, y + 0.04, s * 0.98, 0.31, 0.029, 0.031);
            m.box(trim, v, y - wh / 2, s * 0.975, 0.39, 0.065, 0.16);
            m.box(trim, v, y + wh / 2 + 0.02, s * 0.965, 0.4, 0.065, 0.13);
          }
        }
      }
    }
    if (type !== 0) {
      m.box(brick, u - 0.61, h + 0.58, -0.28, 0.22, 1.17, 0.22);
      m.box(iron, u - 0.61, h + 1.15, -0.28, 0.29, 0.11, 0.29);
    }
    if (factory && i % 3 === 0) {
      const top = h + rand() * 4 + 2;
      m.drum(brick, u, top / 2, -0.78, 0.31, top, 0.62);
      for (const y of [top, top - 0.22, top - 1]) m.drum(iron, u, y, -0.78, 0.24, 0.096);
    }
  }
  return m.mesh(scene, x, 0, z, yaw);
}

function crane(m, x, z, s) {
  m.drum(iron, x, 0.46, z, 0.48, 1, 0.73);
  m.drum(copper, x, 0.96, z, 0.55, 0.17);
  for (const k of both) {
    const side = z + k * 0.26;
    m.beam(iron, x + 0.38, 0.9, side, -0.38, 3.79, 0, 0.119);
    m.beam(iron, x - 0.38, 0.9, side, 0.38, 3.79, 0, 0.119);
    for (let i = 0; i < 8; i++) m.beam(copper, x + (i % 2 ? -0.275 : 0.275), 1.1 + i * 0.4, side, i % 2 ? 0.55 : -0.55, 0.4, 0, 0.053);
    m.beam(iron, x, 1.3, side, s * 2.91, 2.15, 0, 0.115);
    m.beam(iron, x, 1.88, side, s * 2.91, 1.57, 0, 0.103);
    m.beam(iron, x, 4.65, side, s * 2.91, -1.21, 0, 0.032);
  }
  m.beam(iron, x + 2.91 * s, 3.43, z, 0, -2.1, 0, 0.033);
  const tip = x + 2.91 * s;
  m.drum(copper, tip, 3.44, z, 0.171, 0.63, 1, 16, tau / 4);
  m.drum(brass, tip, 1.28, z, 0.134, 0.13, 1, 12, tau / 4);
  m.drum(iron, tip, 1.11, z, 0.042, 0.19);
  for (let i = 0; i < 8; i++) {
    const a = ((i - 3) * tau) / 11;
    m.beam(
      iron,
      tip + 0.106 * Math.cos(a),
      0.941 + 0.106 * Math.sin(a),
      z,
      0.106 * (Math.cos(a + tau / 11) - Math.cos(a)),
      0.106 * (Math.sin(a + tau / 11) - Math.sin(a)),
      0,
      0.039,
    );
  }
  for (let i = 0; i < 7; i++) {
    const t = i / 7,
      u = x + s * 2.91 * t;
    m.beam(copper, u, 1.88 + t * 1.57, z - 0.26, s * 0.416, 1.57 / 7, 0.52, 0.054);
    m.beam(iron, u, 1.88 + t * 1.57, z - 0.26, 0, 0, 0.52, 0.052);
  }
  gear(m, x, 1.24, z + 0.35, 0.5, 19);
}

// Leave a cart lane between the goods and the shipwrights. Tiers sit on
// individual skids and never overlap the neighbouring hold or crane pedestal.
function cargo(m, x, z, rand) {
  const planks = '#80593a';
  for (const s of both) m.box(timber, x + s * 0.21, 0.012, z, 0.084, 0.088, 0.69);
  if (rand() < 0.39) {
    m.drum(planks, x, 0.215, z, 0.237, 0.34, 1.19, 14);
    m.drum(planks, x, 0.555, z, 0.282, 0.34, 0.84, 14);
    for (const [h, r] of [
      [0.097, 0.252],
      [0.249, 0.275],
      [0.408, 0.29],
      [0.643, 0.256],
      [0.717, 0.245],
    ]) {
      m.drum(iron, x, h, z, r, 0.036, 1, 14);
    }
    m.drum(timber, x, 0.737, z, 0.18, 0.022, 1, 14);
    m.drum(copper, x + 0.092, 0.759, z, 0.029, 0.022, 1, 8);
    return;
  }
  const tiers = rand() < 0.38 ? 2 : 1;
  for (let i = 0; i < tiers; i++) {
    const y = 0.349 + i * 0.61;
    m.box(rand() > 0.45 ? planks : timber, x, y, z, 0.55, 0.57, 0.55);
    for (const s of both) {
      m.box(planks, x, y + s * 0.267, z, 0.611, 0.063, 0.604);
      for (const k of both) m.box(planks, x + s * 0.261, y, z + k * 0.26, 0.064, 0.55, 0.066);
      m.beam(timber, x - 0.235, y - 0.232, z + s * 0.284, 0.47, 0.464, 0, 0.044);
      m.box(iron, x + s * 0.17, y, z, 0.032, 0.61, 0.615);
    }
  }
}

function docks(scene, rand) {
  const m = new Foundry(),
    berths = [];
  for (const s of both) {
    const x = s * 11.5;
    const posts = [];
    berths.push(posts);
    m.box(soot, x, -0.38, 13.32, 9.21, 0.62, 4.36);
    for (let i = 0; i < 45; i++) {
      const u = x - 4.4 + i * 0.2;
      m.box(i % 2 ? timber : '#80593a', u, -0.08, 13.3, 0.191, 0.079, 4.43);
      if (i % 4 === 0) {
        m.drum(timber, u, -0.55, 15.5, 0.12, 1.68, 1, 9);
        m.drum(iron, u, 0.15, 15.5, 0.136, 0.146);
        if ((s < 0 ? [0, 28] : [4, 44]).includes(i)) posts.push(new T.Vector3(u, 0.112, 15.5));
      }
    }
    for (let col = -4; col <= 4; col++) {
      if (!col) continue;
      for (let row = 0; row < 3; row++) {
        if ((Math.abs(col) === 4 && row === 2) || rand() < 0.19) continue;
        cargo(m, x + col * 0.79, 12.95 + row * 0.79, rand);
      }
    }
    for (let i = 0; i < 11; i++) {
      const u = x - 4.4 + i * 0.8;
      m.beam(timber, u, -0.99, 15.5, 0.8, 0.74, 0, 0.091);
      m.beam(timber, u, -0.25, 15.5, 0.8, -0.74, 0, 0.091);
      m.drum(iron, u, -0.84, 15.5, 0.14, 0.098);
      if (i % 3 === 0) {
        for (let j = 0; j < 3; j++) m.drum('#80593a', u, 0.012 + j * 0.041, 15.5, 0.152, 0.033, 1, 14);
        m.drum(brass, u, 0.291, 15.5, 0.133, 0.037);
      }
    }
    crane(m, s * 14.92, 14.46, s);
    crane(m, s * 7.78, 14.46, -s);
    m.box(granite, s * 4.17, -0.48, 12.93, 5.84, 1.18, 3.69);
    for (let i = 0; i < 6; i++) {
      const u = s * (1.78 + 0.95 * i);
      m.box(soot, u, 0.49, 14.73, 0.63, 0.89, 0.16);
      m.drum(iron, u, 0.93, 14.74, 0.32, 0.17, 1, 16, Math.PI / 2);
      m.box(lamp, u, 0.69, 14.84, 0.42, 0.46, 0.057);
      m.box(iron, u, 0.69, 14.89, 0.039, 0.46, 0.03);
      m.box(granite, u, 0.73, 14.58, 0.95, 1.3, 0.27);
      m.box(iron, u, 0.68, 14.89, 0.46, 0.046, 0.032);
    }
    m.box(copper, s * 4.17, 1.54, 14.49, 5.98, 0.063, 0.97);
    for (let j = 0; j < 7; j++) {
      const u = s * (1.3 + j * 0.95);
      m.box(granite, u, 0.69, 14.86, 0.18, 1.41, 0.31);
      m.box(limestone, u, 0.13, 14.89, 0.23, 0.35, 0.41);
      m.box(limestone, u, 1.29, 14.86, 0.23, 0.14, 0.36);
      m.box(brass, u, 1.15, 14.93, 0.205, 0.064, 0.27);
      if (j === 6) continue;
      arch(m, u + s * 0.475, 0.857, 14.88, 0.358, 0.095, 0.219, limestone, 9);
    }
    m.box(iron, s * 4.17, 1.44, 14.49, 5.83, 0.16, 0.91);
    m.box(granite, s * 4.17, 0.69, 14.25, 5.83, 1.35, 0.61);
  }
  for (let i = 0; i < 9; i++) {
    m.box(granite, 0, -0.129 * i, 14.92 + i * 0.26, 2.6, 0.21, 0.34);
    m.box(limestone, 0, 0.086 - 0.129 * i, 15.046 + i * 0.26, 2.61, 0.055, 0.105);
  }
  m.mesh(scene);
  return berths;
}

export function harbour(scene, effects) {
  const rand = randomSequence();
  landscape(scene, effects.sky);
  viaduct(scene, effects);
  const beds = ground(scene, rand, effects);
  const [west, east] = docks(scene, rand);
  const terraces = [];
  for (const s of both) {
    terraces.push(
      terrace(scene, s * 10.6, -10.25, -s * 0.28, rand, 5, true),
      terrace(scene, s * 15.12, -0.39, -s * 1.52, rand, 4),
      terrace(scene, s * 9.33, 8.69, s * 0.28, rand, 2),
      terrace(scene, s * 3.44, 11.72, 0, rand, 2),
    );
  }
  const houses = places.map(p => works(scene, p, rand, effects));
  houses.push(orrery(scene, effects.glow, effects.corona));
  const walk = animateTown(scene);
  const fly = seagulls(scene, rand);
  const boats = [vessel(scene, 11.82, 17.29, 0.91, effects, east, { packet: true }), vessel(scene, -14.57, 17.41, 0.76, effects, west)];
  const balloon = airship(scene, -20, 13, -14, 0.84, effects, -0.38);
  const flagship = airship(scene, 24, 17.2, -26, 0.62, effects, -2.55);
  const fleet = [...boats, balloon, flagship];
  for (const mesh of [...houses, ...fleet]) mesh.geometry.computeBoundingBox();
  return {
    fleet,
    paving: typeof document === 'undefined' ? null : pavingLight(places, lanterns, beds),
    houses,
    terraces,
    animate(t) {
      walk(t);
      fly(t);
      for (const house of houses) house.userData.tick?.(t);
      fleet.forEach((ship, i) => ship.userData.tick(t, i));
      balloon.position.x = -19 + Math.sin(t * 0.033) * 6;
      balloon.position.y = 13 + 0.42 * Math.sin(t * 0.43);
      flagship.position.x = 24 - Math.sin(t * 0.026 + 1.2) * 5.5;
      flagship.position.y = 17.2 + 0.36 * Math.sin(t * 0.37 + 2);
    },
  };
}
