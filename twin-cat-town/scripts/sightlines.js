import * as T from './engine.js';
import { treetops } from './landscape.js';
import { hubHeight, monument } from './orrery.js';

const hub = new T.Vector3(monument.x, hubHeight, monument.z);
function clearanceAt(rooftops, x, z) {
  // Reserve the swept volume of the six moving rings. Feather the
  // shoulder of the dome so even a grazing orbit crosses it smoothly.
  const radius = Math.hypot(x - hub.x, z - hub.z);
  return Math.max(rooftops(x, z), treetops(x, z), hub.y + 3.86 - 0.27 * radius * radius);
}

// The controls retain the requested pose. Only the rendered camera rises
// over obstacles, so panning away restores the requested elevation.
export function orbitGuard(camera, lens, rooftops) {
  const orbit = new T.Spherical();
  return (target, selected, arrival) => {
    lens.copy(camera, false);
    // The story approach already has five clear rays to its entrance.
    // Blend in the guard only as we leave that chosen composition.
    const roaming = selected ? T.MathUtils.smoothstep(camera.position.distanceTo(arrival), 0.001, 3.8) : 1;
    if (!roaming) return;
    const offset = lens.position.sub(target);
    orbit.setFromVector3(offset);
    const { radius, phi, theta } = orbit;
    const x = Math.sin(theta),
      z = Math.cos(theta);
    const reach = radius * Math.sin(phi);
    const close = selected && selected !== monument ? 1 - T.MathUtils.smoothstep(radius, 11, 20) : 0;
    let pitch = phi;
    // Follow the height field towards the eye. For a high obstacle we
    // can also clear it by moving along the arc to its near side. This
    // keeps the projected size of the subject constant during the lift.
    for (let r = 2; r < reach + 0.58 && selected !== monument; r += 0.15) {
      const h = clearanceAt(rooftops, target.x + x * r, target.z + z * r) + 0.54 - target.y;
      if (h <= 0) continue;
      const near = Math.max(0, r - 0.53);
      const above = Math.atan2(near, h);
      const ahead = Math.asin(Math.min(1, near / radius));
      const weight = T.MathUtils.smoothstep(r, 2, 3.15) * Math.max(close, T.MathUtils.smoothstep(r, reach - 3.8, reach - 1.2));
      pitch = Math.min(pitch, T.MathUtils.lerp(phi, Math.max(above, ahead), weight));
    }
    // From the keep's rear the armillary occupies the entire gap between
    // buildings. Pass over the near eave, clear of the luminous centre.
    const dx = hub.x - target.x,
      dz = hub.z - target.z;
    const gap = Math.hypot(dx, dz);
    const facing = T.MathUtils.smoothstep(x * dx + z * dz, 0.5, 3.1);
    const adjacent = 1 - T.MathUtils.smoothstep(gap, 4.8, 8);
    const limit = Math.asin(T.MathUtils.clamp((gap - 3.58) / radius, 0.039, 1));
    pitch = T.MathUtils.lerp(pitch, Math.min(pitch, limit), facing * adjacent * close);
    orbit.phi = T.MathUtils.lerp(phi, pitch, roaming);
    lens.position.setFromSpherical(orbit).add(target);
    // When a tall neighbour is closer to the subject than the minimum
    // orbit radius, finish the lift vertically. Keep its size in frame.
    const floor = clearanceAt(rooftops, lens.position.x, lens.position.z) + 0.62;
    if (floor > lens.position.y) {
      lens.position.y = floor;
      lens.zoom *= lens.position.distanceTo(target) / radius;
      lens.updateProjectionMatrix();
    }
    lens.lookAt(target);
  };
}

// Frame the complete silhouette, including the spars and tail fins. Look
// across the beam from the water side, even for the westbound airship.
export function broadside(ship, camera, target, view) {
  const box = ship.geometry.boundingBox;
  const size = box.getSize(new T.Vector3()).multiply(ship.scale);
  const tangent = Math.tan(T.MathUtils.degToRad(camera.fov / 2));
  const flying = ship.userData.place.craft === 'airship';
  const width = size.x * 0.62 / (camera.aspect * tangent);
  const height = size.y * 0.79 / tangent;
  const distance = Math.max(7.1, width, height, size.x * 1.05);
  target.copy(ship.position);
  target.y += (box.min.y + box.max.y) * 0.5 * ship.scale.y + (flying ? 0 : 0.14);
  const side = Math.sign(ship.position.x);
  view.set(side * (flying ? 0.25 : 0.32), flying ? 0.17 : 0.235, 1).setLength(distance);
}

// Try shallow views from either side of the actual front (+Z in model
// space) before climbing above a neighbour. Include the non-pickable quay.
export function approach(house, target, distance, houses, terraces) {
  const obstacles = [...houses.filter(h => h !== house), ...terraces];
  for (const h of houses) if (h !== house) obstacles.push(...h.children.filter(child => child.isMesh));
  const probe = new T.Raycaster();
  const local = new T.Vector3();
  // Give the lens some breathing room. A ray to the front door can
  // miss a neighbouring chimney when it fills half the frame.
  const blocks = obstacles.filter(o => o.parent === house.parent);
  for (const o of blocks) if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
  const half = Math.min(1.33, house.geometry.boundingBox.max.x * 0.76);
  const entrance = [
    [0, 0.32],
    [-half, 0.88],
    [half, 0.88],
    [-half, 2.24],
    [half, 2.24],
  ];
  if (house.userData.place.kind === 'cats') entrance.push([-0.72, 0.12, 1.59], [0.72, 0.12, 1.59]);
  const front = entrance.map(([x, y, z = 1.14]) => house.localToWorld(new T.Vector3(x, y, z)));
  const offset = new T.Vector3();
  for (const slope of [0.34, 0.45, 0.57, 0.73, 0.95, 1.18, 1.46, 1.82]) {
    for (const side of [-0.28, 0.31, 0, -0.57, 0.58, -0.81, 0.82]) {
      offset.set(side, slope, 1).applyQuaternion(house.quaternion).setLength(distance);
      const eye = target.clone().add(offset);
      if (blocks.some(o => o.geometry.boundingBox.distanceToPoint(o.worldToLocal(local.copy(eye))) < 1.14)) continue;
      const clear = front.every(base => {
        probe.far = base.distanceTo(eye) + 0.21;
        probe.set(base, eye.clone().sub(base).normalize());
        return probe.intersectObjects(obstacles, false).length === 0;
      });
      if (clear) return offset;
    }
  }
  return offset.set(0, 2.4, 1).applyQuaternion(house.quaternion).setLength(distance);
}

// Make a single, smooth pass above intervening roofs. Starting at the
// rendered pose avoids snapping to the new address's orbit constraints.
export function flyover(eye, centre, view, to, rooftops) {
  const a = new T.Spherical().setFromVector3(eye.clone().sub(centre));
  const b = new T.Spherical().setFromVector3(view);
  b.theta += Math.round((a.theta - b.theta) / (2 * Math.PI)) * 2 * Math.PI;
  const start = centre.clone(),
    orbit = new T.Spherical();
  function pose(u, position, target) {
    target.lerpVectors(start, to, u);
    orbit.set(T.MathUtils.lerp(a.radius, b.radius, u), T.MathUtils.lerp(a.phi, b.phi, u), T.MathUtils.lerp(a.theta, b.theta, u));
    position.setFromSpherical(orbit).add(target);
  }
  // Widen each obstruction in time before smoothing. A thin chimney
  // should produce a gentle climb, not a one-frame change in height.
  const steps = 48,
    lift = new Float32Array(steps + 1);
  const p = new T.Vector3(),
    focus = new T.Vector3();
  for (let i = 1; i < steps; i++) {
    pose(i / steps, p, focus);
    const h = clearanceAt(rooftops, p.x, p.z) + 0.9 - p.y;
    if (h <= 0) continue;
    for (let j = 1; j < steps; j++) {
      const span = j < i ? Math.min(19, i) : Math.min(19, steps - i);
      const falloff = 1 - T.MathUtils.smoothstep(Math.abs(j - i), 0, span);
      lift[j] = Math.max(lift[j], h * falloff);
    }
  }
  return (u, position, target) => {
    pose(u, position, target);
    const k = Math.min(steps - 1, Math.floor(u * steps));
    position.y += T.MathUtils.lerp(lift[k], lift[k + 1], u * steps - k);
    return position.distanceTo(target) / orbit.radius;
  };
}
