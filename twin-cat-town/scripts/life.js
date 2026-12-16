import {
  Bone,
  BufferGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshLambertMaterial,
  ShaderMaterial,
  Skeleton,
  SkinnedMesh,
  SphereGeometry,
  Uint8BufferAttribute,
  Vector3,
} from './engine.js';
import { brass } from './foundry.js';
import { Model } from './model.js';
import { lanes } from './atlas.js';

const oval = new SphereGeometry(1, 8, 6);
// Cut radial folds below the belt. The hem can move with a step while
// the upper edge and belt remain fixed to the torso.
const coat = new CylinderGeometry(0.71, 1, 1, 24, 3);
const seams = coat.attributes.position;
for (let j = 0; j < seams.count; j++) {
  const x = seams.getX(j),
    z = seams.getZ(j);
  const loose = 0.5 - seams.getY(j);
  const angle = Math.atan2(x, z);
  const fold = 1 + 0.081 * loose * Math.sin(9 * angle + 0.84 * loose);
  seams.setXYZ(j, x * fold, seams.getY(j) + loose * 0.033 * Math.cos(angle * 4), z * fold);
}
coat.computeVertexNormals();

// Round the turns and use opposite sides of each street on the return trip.
// Shorten spurs at junctions so a turn never cuts across the through traffic.
function promenade(lane, turn) {
  const waypoints = lane.map(([x, z]) => new Vector3(x, 0.028, z));
  const radius = 0.217;
  const points = [];
  for (let side = 0; side < 2; side++) {
    for (let i = 1; i < waypoints.length; i++) {
      const a = waypoints[i - 1],
        b = waypoints[i];
      const tangent = b.clone().sub(a).normalize();
      const right = new Vector3(tangent.z, 0, -tangent.x);
      const last = i === waypoints.length - 1;
      const from = i === 1 ? turn[side] : 0.44;
      const to = a.distanceTo(b) - (last ? turn[1 - side] : 0.44);
      const steps = Math.max(1, Math.ceil((to - from) / 0.58));
      for (let j = 0; j <= steps; j++) {
        points.push(
          a
            .clone()
            .addScaledVector(tangent, from + ((to - from) * j) / steps)
            .addScaledVector(right, radius),
        );
      }
      if (!last) continue;
      for (let j = 1; j < 4; j++) {
        const angle = (Math.PI * j) / 4;
        points.push(
          b
            .clone()
            .addScaledVector(tangent, radius * Math.sin(angle) - turn[1 - side])
            .addScaledVector(right, radius * Math.cos(angle)),
        );
      }
    }
    waypoints.reverse();
  }
  const curve = new CatmullRomCurve3(points, true);
  curve.arcLengthDivisions = points.length * 8;
  return curve;
}

function walker(scene, curve, i, offset, speed) {
  const group = new Group();
  scene.add(group);
  const cloth = ['#763b2a', '#37475b', '#394537', '#633a45', '#725039', '#373234', '#475551', '#423e52', '#7e663e', '#3b4449', '#5c483d'];
  const cloak = cloth[i % cloth.length];
  const leather = '#4c3225',
    boot = '#302321',
    skin = i % 3 ? '#c58d69' : '#986445';
  const body = new Model();
  const bones = [],
    starts = [];
  function joint(parent, x, y, z = 0) {
    const bone = new Bone();
    bone.position.set(x, y, z);
    if (parent) parent.add(bone);
    starts.push(body.vertices.length / 3);
    bones.push(bone);
    return bone;
  }
  const torso = joint(null, 0, 0.46);

  // Long belted coat, shoulder cape and leather field satchel. A narrow
  // footprint keeps the walkers clear of the curbs on both legs of the path.
  const hem = [0.293, 0.21, 0.337, 0.27][i % 4];
  body.part(coat, cloak, 0, (0.51 + hem) / 2, 0, 0.149, 0.51 - hem, 0.142);
  body.box(leather, 0, 0.433, 0.118, 0.014, 0.128, 0.019, -0.16);
  body.drum(cloak, 0, 0.61, 0, 0.105, 0.22, 1.24, 10);
  body.drum(leather, 0, 0.51, 0, 0.119, 0.048);
  body.box(brass, 0, 0.51, 0.118, 0.063, 0.039, 0.017);
  body.drum(cloak, 0, 0.719, 0, 0.162, 0.13, 0.47, 10);
  const scarf = ['#8a5833', '#654431', '#786f5b', '#843623'][i % 4];
  body.drum(scarf, 0, 0.762, 0, 0.104, 0.057, 1.03, 11, -0.086, 0.075);
  if (i % 4 === 1) body.drum(cloak, 0, 0.666, -0.047, 0.169, 0.183, 0.57, 12, 0.15);
  if (i % 4 === 2) body.drum('#79684e', 0, 0.732, -0.149, 0.047, 0.23, 1, 10, 0, Math.PI / 2);
  const hair = ['#6b3920', '#372219', '#84634d', '#312e2b'][i % 4];
  body.part(oval, skin, 0, 0.85, 0.012, 0.075, 0.094, 0.076);
  body.part(oval, hair, 0, 0.868, -0.029, 0.081, 0.097, 0.065);
  body.part(oval, skin, 0, 0.844, 0.083, 0.016, 0.019, 0.017);
  if (i % 3 === 2) body.part(oval, hair, 0, 0.804, 0.053, 0.055, 0.062, 0.027);
  if (i % 4 === 1) {
    body.part(oval, hair, 0, 0.826, -0.049, 0.092, 0.111, 0.068);
    body.part(oval, hair, 0, 0.883, -0.111, 0.051, 0.05, 0.051);
    body.drum(scarf, 0, 0.918, -0.006, 0.091, 0.03, 0.99, 12, 0.054);
  } else if (i % 3 === 1) {
    body.part(oval, cloak, 0, 0.923, -0.027, 0.106, 0.073, 0.116);
    body.box(leather, 0, 0.905, 0.083, 0.147, 0.019, 0.074, 0.085);
  } else {
    body.drum(leather, 0, 0.919, 0, 0.127, 0.021, 1, 14);
    body.drum(i % 2 ? cloak : boot, 0, 0.963, 0, 0.089, 0.098, 0.84);
    body.drum('#936739', 0, 0.942, 0, 0.093, 0.022);
  }
  for (let j = 0; j < 3; j++) body.drum(brass, 0, 0.564 + j * 0.057, 0.117, 0.012, 0.015, 1, 6, Math.PI / 2);
  body.box(leather, 0, 0.601, -0.121, 0.197, 0.228, 0.112);
  body.box('#785037', 0, 0.66, -0.179, 0.211, 0.105, 0.025);
  for (const s of [-1, 1]) {
    body.box(boot, s * 0.027, 0.865, 0.079, 0.014, 0.009, 0.011);
    body.beam(leather, s * 0.082, 0.736, 0.101, s * 0.021, -0.211, -0.024, 0.023);
    body.box('#906238', s * 0.054, 0.588, -0.186, 0.026, 0.162, 0.023);
    body.box(brass, s * 0.054, 0.594, -0.201, 0.034, 0.029, 0.014);
    // The lapels and the rolled scarf sit clear of the belted coat.
    body.beam(leather, s * 0.104, 0.738, 0.083, -s * 0.082, -0.159, 0.038, 0.019);
    body.part(oval, skin, s * 0.073, 0.848, 0, 0.013, 0.023, 0.015);
  }
  const limbs = [-1, 1].map(s => {
    const arm = joint(torso, s * 0.145, 0.254);
    body.part(oval, cloak, s * 0.141, 0.689, -0.009, 0.056, 0.067, 0.063);
    body.drum(cloak, s * 0.145, 0.625, -0.012, 0.043, 0.198, 1.19, 9, 0.11, -s * 0.12);
    body.drum(cloak, s * 0.153, 0.467, 0.014, 0.035, 0.173, 1.19, 9, -0.48);
    body.drum(leather, s * 0.153, 0.41, 0.048, 0.04, 0.043, 1, 9, -0.48);
    body.part(oval, leather, s * 0.152, 0.374, 0.065, 0.032, 0.048, 0.037);
    const x = s * 0.056;
    const thigh = joint(null, x, 0.446);
    body.drum(boot, x, 0.346, 0, 0.047, 0.209, 1.24, 9);
    const knee = joint(thigh, 0, -0.2);
    body.part(oval, boot, x, 0.246, 0.002, 0.048, 0.052, 0.048);
    body.drum(boot, x, 0.147, 0, 0.039, 0.203, 1.21, 8);
    body.drum(leather, x, 0.174, 0, 0.052, 0.053);
    const foot = joint(knee, 0, -0.2);
    foot.name = 'ankle';
    body.part(oval, boot, x, 0.046, 0.026, 0.044, 0.044, 0.078);
    body.box(boot, x, 0.015, 0.024, 0.081, 0.023, 0.142);
    return { arm, thigh, knee, foot };
  });

  // All clothes and limbs share one indexed mesh, including in the
  // shadow and water passes. Only the lower coat needs two influences.
  const geometry = body.geometry();
  const count = geometry.attributes.position.count;
  const indices = new Uint8BufferAttribute(count * 4, 4);
  const weights = new Uint8BufferAttribute(count * 4, 4, true);
  for (let k = 0; k < bones.length; k++) {
    for (let v = starts[k]; v < (starts[k + 1] ?? count); v++) {
      indices.setX(v, k);
      weights.setX(v, 1);
    }
  }
  for (let v = 0; v < seams.count; v++) {
    const thigh = limbs[seams.getX(v) > 0 ? 1 : 0].thigh;
    const influence = Math.round((0.5 - seams.getY(v)) * 94) / 255;
    indices.setY(v, bones.indexOf(thigh));
    weights.setXY(v, 1 - influence, influence);
  }
  // Subtle self-shadow at the belt, brim and lower folds.
  const { position, color } = geometry.attributes;
  for (let v = 0; v < count; v++) {
    const y = position.getY(v);
    const shade = (y < 0.4 ? 0.64 + 0.74 * y : 1) * (y > 0.79 && y < 0.92 ? 0.74 : 1);
    color.setXYZ(v, color.getX(v) * shade, color.getY(v) * shade, color.getZ(v) * shade);
  }
  geometry.setAttribute('skinIndex', indices);
  geometry.setAttribute('skinWeight', weights);
  const figure = new SkinnedMesh(geometry, new MeshLambertMaterial({ vertexColors: true }));
  for (const joint of bones) if (!joint.parent) figure.add(joint);
  figure.bind(new Skeleton(bones));
  figure.castShadow = figure.receiveShadow = true;
  figure.computeBoundingSphere();
  figure.boundingSphere.radius += 0.12;
  group.add(figure);
  const scale = 0.59 * (0.83 + (i % 5) * 0.042);
  group.scale.setScalar(scale);
  const total = curve.getLength();
  const direction = new Vector3(),
    contact = new Vector3();
  return (time, shadows, index) => {
    const travelled = time * speed + 0.13 * Math.sin(0.42 * time + i);
    const u = (travelled / total + offset) % 1;
    curve.getPointAt(u, group.position);
    curve.getTangentAt(u, direction);
    group.rotation.y = Math.atan2(direction.x, direction.z);
    // Support foot travels backwards in local space at the actual walking
    // speed. Solve equal-length thigh and shin segments for each ankle.
    const phase = (travelled / (0.776 * scale) + i * 0.137) % 1;
    const sway = Math.cos(phase * Math.PI * 2);
    const hip = 0.434 - 0.049 * sway * sway;
    torso.position.y = hip + 0.014;
    torso.rotation.set(0.058, 0.099 * sway, 0.022 * sway);
    for (const [k, { arm, thigh, knee, foot }] of limbs.entries()) {
      const p = (phase + k * 0.5) % 1;
      const airborne = p >= 0.5;
      const t = (p % 0.5) * 2;
      const advance = airborne ? -0.194 * Math.cos(Math.PI * t) : 0.194 * (1 - 2 * t);
      const lift = airborne ? Math.sin(Math.PI * t) * 0.081 : 0;
      const drop = hip - 0.046 - lift;
      const bend = Math.acos(Math.min(1, Math.hypot(drop, advance) / 0.4));
      thigh.position.y = hip;
      thigh.rotation.x = -Math.atan2(advance, drop) - bend;
      knee.rotation.x = 2 * bend;
      foot.rotation.x = -thigh.rotation.x - 2 * bend + lift * (1 - t) * 5.8;
      arm.rotation.x = advance * 1.59 - 0.065;
      for (let v = 0; v < 4; v++) {
        contact.set(thigh.position.x + (v === 0 || v === 3 ? -0.187 : 0.187), 0, advance + 0.028 + (v < 2 ? -0.226 : 0.226));
        contact.multiplyScalar(scale).applyQuaternion(group.quaternion).add(group.position);
        shadows.setXYZ(index * 8 + k * 4 + v, contact.x, 0.024, contact.z);
      }
    }
  };
}

// A small patch of missing skylight remains under each foot, even in
// alleys beyond the reach of the key light. Share one batch for the square.
function footShadows(scene, walkers) {
  const geometry = new BufferGeometry(),
    indices = [],
    uv = [];
  for (let i = 0; i < walkers.length * 8; i += 4) {
    uv.push(-1, -1, 1, -1, 1, 1, -1, 1);
    indices.push(i, i + 2, i + 1, i, i + 3, i + 2);
  }
  const position = new Float32BufferAttribute(walkers.length * 8 * 3, 3);
  geometry.setAttribute('position', position);
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    vertexShader: `
      varying vec2 patchUV;
      void main(){
        patchUV = uv;
        gl_Position= projectionMatrix*viewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 patchUV;
      void main(){
        float shade=max(0.,1.-dot(patchUV,patchUV));
        gl_FragColor=vec4(.002,.001,.001,.62*shade*shade);
      }`,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  scene.add(mesh);
  return position;
}

export function animateTown(scene) {
  const walkers = lanes.flatMap((lane, j) => {
    // The short staircase at the council entrance is not a through street.
    const count = [8, 3, 0, 5, 3, 3][j];
    if (!count) return [];
    // Pull the eastern turn further back at the shallow-angle junction.
    const curve = promenade(lane, [0.94, j === 5 ? 1.66 : 0.94]);
    return Array.from({ length: count }, (_, k) => {
      const i = j * 10 + k + 1;
      const offset = (k + 0.51 + 0.32 * Math.sin(1.67 * i)) / count;
      return walker(scene, curve, i, offset, 0.48 + 0.057 * Math.sin(j * 2.6));
    });
  });
  const shadows = footShadows(scene, walkers);
  return time => {
    walkers.forEach((walk, i) => walk(time, shadows, i));
    shadows.needsUpdate = true;
  };
}
