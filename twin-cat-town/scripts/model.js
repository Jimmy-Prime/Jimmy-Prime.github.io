import * as T from './engine.js';

// Batch indexed parts with their original hard edges and smooth curves. Keep moving
// parts and each selectable address separate; picking uses the actual triangles.
const cube = new T.BoxGeometry();
// A short rolled edge catches a moving highlight on beams, piers and cornices.
// Reuse the topology and bake the same physical radius on non-uniform boxes.
// Three vertices per corner (one tangent normal per face). The six faces,
// twelve chamfers and eight corner triangles share those same 24 vertices.
function chamferedCube() {
  const geometry = cube.clone();
  const { position, normal } = geometry.attributes;
  const indices = Array.from(geometry.index.array);
  const corners = Array.from({ length: 8 }, () => []);
  for (let i = 0; i < position.count; i++) {
    const corner = (position.getX(i) > 0 ? 1 : 0) + (position.getY(i) > 0 ? 2 : 0) + (position.getZ(i) > 0 ? 4 : 0);
    const axis = normal.getX(i) ? 0 : normal.getY(i) ? 1 : 2;
    corners[corner][axis] = i;
  }
  for (let i = 0; i < 8; i++) {
    const a = corners[i];
    const positive = i === 1 || i === 2 || i === 4 || i === 7;
    indices.push(a[0], a[positive ? 1 : 2], a[positive ? 2 : 1]);
    for (let axis = 0; axis < 3; axis++) {
      if (i & (1 << axis)) continue;
      const b = corners[i | (1 << axis)];
      const u = (axis + (positive ? 1 : 2)) % 3,
        v = 3 - axis - u;
      indices.push(a[u], b[u], b[v], a[u], b[v], a[v]);
    }
  }
  geometry.setIndex(indices);
  return geometry;
}
const bevel = chamferedCube();
function dressedBox(w, h, d) {
  const radius = Math.min(0.028, Math.min(w, h, d) * 0.13);
  const { position, normal } = bevel.attributes;
  const guides = cube.attributes.position;
  for (let i = 0; i < guides.count; i++) {
    position.setXYZ(
      i,
      guides.getX(i) * (w - 2 * radius) + radius * normal.getX(i),
      guides.getY(i) * (h - 2 * radius) + radius * normal.getY(i),
      guides.getZ(i) * (d - 2 * radius) + radius * normal.getZ(i),
    );
  }
  return bevel;
}
const outcrop = new T.DodecahedronGeometry(0.5, 1);
const face = outcrop.attributes.position;
for (let i = 0; i < face.count; i++) {
  const x = face.getX(i),
    y = face.getY(i),
    z = face.getZ(i);
  const scale = 1 + 0.16 * Math.sin(19 * x + 7 * z) * Math.cos(11 * y - 3 * x) + 0.11 * Math.sin(16 * z - 6 * y);
  face.setXYZ(i, x * scale + y * 0.19, y * scale, z * scale);
}
outcrop.computeVertexNormals();
const drums = new Map();
const paint = new T.Color();
const point = new T.Vector3();
const diagonal = new T.Vector3(),
  edge = new T.Vector3();
const transform = new T.Group();

export class Model {
  vertices = [];
  colors = [];
  normals = [];
  indices = [];

  part(shape, color, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
    transform.position.set(x, y, z);
    transform.rotation.set(rx, ry, rz, 'YXZ');
    transform.scale.set(w, h, d);
    transform.updateMatrix();
    paint.set(color);
    const { position, normal } = shape.attributes;
    const start = this.vertices.length / 3;
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(transform.matrix);
      this.vertices.push(point.x, point.y, point.z);
      // The inverse transpose scales normals by the reciprocal local scale before rotation.
      point.fromBufferAttribute(normal, i).divide(transform.scale).applyQuaternion(transform.quaternion).normalize();
      this.normals.push(point.x, point.y, point.z);
      this.colors.push(paint.r, paint.g, paint.b);
    }
    const index = shape.index;
    for (let i = 0; i < (index?.count ?? position.count); i++) this.indices.push(start + (index ? index.getX(i) : i));
  }

  box(color, x, y, z, w, h, d, rx, ry, rz) {
    if (Math.min(w, h, d) >= 0.12 && Math.max(w, h, d) > 0.5) this.part(dressedBox(w, h, d), color, x, y, z, 1, 1, 1, rx, ry, rz);
    else this.part(cube, color, x, y, z, w, h, d, rx, ry, rz);
  }
  stone(...args) {
    this.part(outcrop, ...args);
  }

  drum(color, x, y, z, radius, h, taper = 1, sides = 12, rx = 0, rz = 0) {
    const key = `${taper}:${sides}`;
    if (!drums.has(key)) drums.set(key, new T.CylinderGeometry(taper, 1, 1, sides));
    this.part(drums.get(key), color, x, y, z, radius, h, radius, rx, 0, rz);
  }

  // +Y is up. A positive yaw takes the building's +Z front toward +X.
  beam(color, x, y, z, dx, dy, dz, thickness) {
    const length = Math.hypot(dx, dy, dz);
    this.box(color, x + dx / 2, y + dy / 2, z + dz / 2, thickness, thickness, length, -Math.asin(dy / length), Math.atan2(dx, dz));
  }

  quad(color, a, b, c, d) {
    paint.set(color);
    const i = this.vertices.length / 3;
    // Crossing diagonals gives the area-weighted normal of both triangles.
    edge.fromArray(c).sub(point.fromArray(a));
    diagonal.fromArray(d).sub(point.fromArray(b));
    edge.cross(diagonal).normalize();
    this.indices.push(i, i + 1, i + 2);
    if (c !== d && a !== d) this.indices.push(i, i + 2, i + 3);
    for (const p of [a, b, c, d]) {
      this.normals.push(edge.x, edge.y, edge.z);
      this.vertices.push(...p);
      this.colors.push(paint.r, paint.g, paint.b);
    }
  }

  geometry() {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(this.vertices, 3));
    geometry.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3));
    geometry.setAttribute('normal', new T.Float32BufferAttribute(this.normals, 3));
    geometry.setIndex(this.indices);
    return geometry;
  }
  material() {
    return new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  }
  mesh(parent, x = 0, y = 0, z = 0, yaw = 0) {
    const geometry = this.geometry();
    const mesh = new T.Mesh(geometry, this.material(parent));
    mesh.position.set(x, y, z);
    mesh.rotation.y = yaw;
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
}

export function randomSequence(seed = 1213) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
}
